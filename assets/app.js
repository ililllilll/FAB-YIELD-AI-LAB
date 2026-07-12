import { horizontalBars, groupedBars, lineChart, paretoChart, clearChart } from "./charts.js";
import { KNOWLEDGE_ITEMS, featureLabel, causeLabel } from "./knowledge.js";
import { buildResultPayload, buildStudentReport } from "./report.js";

const APP_BUILD = "1.0.0";
const WORKER_URL = "workers/yield-worker.mjs";
const EXPECTED_WORKER_BUILD = "1.0.0";
const STAGE_LABELS = {
  "pyodide-loader": "Pyodide ES module 연결",
  "pyodide-lock": "Pyodide 환경 정보 확인",
  "pyodide-runtime": "Python runtime 연결",
  "pyodide-wasm": "WebAssembly runtime 연결",
  packages: "머신러닝 패키지 준비",
  "package-sklearn": "scikit-learn 준비",
  "python-code": "Python 분석 코드 연결",
  "python-code-fetch": "Python 분석 코드 요청",
  "model-data": "25만 행 모델 데이터 다운로드",
  "cause-data": "교육용 원인 데이터 다운로드",
  "feature-metadata": "Feature 메타데이터 확인",
  "cause-metadata": "원인 메타데이터 확인",
  "data-decode": "NPZ 데이터 해제",
  ready: "브라우저 학습 환경 준비 완료",
  split: "학습·테스트 분할",
  regression: "수율 회귀 학습",
  classification: "저수율 분류 학습",
  interpretation: "원인·공통성 후보 분석",
  complete: "모델 실습 완료",
  export: "예측 CSV 생성",
  "model-training": "모델 학습",
  "python-execution": "Python 실행",
};

const state = {
  summary: null,
  provenance: null,
  partialAudit: null,
  featureNames: [],
  causeNames: [],
  groundTruth: {},
  representativeSource: [],
  previewRows: [],
  auditResults: [],
  worker: null,
  workerReadyPromise: null,
  workerReadyResolve: null,
  workerReadyReject: null,
  workerModuleReady: false,
  busy: false,
  lastConfig: null,
  result: null,
  caseExplanation: null,
  whatIf: null,
  whatIfOriginalValues: null,
  whatIfTouched: new Set(),
  whatIfTimer: null,
  downloadUrls: new Set(),
};

const $ = (id) => document.getElementById(id);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

document.addEventListener("DOMContentLoaded", init);

async function init() {
  bindNavigation();
  bindAudit();
  bindModelControls();
  bindWhatIfControls();
  renderKnowledge();
  bindKnowledgeSearch();
  initializeEmptyCharts();

  try {
    const [summary, provenance, partialAudit, featureNames, causeNames, groundTruth, representatives, previewText] = await Promise.all([
      fetchJson("data/dataset_summary.json"),
      fetchJson("data/data_provenance.json"),
      fetchJson("data/partial_audit_summary.json"),
      fetchJson("data/feature_names.json"),
      fetchJson("data/cause_names.json"),
      fetchJson("data/scenario_ground_truth.json"),
      fetchJson("data/representative_cases.json"),
      fetchText("data/yield_lab_preview_2000.csv"),
    ]);
    Object.assign(state, {
      summary,
      provenance,
      partialAudit,
      featureNames,
      causeNames,
      groundTruth,
      representativeSource: representatives,
      previewRows: parseCsv(previewText),
    });
  } catch (error) {
    showToast(`기초 데이터 로드 실패: ${error.message}`, true);
  }

  const initialView = location.hash.replace("#", "");
  if (["audit", "model", "analysis", "whatif", "knowledge"].includes(initialView)) switchView(initialView, false);
  window.addEventListener("hashchange", () => {
    const view = location.hash.replace("#", "");
    if (["audit", "model", "analysis", "whatif", "knowledge"].includes(view)) switchView(view, false);
  });
  window.addEventListener("resize", debounce(() => {
    if (state.result) renderCharts();
  }, 180));

  window.FAB_YIELD_AI_LAB = {
    build: APP_BUILD,
    get status() {
      return { busy: state.busy, hasResult: Boolean(state.result), mode: state.result?.config?.target_mode || null };
    },
  };
}

async function fetchJson(path) {
  const response = await fetch(path, { cache: "force-cache" });
  if (!response.ok) throw new Error(`${path} · HTTP ${response.status}`);
  return response.json();
}

async function fetchText(path) {
  const response = await fetch(path, { cache: "force-cache" });
  if (!response.ok) throw new Error(`${path} · HTTP ${response.status}`);
  return response.text();
}

function bindNavigation() {
  $$("[data-view]").forEach((button) => button.addEventListener("click", () => switchView(button.dataset.view, true)));
  $$("[data-go-view]").forEach((button) => button.addEventListener("click", () => switchView(button.dataset.goView, true)));
}

