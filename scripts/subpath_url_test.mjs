#!/usr/bin/env node
import fs from 'node:fs';
const app = fs.readFileSync(new URL('../assets/app.js', import.meta.url), 'utf8');
const worker = fs.readFileSync(new URL('../workers/yield-worker.mjs', import.meta.url), 'utf8');
const base = 'https://example.github.io/FAB-YIELD-AI-LAB/';
const paths = {
  worker: new URL('workers/yield-worker.mjs', base).href,
  python: new URL('python/yield_lab.py', base).href,
  data: new URL('data/yield_lab_250k.npz', base).href,
};
for (const url of Object.values(paths)) if (!url.startsWith(base)) throw new Error(`subpath escaped: ${url}`);
if (!app.includes('new URL(WORKER_URL, document.baseURI)')) throw new Error('app worker URL is not document.baseURI relative');
if (!app.includes('new URL("./", document.baseURI).href')) throw new Error('app base URL is not subpath safe');
if (!worker.includes('new URL(path, baseUrl).href')) throw new Error('worker resource URLs are not baseUrl relative');
if (!worker.includes('pyodide.mjs') || worker.includes('import' + 'Scripts(')) throw new Error('worker loader policy failed');
console.log(JSON.stringify(paths,null,2));
