// Build the public research overview from the frozen aggregate report.
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
const report = JSON.parse(await readFile('experiments/screened-v3/report.json', 'utf8'));
const fmt = number => number.toFixed(3);
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
await mkdir('dist/assets', { recursive: true });
for (const file of ['display.ttf','OFL.txt','apex.webp']) await copyFile('web/assets/'+file,'dist/assets/'+file);
await copyFile('web/style.css','dist/style.css');
await copyFile('web/icon.svg','dist/icon.svg');
const rows = Object.entries(report.by_race).map(([id,r]) =>
  '<tr><th>'+esc(report.audit[id].circuit)+'</th><td>'+r.n+'</td><td>'+fmt(r.mae_seconds)+'</td><td>'+fmt(r.baseline)+'</td><td>'+(100*r.coverage).toFixed(1)+'%</td></tr>').join('');
await writeFile('dist/index.html', '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>APEX Intelligence | Race pace research</title><link rel="stylesheet" href="/style.css"><link rel="icon" href="/icon.svg"><main><section class="hero"><div class="heroInner"><div class="kicker">Historical motorsport research</div><h1>APEX<br>Intelligence</h1><p>Forecasting next-lap pace from completed laps.</p><a class="primary" href="#results">Explore results ↓</a></div></section><section id="results" class="work"><h2>Three races. '+report.test.n.toLocaleString('en-US')+' scored laps.</h2><p>The relative pace model averaged '+fmt(report.test.mae_seconds)+' seconds of absolute error. Repeating the previous lap averaged '+fmt(report.contenders.persistence.mae_seconds)+' seconds on the same laps.</p><div class="scroll"><table><thead><tr><th>Race</th><th>Laps</th><th>Model MAE (s)</th><th>Baseline MAE (s)</th><th>80% interval coverage</th></tr></thead><tbody>'+rows+'</tbody></table></div><p>These retrospective results use a screened subset of lap records. Race replay, telemetry inspection and strategy simulation run in the local workstation.</p><a href="https://github.com/karna7777/APEX_INTELLIGENCE">Source and workstation setup →</a></section></main></html>');