function switchView(view, updateHash = true) {
  $$("[data-view-panel]").forEach((panel) => {
    const active = panel.dataset.viewPanel === view;
    panel.hidden = !active;
    panel.classList.toggle("is-active", active);
  });
  $$("[data-view]").forEach((button) => {
    const active = button.dataset.view === view;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  if (updateHash) history.pushState(null, "", `#${view}`);
  window.scrollTo({ top: document.querySelector(".lab-nav").offsetTop, behavior: "smooth" });
  if (view === "analysis" && state.result) requestAnimationFrame(renderCharts);
}

function bindAudit() {
  $("audit-select-all").addEventListener("click", () => {
    const boxes = $$("#audit-check-list input[type='checkbox']");
    const shouldSelect = boxes.some((box) => !box.checked);
    boxes.forEach((box) => { box.checked = shouldSelect; });
    $("audit-select-all").textContent = shouldSelect ? "전체 해제" : "전체 선택";
  });
  $("run-audit").addEventListener("click", runAudit);
  $("check-leakage").addEventListener("click", checkLeakageQuiz);
}

function auditDefinitions() {
  const full = state.summary?.original_audit || {};
  const partial = state.partialAudit || {};
  return {
    shape: {
      tone: "review", icon: "45", title: "크기·결측 구조",
      value: "250,000 × 45",
      detail: `Defect_Type 결측 ${formatInt(full.defect_type_missing_rows)}행 (${formatPercent(full.defect_type_missing_rate)}), 다른 열 결측 0행. 결측 자체보다 생성 규칙을 확인해야 합니다.`,
      scope: "25만 행 감사 산출물",
    },
    dies: {
      tone: "fail", icon: "!", title: "Functional die 논리 모순",
      value: formatPercent(full.functional_gt_total_rate),
      detail: `${formatInt(full.functional_gt_total_rows)}행에서 Functional_Dies가 Total_Dies보다 큽니다. 일반적인 die yield 분자·분모 관계와 맞지 않아 필드 정의 확인 전 타깃에 사용하면 안 됩니다.`,
      scope: "25만 행 감사 산출물",
    },
    yield: {
      tone: "fail", icon: "≈0", title: "계산 수율과 원본 수율 불일치",
      value: `r = ${formatNumber(full.calculated_vs_original_yield_corr, 4)}`,
      detail: `100 × Functional_Dies / Total_Dies와 원본 Yield_Percentage의 MAE는 ${formatNumber(full.calculated_vs_original_yield_mae_pp, 2)}%p입니다. 같은 개념을 나타낸다고 보기 어렵습니다.`,
      scope: "25만 행 감사 산출물",
    },
    time: {
      tone: "pass", icon: "✓", title: "Timestamp 파생 필드 일치",
      value: "100% 일치",
      detail: `Month ${formatPercent(full.timestamp_month_match_rate)}, Quarter ${formatPercent(full.timestamp_quarter_match_rate)}, Day_of_Week ${formatPercent(full.timestamp_day_match_rate)}로 시간 파생 필드는 일관됩니다.`,
      scope: "25만 행 감사 산출물",
    },
    critical: {
      tone: "review", icon: "?", title: "Critical flag와 severity 정렬 점검",
      value: "약 10% / 모든 등급",
      detail: "복구 행에서 Critical severity의 flag=1 비율은 10.14%, Low는 9.91%로 거의 같았습니다. flag가 Critical 등급을 직접 뜻한다고 가정하지 말고 정의를 확인해야 합니다.",
      scope: partial.scope || "복구 행 점검",
    },
    missing: {
      tone: "review", icon: "?", title: "Defect_Type 결측은 결함 0과 무관",
      value: `결측 ${formatPercent(partial.defect_type_missing_rate)}`,
      detail: `결측군 Defect_Count 평균 ${formatNumber(partial.defect_count_mean_when_type_missing, 2)}, 존재군 ${formatNumber(partial.defect_count_mean_when_type_present, 2)}로 거의 같습니다. 결측을 ‘결함 없음’으로 자동 대체하면 안 됩니다.`,
      scope: partial.scope || "복구 행 점검",
    },
    duplicate: {
      tone: "review", icon: "ID", title: "완전 행 중복과 식별자 반복",
      value: `행 중복 ${formatInt(partial.complete_row_duplicates)}`,
      detail: `복구 범위의 완전 행 중복은 0이지만 Wafer_ID·Batch_ID는 반복됩니다. Batch 반복은 공통성 분석에 유용할 수 있으나, ID를 독립 표본이나 예측 feature로 그대로 넣으면 누수·과적합을 만들 수 있습니다.`,
      scope: partial.scope || "복구 행 점검",
    },
    signal: {
      tone: "fail", icon: "AI", title: "원본 타깃 학습 신호 probe",
      value: "R² −0.007 · AUC 0.486",
      detail: "공정·설비·환경 사전 변수만 사용한 Extra Trees probe가 회귀 평균 기준선과 분류 다수 클래스 기준선을 넘지 못했습니다. 높은 수율 AI 성능을 주장할 근거가 없습니다.",
      scope: "25만 행 감사 산출물",
    },
  };
}

async function runAudit() {
  if (!state.summary || !state.partialAudit) {
    showToast("감사 메타데이터가 아직 준비되지 않았습니다.", true);
    return;
  }
  const selected = $$("#audit-check-list input:checked").map((box) => box.value);
  if (!selected.length) {
    showToast("실행할 감사 항목을 하나 이상 선택해 주세요.", true);
    return;
  }
  const definitions = auditDefinitions();
  const progress = $("audit-progress");
  const list = $("audit-result-list");
  progress.classList.remove("is-hidden");
  $("audit-empty").classList.add("is-hidden");
  list.classList.remove("is-hidden");
  list.replaceChildren();
  $("run-audit").disabled = true;
  state.auditResults = [];

  for (let index = 0; index < selected.length; index += 1) {
    const percent = Math.round(((index + 1) / selected.length) * 100);
    $("audit-progress-label").textContent = `${definitions[selected[index]].title} 확인`;
    $("audit-progress-value").textContent = `${percent}%`;
    $("audit-progress-bar").style.width = `${percent}%`;
    await delay(155);
    const item = { key: selected[index], ...definitions[selected[index]] };
    state.auditResults.push(item);
    list.insertAdjacentHTML("beforeend", auditItemHtml(item));
  }
  $("audit-status").className = "status-pill status-danger";
  $("audit-status").textContent = "타깃 재검토 필요";
  $("audit-progress-label").textContent = "선택 감사 완료";
  $("run-audit").disabled = false;
  showToast(`${selected.length}개 감사 항목을 확인했습니다.`);
}

function auditItemHtml(item) {
  return `<article class="audit-result-item" data-tone="${escapeHtml(item.tone)}">
    <span>${escapeHtml(item.icon)}</span>
    <div><h4>${escapeHtml(item.title)}</h4><p>${escapeHtml(item.detail)}</p><small>${escapeHtml(item.scope)}</small></div>
    <span class="audit-value">${escapeHtml(item.value)}</span>
  </article>`;
}

function checkLeakageQuiz() {
  const safe = new Set(["Process_Temperature_C", "Equipment_Age_Years", "Cleanroom_Humidity", "Fab_ID", "Timestamp"]);
  const selected = new Set($$("#leakage-options input:checked").map((box) => box.value));
  const missed = [...safe].filter((value) => !selected.has(value));
  const leaked = [...selected].filter((value) => !safe.has(value));
  const feedback = $("leakage-feedback");
  if (!missed.length && !leaked.length) {
    feedback.className = "quiz-feedback is-correct";
    feedback.textContent = "정답입니다. 사전 설정·환경·그룹·시간 정보만 남기고 직접 ID, 검사 후 결과, 타깃을 제외했습니다.";
    return;
  }
  feedback.className = "quiz-feedback is-wrong";
  const parts = [];
  if (leaked.length) parts.push(`누수·식별자 후보 ${leaked.map(featureLabel).join(", ")}`);
  if (missed.length) parts.push(`사용 가능한 사전 정보 ${missed.map(featureLabel).join(", ")}`);
  feedback.textContent = `${parts.join(" / ")}를 다시 확인해 보세요.`;
}

function bindModelControls() {
  $$('input[name="target-mode"]').forEach((radio) => radio.addEventListener("change", updateTargetDisclosure));
  $("run-model").addEventListener("click", runModel);
  $("retry-model").addEventListener("click", runModel);
  $("stop-model").addEventListener("click", stopModel);
  $("reset-model").addEventListener("click", resetModel);
  $("download-json").addEventListener("click", downloadJson);
  $("download-csv").addEventListener("click", requestCsv);
  $("download-report").addEventListener("click", downloadReport);
  $("analysis-case-select").addEventListener("change", () => requestCaseExplanation($("analysis-case-select").value));
}

function updateTargetDisclosure() {
  const mode = selectedTargetMode();
  const box = $("target-disclosure");
  if (mode === "original") {
    box.className = "mode-disclosure mode-original";
    box.innerHTML = "<span>ORIGINAL</span><p>원본 Yield_Percentage와 Pass/Fail을 검증합니다. 기준선 수준 결과를 그대로 표시하며 높은 성능을 약속하지 않습니다.</p>";
  } else {
    box.className = "mode-disclosure mode-scenario";
    box.innerHTML = "<span>EDUCATIONAL</span><p>별도 Scenario_Yield_Percentage를 학습합니다. 실제 측정 수율이나 실제 recipe가 아닙니다.</p>";
  }
}

function selectedTargetMode() {
  return document.querySelector('input[name="target-mode"]:checked')?.value || "scenario";
}

function selectedPreset() {
  return document.querySelector('input[name="preset"]:checked')?.value || "quick";
}

function currentConfig() {
  return {
    target_mode: selectedTargetMode(),
    model: $("model-select").value,
    split: $("split-select").value,
    preset: selectedPreset(),
    seed: 42,
  };
}

async function runModel() {
  if (state.busy) return;
  const config = currentConfig();
  if (config.preset === "full") showToast("FULL은 전체 split을 사용해 브라우저 메모리와 시간이 많이 필요합니다.");
  clearError();
  state.caseExplanation = null;
  state.whatIf = null;
  state.whatIfOriginalValues = null;
  state.whatIfTouched.clear();
  state.lastConfig = config;
  state.busy = true;
  setRunState(true);
  resetProgress("Worker 연결", "ES module Worker 파일을 확인합니다.");
  $("model-empty").classList.add("is-hidden");
  $("model-results").classList.add("is-hidden");

  try {
    await createWorker();
    await state.workerReadyPromise;
    state.worker.postMessage({ type: "run", baseUrl: new URL("./", document.baseURI).href, config });
  } catch (error) {
    handleWorkerError({
      stage: "module-worker",
      url: new URL(WORKER_URL, document.baseURI).href,
      message: "ES module Worker를 시작하지 못했습니다.",
      original: error.message,
      retry: "GitHub Pages 또는 로컬 HTTP 서버에서 열고 전체 파일이 업로드됐는지 확인해 주세요.",
    });
  }
}

async function createWorker() {
  if (state.worker) return;
  if (location.protocol === "file:") throw new Error("file:// 환경에서는 Worker와 데이터 fetch를 실행할 수 없습니다.");
  if (!window.Worker || typeof WebAssembly === "undefined") throw new Error("이 브라우저는 Module Worker 또는 WebAssembly를 지원하지 않습니다.");
  const workerUrl = new URL(WORKER_URL, document.baseURI);
  const response = await fetch(workerUrl, { cache: "no-cache" });
  if (!response.ok) throw new Error(`Worker 파일 응답 오류 · HTTP ${response.status}`);
  const source = await response.text();
  if (!source.includes(`WORKER_BUILD = "${EXPECTED_WORKER_BUILD}"`)) throw new Error("UI와 Worker 버전이 일치하지 않습니다.");
  const forbiddenClassicLoader = ["import", "Scripts"].join("");
  if (new RegExp(`\\b${forbiddenClassicLoader}\\s*\\(`).test(source)) throw new Error("구형 classic Worker loader가 포함돼 있습니다.");

  state.workerReadyPromise = new Promise((resolve, reject) => {
    state.workerReadyResolve = resolve;
    state.workerReadyReject = reject;
    window.setTimeout(() => {
      if (!state.workerModuleReady) reject(new Error("Worker가 제한 시간 안에 초기화 신호를 보내지 않았습니다."));
    }, 20_000);
  });
  state.worker = new Worker(workerUrl, { type: "module", name: `fab-yield-${APP_BUILD}` });
  state.worker.addEventListener("message", handleWorkerMessage);
  state.worker.addEventListener("error", (event) => {
    handleWorkerError({
      stage: state.workerModuleReady ? "python-execution" : "pyodide-module-import",
      url: event.filename || workerUrl.href,
      message: "Module Worker 실행 오류가 발생했습니다.",
      original: event.message || "알 수 없는 Worker 오류",
      retry: "인터넷 연결과 GitHub Pages 파일 경로를 확인한 뒤 재시도해 주세요.",
    });
  });
  state.worker.addEventListener("messageerror", () => {
    handleWorkerError({ stage: "worker-message", url: workerUrl.href, message: "Worker 메시지를 해석하지 못했습니다.", original: "messageerror", retry: "페이지를 새로고침해 주세요." });
  });
}

function handleWorkerMessage(event) {
  const message = event.data || {};
  if (message.type === "worker-module-ready") {
    if (message.version !== EXPECTED_WORKER_BUILD) {
      state.workerReadyReject?.(new Error(`Worker 버전 불일치 · ${message.version}`));
      return;
    }
    state.workerModuleReady = true;
    state.workerReadyResolve?.();
    appendRuntimeLog(`Module Worker v${message.version} 생성 완료`);
    return;
  }
  if (message.type === "progress") {
    updateProgress(message.stage, message.progress, message.detail);
    return;
  }
  if (message.type === "log") {
    appendRuntimeLog(message.message, message.level === "error");
    return;
  }
  if (message.type === "ready") {
    const v = message.versions || {};
    $("runtime-meta").textContent = `Pyodide ${v.pyodide || message.pyodideVersion} · Python ${v.python || "—"} · NumPy ${v.numpy || "—"} · scikit-learn ${v.scikit_learn || "—"}`;
    return;
  }
  if (message.type === "result") {
    state.busy = false;
    state.result = message.result;
    setRunState(false);
    renderModelResult();
    renderAnalysis();
    configureWhatIf();
    showToast("브라우저 모델 학습과 평가가 완료됐습니다.");
    return;
  }
  if (message.type === "case-explanation") {
    state.caseExplanation = message.result;
    renderCaseExplanation();
    return;
  }
  if (message.type === "what-if-result") {
    if (Number(message.result.source_index) !== Number($("whatif-case-select").value)) return;
    state.whatIf = message.result;
    renderWhatIfResult();
    return;
  }
  if (message.type === "csv") {
    const blob = new Blob([message.buffer], { type: "text/csv;charset=utf-8" });
    triggerDownload(blob, `fab_yield_predictions_${fileStamp()}.csv`);
    $("download-csv").disabled = false;
    $("download-csv").textContent = "wafer별 예측 CSV";
    showToast(`예측 CSV ${(message.size / 1048576).toFixed(1)} MB를 생성했습니다.`);
    return;
  }
  if (message.type === "reset-complete") {
    appendRuntimeLog("Python 세션 결과를 초기화했습니다.");
    return;
  }
  if (message.type === "error") handleWorkerError(message);
}

function setRunState(running) {
  $("run-model").disabled = running;
  $("stop-model").disabled = !running;
  $("reset-model").disabled = running;
  $("runtime-card").classList.toggle("is-running", running);
}

function resetProgress(title, detail) {
  $("runtime-title").textContent = title;
  $("runtime-percent").textContent = "0%";
  $("runtime-bar").style.width = "0%";
  $("runtime-detail").textContent = detail;
  $("runtime-log").replaceChildren();
}

function updateProgress(stage, progress, detail) {
  const safe = Math.max(0, Math.min(Number(progress) || 0, 1));
  $("runtime-title").textContent = STAGE_LABELS[stage] || "브라우저 분석";
  $("runtime-percent").textContent = `${Math.round(safe * 100)}%`;
  $("runtime-bar").style.width = `${safe * 100}%`;
  $("runtime-detail").textContent = detail || "처리 중입니다.";
  if (detail) appendRuntimeLog(detail);
}

function appendRuntimeLog(message, error = false) {
  if (!message) return;
  const log = $("runtime-log");
  const last = log.lastElementChild;
  if (last?.textContent === message) return;
  const item = document.createElement("li");
  item.textContent = message;
  if (error) item.style.color = "#b83f3f";
  log.append(item);
  while (log.children.length > 10) log.firstElementChild.remove();
  log.scrollTop = log.scrollHeight;
}

function handleWorkerError(details) {
  state.busy = false;
  setRunState(false);
  $("error-card").classList.remove("is-hidden");
  $("error-title").textContent = details.message || "분석을 실행하지 못했습니다.";
  $("error-stage").textContent = STAGE_LABELS[details.stage] || details.stage || "알 수 없음";
  $("error-url").textContent = details.url || "표시할 URL 없음";
  $("error-original").textContent = details.original || details.message || "알 수 없는 오류";
  $("error-retry").textContent = details.retry || "페이지를 새로고침하고 다시 시도해 주세요.";
  $("runtime-title").textContent = "실행 실패";
  $("runtime-detail").textContent = details.message || "오류가 발생했습니다.";
  $("download-csv").disabled = false;
  $("download-csv").textContent = "wafer별 예측 CSV";
  destroyWorker();
}

function clearError() {
  $("error-card").classList.add("is-hidden");
}

function stopModel() {
  if (!state.busy) return;
  destroyWorker();
  state.busy = false;
  setRunState(false);
  $("runtime-title").textContent = "사용자가 분석을 중단했습니다.";
  $("runtime-detail").textContent = "Worker 메모리를 해제했습니다. 같은 설정으로 다시 실행할 수 있습니다.";
  appendRuntimeLog("분석 중단 · Worker 종료", true);
}

function destroyWorker() {
  if (state.worker) state.worker.terminate();
  state.worker = null;
  state.workerReadyPromise = null;
  state.workerReadyResolve = null;
  state.workerReadyReject = null;
  state.workerModuleReady = false;
}

function resetModel() {
  destroyWorker();
  state.busy = false;
  state.result = null;
  state.caseExplanation = null;
  state.whatIf = null;
  state.whatIfOriginalValues = null;
  state.whatIfTouched.clear();
  state.lastConfig = null;
  clearError();
  setRunState(false);
  resetProgress("실행 대기", "설정을 확인하고 모델 실행을 눌러 주세요.");
  $("runtime-meta").textContent = "Module Worker · Pyodide ES module · 브라우저 내부 계산";
  $("model-empty").classList.remove("is-hidden");
  $("model-results").classList.add("is-hidden");
  $("analysis-content").classList.add("is-hidden");
  $("analysis-locked").classList.remove("is-hidden");
  $("whatif-content").classList.add("is-hidden");
  $("whatif-locked").classList.remove("is-hidden");
  initializeEmptyCharts();
  revokeDownloads();
  showToast("모델과 실습 결과를 초기화했습니다.");
}

function renderModelResult() {
  const result = state.result;
  if (!result) return;
  $("model-results").classList.remove("is-hidden");
  $("model-empty").classList.add("is-hidden");
  const verdict = result.verdict;
  const card = $("model-verdict");
  card.dataset.status = verdict.status;
  $("verdict-label").textContent = verdict.status === "educational" ? "EDUCATIONAL" : "DATA VERDICT";
  $("verdict-title").textContent = verdict.title;
  $("verdict-detail").textContent = verdict.detail;

  const regression = result.regression;
  $("regression-target-label").textContent = result.targets.regression;
  $("metric-baseline-mae").textContent = formatNumber(regression.baseline_mae, 3);
  $("metric-model-mae").textContent = formatNumber(regression.model_mae, 3);
  $("metric-rmse").textContent = formatNumber(regression.rmse, 3);
  $("metric-r2").textContent = formatNumber(regression.r2, 3);
  $("metric-elapsed").textContent = `${formatNumber(result.browser_elapsed_seconds || result.elapsed_seconds, 1)}s`;

  const classification = result.classification;
  $("classification-target-label").textContent = result.targets.classification;
  $("metric-accuracy").textContent = formatNumber(classification.accuracy, 3);
  $("metric-baseline-accuracy").textContent = `기준선 ${formatNumber(classification.baseline.accuracy, 3)}`;
  $("metric-roc").textContent = formatNumber(classification.roc_auc, 3);
  $("metric-pr").textContent = formatNumber(classification.pr_auc, 3);
  $("metric-baseline-pr").textContent = `기준선 ${formatNumber(classification.baseline.pr_auc, 3)}`;
  $("metric-recall").textContent = formatNumber(classification.recall, 3);
  $("metric-precision").textContent = formatNumber(classification.precision, 3);
  $("metric-f1").textContent = formatNumber(classification.f1, 3);
  renderConfusionMatrix(classification.confusion_matrix);
  $("runtime-title").textContent = "모델 실습 완료";
  $("runtime-percent").textContent = "100%";
  $("runtime-bar").style.width = "100%";
  $("runtime-detail").textContent = `${result.config.model_display} · ${result.config.train_rows.toLocaleString()}행 학습 · ${result.config.test_rows.toLocaleString()}행 테스트`;
}

function renderConfusionMatrix(matrix) {
  const [row0, row1] = matrix;
  $("confusion-grid").innerHTML = `<span></span><span>예측 정상</span><span>예측 저수율</span>
    <span>실제 정상</span><span class="matrix-value">${formatInt(row0[0])}</span><span class="matrix-value">${formatInt(row0[1])}</span>
    <span>실제 저수율</span><span class="matrix-value">${formatInt(row1[0])}</span><span class="matrix-value">${formatInt(row1[1])}</span>`;
}

function renderAnalysis() {
  if (!state.result) return;
  $("analysis-locked").classList.add("is-hidden");
  $("analysis-content").classList.remove("is-hidden");
  populateCaseSelects();
  renderImportanceTable();
  renderDistributionTable();
  renderCommonality();
  renderPreviewCommonality();
  renderDoeCandidates();
  renderCharts();
  const first = state.result.representative_cases?.[0];
  if (first) requestCaseExplanation(first.source_index);
}

function populateCaseSelects() {
  const cases = state.result?.representative_cases || [];
  const options = cases.map((item) => `<option value="${item.source_index}">${escapeHtml(item.label)} · ${escapeHtml(item.material)}</option>`).join("");
  $("analysis-case-select").innerHTML = options;
  $("whatif-case-select").innerHTML = options;
}

function renderImportanceTable() {
  const rows = state.result.feature_importance.slice(0, 12);
  $("importance-table").innerHTML = `<table class="data-table"><thead><tr><th>Feature</th><th>통합</th><th>회귀</th><th>분류</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${escapeHtml(featureLabel(row.feature))}</td><td>${formatNumber(row.combined, 4)}</td><td>${formatNumber(row.regression, 4)}</td><td>${formatNumber(row.classification, 4)}</td></tr>`).join("")}</tbody></table>`;
}

function renderDistributionTable() {
  const rows = state.result.distribution_comparison;
  $("distribution-table").innerHTML = `<table class="data-table"><thead><tr><th>Feature</th><th>정상 중앙값</th><th>저수율 중앙값</th><th>정상 IQR</th><th>저수율 IQR</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${escapeHtml(featureLabel(row.feature))}</td><td>${formatNumber(row.normal.median, 2)}</td><td>${formatNumber(row.low_yield.median, 2)}</td><td>${formatNumber(row.normal.q25, 2)}–${formatNumber(row.normal.q75, 2)}</td><td>${formatNumber(row.low_yield.q25, 2)}–${formatNumber(row.low_yield.q75, 2)}</td></tr>`).join("")}</tbody></table>`;
}

