#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { buildResultPayload, buildStudentReport } from '../assets/report.js';

const [resultPath, outputDir] = process.argv.slice(2);
if (!resultPath || !outputDir) {
  console.error('Usage: node scripts/build_report_from_result.mjs <model-result.json> <output-dir>');
  process.exit(2);
}
const root = path.resolve(new URL('..', import.meta.url).pathname);
const result = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
const provenance = JSON.parse(fs.readFileSync(path.join(root, 'data/data_provenance.json'), 'utf8'));
const audit = JSON.parse(fs.readFileSync(path.join(root, 'data/full_audit_summary.json'), 'utf8'));
const casePath = path.join(path.dirname(resultPath), 'scenario_case.json');
const whatIfPath = path.join(path.dirname(resultPath), 'scenario_whatif.json');
const caseExplanation = fs.existsSync(casePath) ? JSON.parse(fs.readFileSync(casePath, 'utf8')) : null;
const whatIf = fs.existsSync(whatIfPath) ? JSON.parse(fs.readFileSync(whatIfPath, 'utf8')) : null;
fs.mkdirSync(outputDir, { recursive: true });
const payload = buildResultPayload({ result, provenance, auditSummary: audit, auditResults: [], caseExplanation, whatIf });
const html = buildStudentReport({ result, whatIf, audit });
const jsonOut = path.join(outputDir, 'fab_yield_lab_result.json');
const htmlOut = path.join(outputDir, 'fab_yield_lab_student_report.html');
fs.writeFileSync(jsonOut, JSON.stringify(payload, null, 2));
fs.writeFileSync(htmlOut, html);
if (!html.startsWith('<!doctype html>') || !html.includes('EDUCATIONAL SCENARIO')) throw new Error('invalid self-contained report');
if (payload.project_version !== '1.2.0-final') throw new Error('invalid project version');
console.log(JSON.stringify({ json: jsonOut, json_bytes: fs.statSync(jsonOut).size, html: htmlOut, html_bytes: fs.statSync(htmlOut).size }));
