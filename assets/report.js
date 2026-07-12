import { featureLabel } from "./knowledge.js";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
}

function number(value, digits = 3) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  return Number(value).toLocaleString("ko-KR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function integer(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  return Math.round(Number(value)).toLocaleString("ko-KR");
}

function percent(value, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  return `${(Number(value) * 100).toFixed(digits)}%`;
}

function signed(value, digits = 2) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  const parsed = Number(value);
  return `${parsed > 0 ? "+" : ""}${parsed.toFixed(digits)}`;
}

export function buildResultPayload({ result, provenance, auditSummary, auditResults, caseExplanation, whatIf, generatedAt = new Date().toISOString() }) {
  return {
    generated_at: generatedAt,
    project: "FAB YIELD AI LAB",
    data_provenance: provenance,
    original_data_audit: auditSummary,
    selected_audit_results: auditResults,
    model_result: result,
    latest_case_explanation: caseExplanation,
    latest_what_if: whatIf,
  };
}

export function buildStudentReport({ result, whatIf = null, audit = {}, generatedAt = new Date() }) {
  if (!result?.config || !result?.regression || !result?.classification) throw new Error("완전한 모델 결과가 필요합니다.");
  const classification = result.classification;
  const topFeatures = (result.feature_importance || []).slice(0, 10);
  const commonality = Object.entries(result.commonality || {}).flatMap(([type, rows]) => rows.slice(0, 3).map((row) => ({ type, ...row })));
  const generated = generatedAt instanceof Date ? generatedAt.toLocaleString("ko-KR") : String(generatedAt);
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FAB YIELD AI LAB 학생 실습 보고서</title><style>
  :root{--ink:#10263f;--muted:#667887;--line:#d8e2e4;--scenario:#087f73;--original:#d95d39}*{box-sizing:border-box}body{margin:0;color:var(--ink);font:15px/1.65 system-ui,-apple-system,"Segoe UI",sans-serif;background:#f3f6f6}.page{max-width:1050px;margin:30px auto;padding:34px;background:#fff;box-shadow:0 15px 40px #10263f18}.hero{padding:30px;color:#fff;background:linear-gradient(135deg,#10263f,#0a625e)}h1{margin:0;font-size:34px}h2{margin:32px 0 12px;font-size:22px}h3{font-size:16px}.badge{display:inline-block;margin:10px 6px 0 0;padding:5px 9px;border-radius:99px;font-size:10px;font-weight:800;background:#ffffff20}.warning{margin-top:10px;padding:14px;border-left:4px solid var(--original);background:#fff0ea}.edu{margin-top:10px;padding:14px;border-left:4px solid var(--scenario);background:#e9f7f4}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.metric{padding:13px;border:1px solid var(--line);border-radius:8px}.metric span{display:block;color:var(--muted);font-size:10px}.metric strong{font-size:21px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{padding:8px;border-bottom:1px solid var(--line);text-align:right}th:first-child,td:first-child{text-align:left}.small{color:var(--muted);font-size:12px}.footer{margin-top:36px;padding-top:18px;border-top:1px solid var(--line);color:var(--muted);font-size:11px}@media(max-width:700px){.page{margin:0;padding:18px}.metrics{grid-template-columns:repeat(2,1fr)}}@media print{body{background:#fff}.page{margin:0;max-width:none;box-shadow:none}}
  </style></head><body><main class="page"><header class="hero"><small>FAB YIELD AI LAB · BROWSER RUN REPORT</small><h1>학생 실습 결과 요약 보고서</h1><div><span class="badge">${escapeHtml(result.config.model_display)}</span><span class="badge">${escapeHtml(result.config.preset.toUpperCase())}</span><span class="badge">${escapeHtml(result.config.split)} split</span><span class="badge">seed 42</span></div></header>
  <section><h2>1. 데이터와 타깃 구분</h2><div class="warning"><strong>원본 데이터 감사</strong><br>250,000행 × 45열 · Defect_Type 결측 ${integer(audit.defect_type_missing_rows)}행 · Functional_Dies &gt; Total_Dies ${percent(audit.functional_gt_total_rate)} · 계산 수율과 원본 수율 상관 ${number(audit.calculated_vs_original_yield_corr, 4)}.</div>${result.config.target_mode === "scenario" ? '<div class="edu"><strong>EDUCATIONAL SCENARIO</strong><br>이번 모델은 별도 Scenario target을 사용했습니다. 실제 fab 측정 수율이나 실제 recipe가 아닙니다.</div>' : '<div class="warning"><strong>ORIGINAL TARGET VALIDATION</strong><br>원본 타깃 모델은 높은 성능을 주장하기 위한 모델이 아니라 학습 신호 검증용입니다.</div>'}</section>
  <section><h2>2. 실험 설정</h2><table><tbody><tr><th>모드</th><td>${escapeHtml(result.config.target_mode)}</td><th>Feature</th><td>${result.config.feature_count}개 · 사전 입력만</td></tr><tr><th>분할</th><td>${escapeHtml(result.config.split)} · 학습 ${integer(result.config.train_rows)} / 테스트 ${integer(result.config.test_rows)}</td><th>모델</th><td>${escapeHtml(result.config.model_display)} · ${result.config.n_estimators} trees</td></tr></tbody></table></section>
  <section><h2>3. 기준선과 모델 성능</h2><div class="metrics"><div class="metric"><span>기준선 MAE</span><strong>${number(result.regression.baseline_mae, 3)}</strong></div><div class="metric"><span>모델 MAE</span><strong>${number(result.regression.model_mae, 3)}</strong></div><div class="metric"><span>RMSE</span><strong>${number(result.regression.rmse, 3)}</strong></div><div class="metric"><span>R²</span><strong>${number(result.regression.r2, 3)}</strong></div><div class="metric"><span>Accuracy</span><strong>${number(classification.accuracy, 3)}</strong></div><div class="metric"><span>ROC-AUC</span><strong>${number(classification.roc_auc, 3)}</strong></div><div class="metric"><span>PR-AUC</span><strong>${number(classification.pr_auc, 3)}</strong></div><div class="metric"><span>F1</span><strong>${number(classification.f1, 3)}</strong></div></div><p class="small">판정: ${escapeHtml(result.verdict.title)} ${escapeHtml(result.verdict.detail)}</p></section>
  <section><h2>4. 주요 점검 후보</h2><table><thead><tr><th>Feature</th><th>통합 중요도</th><th>회귀</th><th>분류</th></tr></thead><tbody>${topFeatures.map((row) => `<tr><td>${escapeHtml(featureLabel(row.feature))}</td><td>${number(row.combined, 4)}</td><td>${number(row.regression, 4)}</td><td>${number(row.classification, 4)}</td></tr>`).join("")}</tbody></table><p class="small">중요도는 모델의 연관성 기반 점검 후보이며 원인 확정이 아닙니다.</p></section>
  <section><h2>5. 공통성 후보</h2><table><thead><tr><th>구분</th><th>그룹</th><th>표본</th><th>평균 수율</th><th>저수율 비율</th></tr></thead><tbody>${commonality.map((row) => `<tr><td>${escapeHtml(row.type)}</td><td>${escapeHtml(row.group)}</td><td>${integer(row.count)}</td><td>${number(row.mean_yield, 2)}%</td><td>${percent(row.low_yield_rate)}</td></tr>`).join("")}</tbody></table></section>
  <section><h2>6. What-if 변경 전후</h2>${whatIf ? `<div class="metrics"><div class="metric"><span>변경 전</span><strong>${number(whatIf.before_yield, 2)}%</strong></div><div class="metric"><span>변경 후</span><strong>${number(whatIf.after_yield, 2)}%</strong></div><div class="metric"><span>예측 증가량</span><strong>${signed(whatIf.yield_delta, 2)}%p</strong></div><div class="metric"><span>개선 점수</span><strong>${signed(whatIf.improvement_score, 2)}</strong></div></div><p class="small">변경 변수 ${whatIf.changed_variable_count}개 · 변수 수 penalty ${number(whatIf.count_penalty, 2)} · 변경량 penalty ${number(whatIf.magnitude_penalty, 2)}</p>` : '<p class="small">저장 시점에 what-if를 실행하지 않았습니다.</p>'}</section>
  <section><h2>7. 한계와 다음 검증</h2><ul><li>원본 Yield_Percentage와 계산 수율은 일치하지 않으며, 원본 모델은 기준선 수준입니다.</li><li>교육용 scenario는 의도적으로 만든 가상 window·penalty이며 실제 recipe가 아닙니다.</li><li>Feature importance, 분포 차이, commonality는 원인 확정이 아니라 로그·계측·DOE 후보입니다.</li><li>기본 모델은 직접 식별자와 검사 후 결과를 제외했습니다.</li><li>Batch 공통성은 별도 2,000행 preview 표본 점검입니다.</li></ul></section>
  <footer class="footer">생성 시각 ${escapeHtml(generated)} · Source: Kaggle Semiconductor Yield Analytics Dataset. 제공 파일만으로 실제 fab 실측 및 라이선스를 단정하지 않음 · 브라우저 내부 계산</footer></main></body></html>`;
}