function renderCommonality() {
  const labels = { fab: "Fab", line: "Production Line", equipment: "Equipment", material: "Material" };
  $("commonality-grid").innerHTML = Object.entries(state.result.commonality).map(([key, rows]) => `<article class="commonality-card"><h4>${labels[key]}</h4><ol>${rows.map((row, index) => `<li><span>${String(index + 1).padStart(2, "0")}</span><div><strong>${escapeHtml(groupLabel(key, row.group))}</strong><small>n=${formatInt(row.count)} · 평균 ${formatNumber(row.mean_yield, 2)}%</small></div><em>${formatPercent(row.low_yield_rate)}</em></li>`).join("")}</ol></article>`).join("");
}

function groupLabel(type, value) {
  if (type === "fab") return `FAB${String(value).padStart(3, "0")}`;
  if (type === "equipment") return `EQ${String(value).padStart(4, "0")}`;
  if (type === "line") return `Line ${value}`;
  return value;
}

function renderPreviewCommonality() {
  const mode = state.result.config.target_mode;
  const yieldField = mode === "scenario" ? "Scenario_Yield_Percentage" : "Yield_Percentage";
  const low = (row) => mode === "scenario" ? Number(row.Scenario_Low_Yield_Flag) === 1 : row.Pass_Fail_Status === "Fail";
  const aggregate = (field, prefix, minCount) => {
    const groups = new Map();
    state.previewRows.forEach((row) => {
      const key = row[field];
      if (!groups.has(key)) groups.set(key, { count: 0, sum: 0, low: 0 });
      const item = groups.get(key);
      item.count += 1;
      item.sum += Number(row[yieldField]);
      item.low += low(row) ? 1 : 0;
    });
    return [...groups.entries()].map(([key, item]) => ({ type: prefix, group: key, count: item.count, mean: item.sum / item.count, lowRate: item.low / item.count })).filter((row) => row.count >= minCount).sort((a, b) => b.lowRate - a.lowRate || a.mean - b.mean).slice(0, 6);
  };
  const rows = [...aggregate("Batch_ID", "Batch", 2), ...aggregate("Equipment_ID", "Equipment", 3)].sort((a, b) => b.lowRate - a.lowRate).slice(0, 10);
  $("preview-commonality").innerHTML = `<table class="data-table"><thead><tr><th>구분</th><th>그룹</th><th>표본</th><th>평균 수율</th><th>저수율/Fail</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${row.type}</td><td>${escapeHtml(row.group)}</td><td>${row.count}</td><td>${formatNumber(row.mean, 2)}%</td><td>${formatPercent(row.lowRate)}</td></tr>`).join("")}</tbody></table>`;
}

function renderDoeCandidates() {
  const top = state.result.feature_importance.filter((row) => !row.feature.startsWith("Day_")).slice(0, 3);
  const cards = [
    { tag: "LOG CHECK", title: `${featureLabel(top[0]?.feature || "Equipment_Number")} 이력 보강`, text: "변경 전후 timestamp, 설비 alarm, maintenance 작업, material lot을 같은 시간축으로 연결해 공통성 후보를 다시 검증합니다." },
    { tag: "MEASUREMENT", title: `${featureLabel(top[1]?.feature || "Air_Particle_Count")} 추가 계측`, text: "센서 교정·샘플링 주기·측정 위치를 확인하고, 모델에 없던 chamber·recipe step 단위 로그를 확보합니다." },
    { tag: "DOE CANDIDATE", title: `${featureLabel(top[2]?.feature || "RF_Power_W")} 요인 후보`, text: "물리적 허용 범위 안에서 중심점과 소수 수준을 정하고, 다른 요인을 고정한 통제 실험 후보로만 사용합니다." },
  ];
  $("doe-grid").innerHTML = cards.map((card) => `<article class="doe-card"><span>${card.tag}</span><h4>${escapeHtml(card.title)}</h4><p>${escapeHtml(card.text)}</p></article>`).join("");
}

function renderCharts() {
  if (!state.result) return;
  const mode = state.result.config.target_mode;
  horizontalBars($("importance-chart"), state.result.feature_importance.slice(0, 12).map((row) => ({ label: featureLabel(row.feature), value: row.combined })), { color: mode === "original" ? "#d95d39" : "#087f73", digits: 4 });

  if (mode === "scenario") {
    $("ground-truth-chart").classList.remove("is-hidden");
    $("ground-truth-note").classList.add("is-hidden");
    const truthRows = groundTruthComparison();
    groupedBars($("ground-truth-chart"), truthRows, { firstKey: "truth", secondKey: "model", max: 1, firstLabel: "생성 penalty · 정규화", secondLabel: "모델 중요도 · 정규화", firstColor: "#d7a33d", secondColor: "#087f73" });
  } else {
    $("ground-truth-chart").classList.add("is-hidden");
    $("ground-truth-note").classList.remove("is-hidden");
  }

  const distribution = state.result.distribution_comparison.map((row) => {
    const max = Math.max(Math.abs(row.normal.median || 0), Math.abs(row.low_yield.median || 0), 1e-9);
    return { label: featureLabel(row.feature), normal: Math.abs(row.normal.median || 0) / max, low: Math.abs(row.low_yield.median || 0) / max };
  });
  groupedBars($("distribution-chart"), distribution, { firstKey: "normal", secondKey: "low", max: 1, firstLabel: "정상군 중앙값 · 행별 정규화", secondLabel: "저수율군 중앙값 · 행별 정규화", firstColor: "#31536c", secondColor: "#d95d39" });

  lineChart($("time-chart"), state.result.monthly_low_yield.map((row) => ({ label: `${row.month}월`, value: row.low_yield_rate })), { min: 0, max: Math.max(...state.result.monthly_low_yield.map((row) => row.low_yield_rate || 0), 0.05) * 1.12, color: mode === "original" ? "#d95d39" : "#1794a5", format: (value) => `${Math.round(value * 100)}%` });

  if (mode === "scenario" && state.result.cause_pareto.length) {
    $("pareto-chart").classList.remove("is-hidden");
    $("pareto-note").classList.add("is-hidden");
    paretoChart($("pareto-chart"), state.result.cause_pareto.map((row) => ({ ...row, cause: causeLabel(row.cause) })), { color: "#087f73" });
  } else {
    $("pareto-chart").classList.add("is-hidden");
    $("pareto-note").classList.remove("is-hidden");
  }
  if (state.caseExplanation) renderCaseExplanation();
}

function groundTruthComparison() {
  const mappings = [
    ["Recipe: temperature", ["Process_Temperature_C"]], ["Recipe: pressure", ["Process_Pressure_Pa"]],
    ["Recipe: RF power", ["RF_Power_W"]], ["Environment: particles", ["Air_Particle_Count"]],
    ["Recipe: gas flow", ["Gas_Flow_Rate"]], ["Recipe: etch rate", ["Etch_Rate"]],
    ["Recipe: deposition rate", ["Deposition_Rate"]], ["Equipment: maintenance", ["Maintenance_Normal", "Maintenance_Required", "Maintenance_Scheduled"]],
  ];
  const importance = new Map(state.result.feature_importance.map((row) => [row.feature, row.combined]));
  const rows = mappings.map(([cause, features]) => ({ label: causeLabel(cause), truthRaw: Number(state.groundTruth[cause]?.mean || 0), modelRaw: features.reduce((sum, feature) => sum + Number(importance.get(feature) || 0), 0) }));
  const truthMax = Math.max(...rows.map((row) => row.truthRaw), 1e-12);
  const modelMax = Math.max(...rows.map((row) => row.modelRaw), 1e-12);
  return rows.map((row) => ({ label: row.label, truth: row.truthRaw / truthMax, model: row.modelRaw / modelMax }));
}

function requestCaseExplanation(sourceIndex) {
  if (!state.worker || !state.result || sourceIndex === "") return;
  state.worker.postMessage({ type: "explain-case", sourceIndex: Number(sourceIndex) });
}

function renderCaseExplanation() {
  const data = state.caseExplanation;
  if (!data) return;
  if (String($("analysis-case-select").value) !== String(data.source_index)) $("analysis-case-select").value = String(data.source_index);
  $("case-summary").innerHTML = `<div><span>예측 수율</span><strong>${formatNumber(data.predicted_yield, 2)}%</strong></div><div><span>실제 타깃</span><strong>${formatNumber(data.actual_yield, 2)}%</strong></div><div><span>설비</span><strong>EQ${String(data.equipment).padStart(4, "0")}</strong></div><div><span>교육용 cause</span><strong>${escapeHtml(causeLabel(data.scenario_ground_truth_cause))}</strong></div>`;
  const rows = data.contributions.map((row) => ({ label: featureLabel(row.feature), value: Math.abs(row.contribution), raw: row.contribution }));
  horizontalBars($("case-chart"), rows, { color: "#6657a8", digits: 3, format: (_value, row) => `${row.raw >= 0 ? "+" : ""}${formatNumber(row.raw, 3)}%p` });
}

function configureWhatIf() {
  const scenario = state.result?.config?.target_mode === "scenario";
  $("whatif-locked").classList.toggle("is-hidden", scenario);
  $("whatif-content").classList.toggle("is-hidden", !scenario);
  if (!scenario) return;
  const first = state.result.representative_cases?.[0];
  if (first) loadWhatIfCase(first.source_index);
}

function bindWhatIfControls() {
  $("whatif-case-select").addEventListener("change", () => loadWhatIfCase($("whatif-case-select").value));
  $("restore-whatif").addEventListener("click", () => loadWhatIfCase($("whatif-case-select").value));
  $$("#slider-list input[type='range']").forEach((input) => {
    input.addEventListener("input", () => {
      const field = input.closest(".slider-field");
      state.whatIfTouched.add(field.dataset.key);
      updateSliderOutput(field);
      scheduleWhatIf();
    });
    input.addEventListener("change", scheduleWhatIf);
  });
  $("slider-list").querySelector(".select-field select").addEventListener("change", () => {
    state.whatIfTouched.add("maintenance");
    scheduleWhatIf();
  });
}

function loadWhatIfCase(sourceIndex) {
  const item = state.result?.representative_cases?.find((row) => Number(row.source_index) === Number(sourceIndex));
  if (!item) return;
  $("whatif-case-select").value = String(item.source_index);
  state.whatIfOriginalValues = { ...item.values };
  state.whatIfTouched.clear();
  $$("#slider-list .slider-field").forEach((field) => {
    const key = field.dataset.key;
    field.querySelector("input").value = item.values[key];
    updateSliderOutput(field);
  });
  $("slider-list").querySelector(".select-field select").value = item.values.maintenance;
  scheduleWhatIf(0);
}

function updateSliderOutput(field) {
  const input = field.querySelector("input");
  const digits = ["deposition", "etch", "humidity"].includes(field.dataset.key) ? 1 : 0;
  field.querySelector("output").textContent = Number(input.value).toFixed(digits);
}

function scheduleWhatIf(delayMs = 180) {
  if (!state.worker || state.result?.config?.target_mode !== "scenario") return;
  window.clearTimeout(state.whatIfTimer);
  state.whatIfTimer = window.setTimeout(() => {
    const changes = {};
    $$("#slider-list .slider-field").forEach((field) => {
      const key = field.dataset.key;
      changes[key] = state.whatIfTouched.has(key)
        ? Number(field.querySelector("input").value)
        : Number(state.whatIfOriginalValues?.[key]);
    });
    changes.maintenance = state.whatIfTouched.has("maintenance")
      ? $("slider-list").querySelector(".select-field select").value
      : state.whatIfOriginalValues?.maintenance;
    state.worker.postMessage({ type: "what-if", sourceIndex: Number($("whatif-case-select").value), changes });
    $("whatif-status").className = "status-pill status-wait";
    $("whatif-status").textContent = "계산 중";
  }, delayMs);
}

function renderWhatIfResult() {
  const result = state.whatIf;
  $("whatif-before").textContent = `${formatNumber(result.before_yield, 2)}%`;
  $("whatif-after").textContent = `${formatNumber(result.after_yield, 2)}%`;
  $("whatif-before-bar").style.width = `${Math.max(0, Math.min(result.before_yield, 100))}%`;
  $("whatif-after-bar").style.width = `${Math.max(0, Math.min(result.after_yield, 100))}%`;
  $("whatif-before-risk").textContent = `저수율 확률 ${formatPercent(result.before_low_probability)}`;
  $("whatif-after-risk").textContent = `저수율 확률 ${formatPercent(result.after_low_probability)}`;
  $("whatif-score").textContent = formatSigned(result.improvement_score, 2);
  $("whatif-delta").textContent = `${formatSigned(result.yield_delta, 2)}%p`;
  $("whatif-count").textContent = `${result.changed_variable_count}개`;
  $("whatif-count-penalty").textContent = `−${formatNumber(result.count_penalty, 2)}`;
  $("whatif-magnitude-penalty").textContent = `−${formatNumber(result.magnitude_penalty, 2)}`;
  $("whatif-status").className = `status-pill ${result.improvement_score > 0 ? "status-success" : "status-wait"}`;
  $("whatif-status").textContent = result.changed_variable_count ? "변경 반영" : "원래 조건";
  $("whatif-change-list").innerHTML = result.applied_changes.length ? result.applied_changes.map((item) => `<li><strong>${escapeHtml(controlLabel(item.variable))}</strong> · ${escapeHtml(String(item.before))} → ${escapeHtml(String(item.after))}</li>`).join("") : "<li>변경한 변수가 없습니다. 현재 조건이 기준입니다.</li>";
}

function controlLabel(key) {
  return { temperature: "공정 온도", pressure: "공정 압력", rf_power: "RF Power", gas_flow: "Gas Flow", deposition: "증착률", etch: "식각률", humidity: "클린룸 습도", particles: "입자 수", maintenance: "유지보수 상태" }[key] || key;
}

function requestCsv() {
  if (!state.worker || !state.result) return;
  $("download-csv").disabled = true;
  $("download-csv").textContent = "CSV 생성 중…";
  state.worker.postMessage({ type: "export-csv" });
}

function downloadJson() {
  if (!state.result) return;
  const payload = buildResultPayload({
    result: state.result,
    provenance: state.provenance,
    auditSummary: state.summary?.original_audit,
    auditResults: state.auditResults,
    caseExplanation: state.caseExplanation,
    whatIf: state.whatIf,
  });
  triggerDownload(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" }), `fab_yield_lab_result_${fileStamp()}.json`);
  showToast("결과 JSON 다운로드를 준비했습니다.");
}

function downloadReport() {
  if (!state.result) return;
  const report = buildStudentReport({ result: state.result, whatIf: state.whatIf, audit: state.summary?.original_audit });
  triggerDownload(new Blob([report], { type: "text/html;charset=utf-8" }), `fab_yield_lab_student_report_${fileStamp()}.html`);
  showToast("학생 요약 HTML 보고서 다운로드를 준비했습니다.");
}

function buildHtmlReport() {
  const r = state.result;
  const c = r.classification;
  const whatIf = state.whatIf;
  const audit = state.summary?.original_audit || {};
  const topFeatures = r.feature_importance.slice(0, 10);
  const commonality = Object.entries(r.commonality).flatMap(([type, rows]) => rows.slice(0, 3).map((row) => ({ type, ...row })));
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FAB YIELD AI LAB 학생 실습 보고서</title><style>
  :root{--ink:#10263f;--muted:#667887;--line:#d8e2e4;--scenario:#087f73;--original:#d95d39}*{box-sizing:border-box}body{margin:0;color:var(--ink);font:15px/1.65 system-ui,-apple-system,"Segoe UI",sans-serif;background:#f3f6f6}.page{max-width:1050px;margin:30px auto;padding:34px;background:#fff;box-shadow:0 15px 40px #10263f18}.hero{padding:30px;color:#fff;background:linear-gradient(135deg,#10263f,#0a625e)}h1{margin:0;font-size:34px}h2{margin:32px 0 12px;font-size:22px}h3{font-size:16px}.badge{display:inline-block;margin:10px 6px 0 0;padding:5px 9px;border-radius:99px;font-size:10px;font-weight:800;background:#ffffff20}.warning{padding:14px;border-left:4px solid var(--original);background:#fff0ea}.edu{padding:14px;border-left:4px solid var(--scenario);background:#e9f7f4}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.metric{padding:13px;border:1px solid var(--line);border-radius:8px}.metric span{display:block;color:var(--muted);font-size:10px}.metric strong{font-size:21px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{padding:8px;border-bottom:1px solid var(--line);text-align:right}th:first-child,td:first-child{text-align:left}.small{color:var(--muted);font-size:12px}.footer{margin-top:36px;padding-top:18px;border-top:1px solid var(--line);color:var(--muted);font-size:11px}@media(max-width:700px){.page{margin:0;padding:18px}.metrics{grid-template-columns:repeat(2,1fr)}}@media print{body{background:#fff}.page{margin:0;max-width:none;box-shadow:none}}
  </style></head><body><main class="page"><header class="hero"><small>FAB YIELD AI LAB · BROWSER RUN REPORT</small><h1>학생 실습 결과 요약 보고서</h1><div><span class="badge">${escapeHtml(r.config.model_display)}</span><span class="badge">${escapeHtml(r.config.preset.toUpperCase())}</span><span class="badge">${escapeHtml(r.config.split)} split</span><span class="badge">seed 42</span></div></header>
  <section><h2>1. 데이터와 타깃 구분</h2><div class="warning"><strong>원본 데이터 감사</strong><br>250,000행 × 45열 · Defect_Type 결측 ${formatInt(audit.defect_type_missing_rows)}행 · Functional_Dies &gt; Total_Dies ${formatPercent(audit.functional_gt_total_rate)} · 계산 수율과 원본 수율 상관 ${formatNumber(audit.calculated_vs_original_yield_corr, 4)}.</div>${r.config.target_mode === "scenario" ? '<div class="edu"><strong>EDUCATIONAL SCENARIO</strong><br>이번 모델은 별도 Scenario target을 사용했습니다. 실제 fab 측정 수율이나 실제 recipe가 아닙니다.</div>' : '<div class="warning"><strong>ORIGINAL TARGET VALIDATION</strong><br>원본 타깃 모델은 높은 성능을 주장하기 위한 모델이 아니라 학습 신호 검증용입니다.</div>'}</section>
  <section><h2>2. 실험 설정</h2><table><tbody><tr><th>모드</th><td>${escapeHtml(r.config.target_mode)}</td><th>Feature</th><td>${r.config.feature_count}개 · 사전 입력만</td></tr><tr><th>분할</th><td>${escapeHtml(r.config.split)} · 학습 ${formatInt(r.config.train_rows)} / 테스트 ${formatInt(r.config.test_rows)}</td><th>모델</th><td>${escapeHtml(r.config.model_display)} · ${r.config.n_estimators} trees</td></tr></tbody></table></section>
  <section><h2>3. 기준선과 모델 성능</h2><div class="metrics"><div class="metric"><span>기준선 MAE</span><strong>${formatNumber(r.regression.baseline_mae, 3)}</strong></div><div class="metric"><span>모델 MAE</span><strong>${formatNumber(r.regression.model_mae, 3)}</strong></div><div class="metric"><span>RMSE</span><strong>${formatNumber(r.regression.rmse, 3)}</strong></div><div class="metric"><span>R²</span><strong>${formatNumber(r.regression.r2, 3)}</strong></div><div class="metric"><span>Accuracy</span><strong>${formatNumber(c.accuracy, 3)}</strong></div><div class="metric"><span>ROC-AUC</span><strong>${formatNumber(c.roc_auc, 3)}</strong></div><div class="metric"><span>PR-AUC</span><strong>${formatNumber(c.pr_auc, 3)}</strong></div><div class="metric"><span>F1</span><strong>${formatNumber(c.f1, 3)}</strong></div></div><p class="small">판정: ${escapeHtml(r.verdict.title)} ${escapeHtml(r.verdict.detail)}</p></section>
  <section><h2>4. 주요 점검 후보</h2><table><thead><tr><th>Feature</th><th>통합 중요도</th><th>회귀</th><th>분류</th></tr></thead><tbody>${topFeatures.map((row) => `<tr><td>${escapeHtml(featureLabel(row.feature))}</td><td>${formatNumber(row.combined, 4)}</td><td>${formatNumber(row.regression, 4)}</td><td>${formatNumber(row.classification, 4)}</td></tr>`).join("")}</tbody></table><p class="small">중요도는 모델의 연관성 기반 점검 후보이며 원인 확정이 아닙니다.</p></section>
  <section><h2>5. 공통성 후보</h2><table><thead><tr><th>구분</th><th>그룹</th><th>표본</th><th>평균 수율</th><th>저수율 비율</th></tr></thead><tbody>${commonality.map((row) => `<tr><td>${escapeHtml(row.type)}</td><td>${escapeHtml(row.group)}</td><td>${formatInt(row.count)}</td><td>${formatNumber(row.mean_yield, 2)}%</td><td>${formatPercent(row.low_yield_rate)}</td></tr>`).join("")}</tbody></table></section>
  <section><h2>6. What-if 변경 전후</h2>${whatIf ? `<div class="metrics"><div class="metric"><span>변경 전</span><strong>${formatNumber(whatIf.before_yield, 2)}%</strong></div><div class="metric"><span>변경 후</span><strong>${formatNumber(whatIf.after_yield, 2)}%</strong></div><div class="metric"><span>예측 증가량</span><strong>${formatSigned(whatIf.yield_delta, 2)}%p</strong></div><div class="metric"><span>개선 점수</span><strong>${formatSigned(whatIf.improvement_score, 2)}</strong></div></div><p class="small">변경 변수 ${whatIf.changed_variable_count}개 · 변수 수 penalty ${formatNumber(whatIf.count_penalty, 2)} · 변경량 penalty ${formatNumber(whatIf.magnitude_penalty, 2)}</p>` : '<p class="small">저장 시점에 what-if를 실행하지 않았습니다.</p>'}</section>
  <section><h2>7. 한계와 다음 검증</h2><ul><li>원본 Yield_Percentage와 계산 수율은 일치하지 않으며, 원본 모델은 기준선 수준입니다.</li><li>교육용 scenario는 의도적으로 만든 가상 window·penalty이며 실제 recipe가 아닙니다.</li><li>Feature importance, 분포 차이, commonality는 원인 확정이 아니라 로그·계측·DOE 후보입니다.</li><li>기본 모델은 직접 식별자와 검사 후 결과를 제외했습니다.</li><li>Batch 공통성은 별도 2,000행 preview 표본 점검입니다.</li></ul></section>
  <footer class="footer">생성 시각 ${escapeHtml(new Date().toLocaleString("ko-KR"))} · Source: Kaggle Semiconductor Yield Analytics Dataset. 제공 파일만으로 실제 fab 실측 및 라이선스를 단정하지 않음 · 브라우저 내부 계산</footer></main></body></html>`;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  state.downloadUrls.add(url);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  $("download-status").textContent = `${filename} · ${blob.size.toLocaleString("ko-KR")} bytes 준비 완료`;
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    state.downloadUrls.delete(url);
  }, 5000);
}

