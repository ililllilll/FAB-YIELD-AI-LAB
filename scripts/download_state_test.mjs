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
const elements = Object.fromEntries(['download-json','download-csv','download-report'].map(id => [id,{disabled:false,textContent:id}]));
const $ = id => elements[id];
const state = { result: null, busy: false };
const fn = new Function('state','$', `${extractFunction('updateDownloadAvailability')}; return updateDownloadAvailability;`)(state,$);
fn(false);
if (!Object.values(elements).every(x => x.disabled)) throw new Error('buttons must be disabled without result');
state.result = { config: {} }; fn(true);
if (!Object.values(elements).every(x => !x.disabled)) throw new Error('buttons must be enabled after result');
state.busy = true; fn(true);
if (!Object.values(elements).every(x => x.disabled)) throw new Error('buttons must be disabled while busy');
for (const token of ['handleWorkerError(details)', 'updateDownloadAvailability(false)', 'state.result = null;']) {
  if (!source.includes(token)) throw new Error(`missing failure guard: ${token}`);
}
console.log(JSON.stringify({ no_result:'disabled', has_result:'enabled', busy:'disabled' }));
