const WORKER_BUILD = "1.2.0";
const PYODIDE_VERSION = "314.0.2";
const PYODIDE_INDEX = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
const RETRY_GUIDE = "인터넷 연결을 확인하고 저장소 파일을 모두 업로드했는지 확인한 뒤, Ctrl+F5 또는 시크릿 창에서 다시 시도해 주세요.";
const LOADER_CANDIDATES = [
  `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/pyodide.mjs`,
  `https://cdn.jsdelivr.net/npm/pyodide@${PYODIDE_VERSION}/pyodide.mjs`,
  `https://unpkg.com/pyodide@${PYODIDE_VERSION}/pyodide.mjs`,
];

let baseUrl = "";
let pyodide = null;
let loadPyodideFn = null;
let selectedLoaderUrl = "";
let initPromise = null;
let busy = false;
let hasModel = false;

class StageError extends Error {
  constructor(stage, url, message, original = "", cause = null) {
    super(message);
    this.name = "StageError";
    this.stage = stage;
    this.url = url || "";
    this.original = original || message;
    this.cause = cause;
  }
}

function normalizeError(stage, url, error, fallback) {
  if (error instanceof StageError) return error;
  const original = error instanceof Error ? error.message : String(error || fallback);
  return new StageError(stage, url, fallback || original, original, error);
}

function classifyRuntimeFailure(error) {
  const message = error instanceof Error ? error.message : String(error);
  if (/pyodide-lock\.json/i.test(message)) return ["pyodide-lock", `${PYODIDE_INDEX}pyodide-lock.json`];
  if (/python_stdlib\.zip|stdlib/i.test(message)) return ["python-stdlib", `${PYODIDE_INDEX}python_stdlib.zip`];
  if (/pyodide\.asm\.mjs/i.test(message)) return ["pyodide-runtime", `${PYODIDE_INDEX}pyodide.asm.mjs`];
  return ["pyodide-wasm", `${PYODIDE_INDEX}pyodide.asm.wasm`];
}

function postProgress(stage, progress, detail) {
  self.postMessage({ type: "progress", stage, progress, detail });
}

self.reportProgress = (stage, progress, detail) => {
  postProgress(String(stage), Number(progress), String(detail));
};

function postFailure(error) {
  const normalized = error instanceof StageError
    ? error
    : normalizeError("python-execution", "", error, "브라우저 분석 실행 중 오류가 발생했습니다.");
  self.postMessage({
    type: "error",
    stage: normalized.stage,
    url: normalized.url,
    message: normalized.message,
    original: normalized.original,
    retry: RETRY_GUIDE,
    stack: normalized.stack || "",
  });
}

function siteUrl(path) {
  return new URL(path, baseUrl).href;
}

async function fetchText(url, stage, label) {
  let response;
  try {
    response = await fetch(url, { cache: "force-cache" });
  } catch (error) {
    throw normalizeError(stage, url, error, `${label} 요청에 실패했습니다.`);
  }
  if (!response.ok) {
    throw new StageError(stage, url, `${label} 다운로드 실패 (HTTP ${response.status})`, `HTTP ${response.status}`);
  }
  try {
    return await response.text();
  } catch (error) {
    throw normalizeError(stage, url, error, `${label} 응답을 읽지 못했습니다.`);
  }
}