function revokeDownloads() {
  state.downloadUrls.forEach((url) => URL.revokeObjectURL(url));
  state.downloadUrls.clear();
}

function renderKnowledge(filter = "") {
  const query = filter.trim().toLowerCase();
  const items = KNOWLEDGE_ITEMS.filter((item) => `${item.title} ${item.tag} ${item.summary} ${item.detail}`.toLowerCase().includes(query));
  $("knowledge-grid").innerHTML = items.map((item, index) => `<article class="knowledge-card"><button type="button" aria-expanded="false" aria-controls="knowledge-detail-${index}"><span>${escapeHtml(item.tag)}</span><div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.summary)}</p></div><i aria-hidden="true">+</i></button><div class="knowledge-detail is-hidden" id="knowledge-detail-${index}"><p>${escapeHtml(item.detail)}</p></div></article>`).join("");
  $("knowledge-count").textContent = `${items.length}개 개념`;
  $$(".knowledge-card button", $("knowledge-grid")).forEach((button) => button.addEventListener("click", () => {
    const card = button.closest(".knowledge-card");
    const open = card.classList.toggle("is-open");
    button.setAttribute("aria-expanded", String(open));
    card.querySelector(".knowledge-detail").classList.toggle("is-hidden", !open);
  }));
}

function bindKnowledgeSearch() {
  $("knowledge-search").addEventListener("input", debounce((event) => renderKnowledge(event.target.value), 100));
}

