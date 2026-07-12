#!/usr/bin/env node
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../assets/app.js', import.meta.url), 'utf8');

function extractFunction(name) {
  const start = source.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`missing function ${name}`);
  const brace = source.indexOf('{', start);
  let depth = 0;
  for (let i = brace; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}') depth -= 1;
    if (depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`unclosed function ${name}`);
}

const elements = Object.fromEntries([
  'classification-heading', 'metric-recall-note', 'distribution-heading',
  'commonality-description', 'time-heading', 'distribution-chart', 'time-chart',
].map((id) => [id, { textContent: '', attrs: {}, setAttribute(key, value) { this.attrs[key] = value; } }]));

const $ = (id) => elements[id] || null;
const selectedTargetMode = () => 'scenario';
const factory = new Function('$', 'selectedTargetMode', `${extractFunction('modeTerms')}\n${extractFunction('updateModeTerminology')}\nreturn { modeTerms, updateModeTerminology };`);
const { updateModeTerminology } = factory($, selectedTargetMode);

updateModeTerminology('original');
const original = {
  classification: elements['classification-heading'].textContent,
  recall: elements['metric-recall-note'].textContent,
  distribution: elements['distribution-heading'].textContent,
  commonality: elements['commonality-description'].textContent,
  time: elements['time-heading'].textContent,
};
if (original.classification !== 'Pass/Fail 분류' || original.recall !== 'Fail 검출률' || original.distribution !== 'Pass군 vs Fail군 분포' || !original.commonality.includes('Fail 비율') || original.time !== '월별 Fail 비율') {
  throw new Error(`original terminology mismatch: ${JSON.stringify(original)}`);
}

updateModeTerminology('scenario');
const scenario = {
  classification: elements['classification-heading'].textContent,
  recall: elements['metric-recall-note'].textContent,
  distribution: elements['distribution-heading'].textContent,
  commonality: elements['commonality-description'].textContent,
  time: elements['time-heading'].textContent,
};
if (scenario.classification !== '저수율 분류' || scenario.recall !== '저수율 검출률' || scenario.distribution !== '정상군 vs 저수율군 분포' || !scenario.commonality.includes('저수율 비율') || scenario.time !== '월별 저수율 비율') {
  throw new Error(`scenario terminology mismatch: ${JSON.stringify(scenario)}`);
}

if (!source.includes('data.scenario_dominant_penalty') || !source.includes('mode === "scenario"')) {
  throw new Error('scenario-only case penalty guard missing');
}
console.log(JSON.stringify({ original, scenario, scenario_only_case_guard: true }, null, 2));