async function fetchBytes(url, stage, start, end, label) {
  let response;
  try {
    response = await fetch(url, { cache: "force-cache" });
  } catch (error) {
    throw normalizeError(stage, url, error, `${label} 요청에 실패했습니다.`);
  }
  if (!response.ok) {
    throw new StageError(stage, url, `${label} 다운로드 실패 (HTTP ${response.status})`, `HTTP ${response.status}`);
  }

  const total = Number(response.headers.get("content-length")) || 0;
  if (!response.body || !total) {
    const buffer = await response.arrayBuffer();
    postProgress(stage, end, `${label} 완료 · ${(buffer.byteLength / 1048576).toFixed(1)} MB`);
    return new Uint8Array(buffer);
  }

  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  while (true) {
    let chunk;
    try {
      chunk = await reader.read();
    } catch (error) {
      throw normalizeError(stage, url, error, `${label} 스트림을 읽지 못했습니다.`);
    }
    if (chunk.done) break;
    chunks.push(chunk.value);
    received += chunk.value.byteLength;
    const ratio = Math.min(received / total, 1);
    postProgress(
      stage,
      start + (end - start) * ratio,
      `${label} · ${(received / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB`,
    );
  }
  const merged = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

function writeVirtualFile(path, bytes) {
  try {
    pyodide.FS.unlink(path);
  } catch (_error) {
    // First write has no prior file.
  }
  pyodide.FS.writeFile(path, bytes);
}

async function resolveLoadPyodide() {
  if (loadPyodideFn) return loadPyodideFn;
  const failures = [];
  for (const loaderUrl of LOADER_CANDIDATES) {
    try {
      postProgress("pyodide-loader", 0.015, `Pyodide ES module 확인 · ${loaderUrl}`);
      const module = await import(loaderUrl);
      if (typeof module.loadPyodide !== "function") throw new Error("loadPyodide export가 없습니다.");
      loadPyodideFn = module.loadPyodide;
      selectedLoaderUrl = loaderUrl;
      self.postMessage({ type: "log", level: "info", message: `Pyodide loader 연결 완료 · ${loaderUrl}` });
      return loadPyodideFn;
    } catch (error) {
      failures.push(`${loaderUrl}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new StageError(
    "pyodide-module-import",
    LOADER_CANDIDATES.join(" | "),
    "Pyodide ES module을 모든 CDN 후보에서 불러오지 못했습니다.",
    failures.join(" / "),
  );
}

async function initializeRuntime(requestBaseUrl) {
  if (pyodide) return;
  baseUrl = requestBaseUrl;
  postProgress("pyodide-loader", 0.02, "Pyodide ES module을 불러옵니다.");
  try {
    const loadPyodide = await resolveLoadPyodide();
    pyodide = await loadPyodide({
      indexURL: PYODIDE_INDEX,
      stdout: (line) => self.postMessage({ type: "log", level: "info", message: line }),
      stderr: (line) => self.postMessage({ type: "log", level: "error", message: line }),
    });
  } catch (error) {
    const [stage, url] = classifyRuntimeFailure(error);
    throw normalizeError(stage, url, error, "Pyodide 실행기 초기화에 실패했습니다.");
  }

  postProgress("packages", 0.08, "NumPy, SciPy, scikit-learn을 준비합니다.");
  try {
    await pyodide.loadPackage(["numpy", "scipy", "scikit-learn"], {
      messageCallback: (message) => {
        if (message) self.postMessage({ type: "log", level: "info", message });
      },
    });
  } catch (error) {
    throw normalizeError("package-sklearn", `${PYODIDE_INDEX}pyodide-lock.json`, error, "scikit-learn 패키지 로드에 실패했습니다.");
  }

  const pythonUrl = siteUrl("python/yield_lab.py");
  postProgress("python-code", 0.16, "브라우저용 Python 분석 코드를 연결합니다.");
  const pythonSource = await fetchText(pythonUrl, "python-code-fetch", "Python 분석 코드");
  try {
    await pyodide.runPythonAsync(pythonSource);
  } catch (error) {
    throw normalizeError("python-execution", pythonUrl, error, "Python 분석 코드 초기 실행에 실패했습니다.");
  }

  const dataUrl = siteUrl("data/yield_lab_250k.npz");
  const causeUrl = siteUrl("data/yield_lab_causes.npz");
  const [dataBytes, causeBytes] = await Promise.all([
    fetchBytes(dataUrl, "model-data", 0.19, 0.30, "25만 행 모델 행렬"),
    fetchBytes(causeUrl, "cause-data", 0.19, 0.22, "교육용 원인 레이블"),
  ]);
  writeVirtualFile("/tmp/yield_lab_250k.npz", dataBytes);
  writeVirtualFile("/tmp/yield_lab_causes.npz", causeBytes);

  for (const [path, stage, virtualPath] of [
    ["data/feature_names.json", "feature-metadata", "/tmp/feature_names.json"],
    ["data/cause_names.json", "cause-metadata", "/tmp/cause_names.json"],
  ]) {
    const url = siteUrl(path);
    const source = await fetchText(url, stage, path);
    writeVirtualFile(virtualPath, new TextEncoder().encode(source));
  }

  let versions;
  try {
    versions = JSON.parse(await pyodide.runPythonAsync("runtime_versions()"));
  } catch (error) {
    throw normalizeError("python-execution", pythonUrl, error, "실행 환경 버전 확인에 실패했습니다.");
  }
  postProgress("ready", 0.32, "25만 행 브라우저 학습 환경이 준비됐습니다.");
  self.postMessage({
    type: "ready",
    versions,
    workerBuild: WORKER_BUILD,
    pyodideVersion: PYODIDE_VERSION,
    loaderUrl: selectedLoaderUrl,
  });
}

async function ensureInitialized(requestBaseUrl) {
  if (!initPromise) {
    initPromise = initializeRuntime(requestBaseUrl).catch((error) => {
      initPromise = null;
      pyodide = null;
      throw error;
    });
  }
  await initPromise;
}

async function runModel(config) {
  if (busy) throw new Error("이미 분석이 실행 중입니다.");
  busy = true;
  hasModel = false;
  const started = performance.now();
  try {
    pyodide.globals.set("browser_config_json", JSON.stringify(config));
    let resultJson;
    try {
      resultJson = await pyodide.runPythonAsync(
        'train_model("/tmp/yield_lab_250k.npz", "/tmp/yield_lab_causes.npz", "/tmp/feature_names.json", "/tmp/cause_names.json", browser_config_json)',
      );
    } catch (error) {
      throw normalizeError("model-training", siteUrl("data/yield_lab_250k.npz"), error, "모델 학습 또는 평가에 실패했습니다.");
    }
    const result = JSON.parse(resultJson);
    result.browser_elapsed_seconds = Number(((performance.now() - started) / 1000).toFixed(3));
    hasModel = true;
    self.postMessage({ type: "result", result });
  } finally {
    busy = false;
  }
}

async function explainCase(sourceIndex) {
  if (!hasModel) throw new Error("먼저 모델을 학습해 주세요.");
  pyodide.globals.set("browser_source_index", Number(sourceIndex));
  const result = JSON.parse(await pyodide.runPythonAsync("explain_case(browser_source_index)"));
  self.postMessage({ type: "case-explanation", result });
}

async function runWhatIf(sourceIndex, changes) {
  if (!hasModel) throw new Error("먼저 교육용 scenario 모델을 학습해 주세요.");
  pyodide.globals.set("browser_source_index", Number(sourceIndex));
  pyodide.globals.set("browser_changes_json", JSON.stringify(changes));
  const result = JSON.parse(await pyodide.runPythonAsync("what_if(browser_source_index, browser_changes_json)"));
  self.postMessage({ type: "what-if-result", result });
}

async function exportCsv() {
  if (!hasModel) throw new Error("먼저 모델을 학습해 주세요.");
  if (busy) throw new Error("모델 실행 중에는 CSV를 만들 수 없습니다.");
  busy = true;
  try {
    postProgress("export", 0.1, "테스트 행 예측 CSV를 생성합니다.");
    const size = Number(await pyodide.runPythonAsync('export_predictions_csv("/tmp/yield_predictions.csv")'));
    const bytes = pyodide.FS.readFile("/tmp/yield_predictions.csv");
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    postProgress("export", 1, `예측 CSV 완료 · ${(size / 1048576).toFixed(1)} MB`);
    self.postMessage({ type: "csv", buffer, size }, [buffer]);
  } finally {
    busy = false;
  }
}

self.addEventListener("message", async (event) => {
  const message = event.data || {};
  try {
    if (message.type === "init") {
      await ensureInitialized(message.baseUrl);
      return;
    }
    if (message.type === "run") {
      await ensureInitialized(message.baseUrl);
      await runModel(message.config || {});
      return;
    }
    if (message.type === "explain-case") {
      await explainCase(message.sourceIndex);
      return;
    }
    if (message.type === "what-if") {
      await runWhatIf(message.sourceIndex, message.changes || {});
      return;
    }
    if (message.type === "export-csv") {
      await exportCsv();
      return;
    }
    if (message.type === "reset") {
      if (pyodide) await pyodide.runPythonAsync("reset_session()");
      hasModel = false;
      self.postMessage({ type: "reset-complete" });
    }
  } catch (error) {
    busy = false;
    postFailure(error);
  }
});

self.addEventListener("unhandledrejection", (event) => {
  event.preventDefault();
  postFailure(normalizeError("python-execution", "", event.reason, "처리되지 않은 Worker 오류가 발생했습니다."));
});

self.postMessage({
  type: "worker-module-ready",
  version: WORKER_BUILD,
  pyodideModuleUrl: LOADER_CANDIDATES[0],
});