function initializeEmptyCharts() {
  ["importance-chart", "ground-truth-chart", "case-chart", "distribution-chart", "time-chart", "pareto-chart"].forEach((id) => {
    const canvas = $(id);
    if (canvas) clearChart(canvas);
  });
}

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  if (!lines.length) return [];
  const headers = parseCsvLine(lines.shift());
  return lines.map((line) => {
    const values = parseCsvLine(line);
    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
  });
}

function parseCsvLine(line) {
  const result = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"' && quoted && line[i + 1] === '"') { value += '"'; i += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { result.push(value); value = ""; }
    else value += char;
  }
  result.push(value);
  return result;
}

function showToast(message, error = false) {
  const toast = document.createElement("div");
  toast.className = `toast${error ? " is-error" : ""}`;
  toast.textContent = message;
  $("toast-region").append(toast);
  window.setTimeout(() => toast.remove(), 4200);
}

function formatNumber(value, digits = 3) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  return Number(value).toLocaleString("ko-KR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function formatInt(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  return Math.round(Number(value)).toLocaleString("ko-KR");
}

function formatPercent(value, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  return `${(Number(value) * 100).toFixed(digits)}%`;
}

function formatSigned(value, digits = 2) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  const number = Number(value);
  return `${number > 0 ? "+" : ""}${number.toFixed(digits)}`;
}

function fileStamp() {
  const date = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
}

function delay(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function debounce(fn, wait) {
  let timer;
  return (...args) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), wait);
  };
}
