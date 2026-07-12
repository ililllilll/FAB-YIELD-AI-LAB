#!/usr/bin/env node
import { buildResultPayload, buildStudentReport } from "../assets/report.js";

const baseResult = {
  config: { target_mode: "scenario", model_display: "Extra Trees", preset: "quick", split: "time", feature_count: 42, train_rows: 20000, test_rows: 20000, n_estimators: 36 },
  regression: { baseline_mae: 4.697, model_mae: 2.144, rmse: 2.696, r2: 0.784 },
  classification: { accuracy: 0.863, roc_auc: 0.939, pr_auc: 0.889, f1: 0.798 },
  verdict: { title: "교육용 규칙 신호를 모델이 학습했습니다.", detail: "실제 recipe가 아닌 교육용 결과입니다." },
  feature_importance: [
    { feature: "Process_Temperature_C", combined: 0.31, regression: 0.33, classification: 0.29 },
    { feature: "Process_Pressure_Pa", combined: 0.11, regression: 0.12, classification: 0.10 },
  ],
  commonality: {
    fab: [{ group: "49", count: 410, mean_yield: 79.8, low_yield_rate: 0.44 }],
    line: [{ group: "18", count: 520, mean_yield: 80.1, low_yield_rate: 0.41 }],
  },
};
const audit = {
  defect_type_missing: { missing_rows: 41237 },
  die_logic: { functional_gt_total_rate: 0.29794, calculated_yield_vs_original_corr: -0.0003359916 },
  pass_fail: { yield_stats: { Pass: { mean: 80.027052 }, Fail: { mean: 79.959050 } } },
};
const whatIf = { before_yield: 66.18, after_yield: 75.26, yield_delta: 9.08, improvement_score: 7.01, changed_variable_count: 1, count_penalty: 0.35, magnitude_penalty: 1.72 };

const scenarioResult = structuredClone(baseResult);
const payload = buildResultPayload({ result: scenarioResult, provenance: { source: "Kaggle" }, auditSummary: audit, auditResults: [], caseExplanation: { scenario_dominant_penalty: "Recipe: temperature" }, whatIf, generatedAt: "2026-07-13T00:00:00.000Z" });
const scenarioHtml = buildStudentReport({ result: scenarioResult, whatIf, audit, generatedAt: new Date("2026-07-13T00:00:00Z") });

const originalResult = structuredClone(baseResult);
originalResult.config.target_mode = "original";
originalResult.classification = { accuracy: 0.899, roc_auc: 0.520, pr_auc: 0.101, f1: 0.001 };
originalResult.verdict = { title: "공정 이전 변수에서 신뢰할 학습 신호를 찾지 못했습니다.", detail: "원본 타깃 검증 결과입니다." };
const originalHtml = buildStudentReport({ result: originalResult, whatIf: null, audit, generatedAt: new Date("2026-07-13T00:00:00Z") });
const originalPayload = buildResultPayload({ result: originalResult, provenance: {}, auditSummary: audit, auditResults: [], caseExplanation: { actual_low_flag: 1 }, whatIf, generatedAt: "2026-07-13T00:00:00.000Z" });

const json = JSON.stringify(payload, null, 2);
const assertions = [
  [payload.project_version === "1.2.0-final", "JSON project version"],
  [json.includes('"latest_what_if"'), "scenario JSON what-if"],
  [scenarioHtml.startsWith("<!doctype html>"), "HTML doctype"],
  [scenarioHtml.includes("Scenario_Dominant_Penalty"), "scenario dominant penalty wording"],
  [scenarioHtml.includes("저수율 비율"), "scenario rate wording"],
  [originalHtml.includes("Pass군 vs Fail군"), "original group wording"],
  [originalHtml.includes("Fail 비율"), "original rate wording"],
  [!originalHtml.includes("Scenario_Dominant_Penalty"), "original report hides scenario penalty"],
  [originalPayload.latest_what_if === null, "original JSON hides scenario what-if"],
  [scenarioHtml.length > 4500 && originalHtml.length > 4000, "self-contained report content"],
];
const failed = assertions.filter(([passed]) => !passed);
if (failed.length) {
  failed.forEach(([, label]) => console.error(`FAIL ${label}`));
  process.exit(1);
}
console.log(JSON.stringify({ scenario_html_bytes: Buffer.byteLength(scenarioHtml), original_html_bytes: Buffer.byteLength(originalHtml), assertions: assertions.length }));
