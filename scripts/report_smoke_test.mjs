#!/usr/bin/env node
import { buildResultPayload, buildStudentReport } from "../assets/report.js";

const result = {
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
const audit = { defect_type_missing_rows: 41237, functional_gt_total_rate: 0.29794, calculated_vs_original_yield_corr: -0.0003359916 };
const whatIf = { before_yield: 66.18, after_yield: 75.26, yield_delta: 9.08, improvement_score: 7.01, changed_variable_count: 1, count_penalty: 0.35, magnitude_penalty: 1.72 };

const payload = buildResultPayload({ result, provenance: { source: "Kaggle" }, auditSummary: audit, auditResults: [], caseExplanation: null, whatIf, generatedAt: "2026-07-12T00:00:00.000Z" });
const json = JSON.stringify(payload, null, 2);
const html = buildStudentReport({ result, whatIf, audit, generatedAt: new Date("2026-07-12T00:00:00Z") });

const assertions = [
  [payload.project === "FAB YIELD AI LAB", "JSON project name"],
  [payload.model_result === result, "JSON model result"],
  [json.includes('"latest_what_if"'), "JSON what-if"],
  [html.startsWith("<!doctype html>"), "HTML doctype"],
  [html.includes("EDUCATIONAL SCENARIO"), "HTML scenario label"],
  [html.includes("실제 recipe가 아닙니다"), "HTML limitation"],
  [html.includes("변경 전"), "HTML what-if"],
  [html.length > 4000, "HTML self-contained content"],
];
const failed = assertions.filter(([passed]) => !passed);
if (failed.length) {
  failed.forEach(([, label]) => console.error(`FAIL ${label}`));
  process.exit(1);
}
console.log(JSON.stringify({ json_bytes: Buffer.byteLength(json), html_bytes: Buffer.byteLength(html), assertions: assertions.length }));
