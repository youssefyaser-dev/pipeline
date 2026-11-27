import { loadPipeline, ConfigError } from './src/config.js';
import { run } from './src/runner.js';
import { SAMPLE, fakeExec, TIMES } from './src/sample.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const SC = [['Green run (lint warns)', { fails: ['npm run lint'], parallel: 3 }], ['Unit tests fail', { fails: ['npm run lint', 'npm test -- --unit'], parallel: 3 }], ['One runner only', { fails: ['npm run lint'], parallel: 1 }]];
const COL = { success: 'var(--ok)', warning: 'var(--warn)', failed: 'var(--bad)', skipped: 'var(--skip)' };
$('sc').innerHTML = SC.map((s, i) => `<option value="${i}">${s[0]}</option>`).join(''); $('yml').value = SAMPLE;
const sec = (ms) => (ms / 1000).toFixed(0) + 's';

async function go() {
  const [, o] = SC[$('sc').value]; $('err').textContent = '';
  let p; try { p = loadPipeline($('yml').value); } catch (e) { if (!(e instanceof ConfigError)) throw e; $('err').textContent = e.message; return; }
  let r; try { r = await run(p, fakeExec(TIMES, new Set(o.fails)), { parallel: o.parallel }); } catch (e) { $('err').textContent = e.message; return; }
  const sm = r.summary, total = r.duration || 1;
  $('sum').innerHTML = `<div><span class="big ${r.ok ? 'ok' : 'bad'}">${r.ok ? 'Passed' : 'Failed'}</span><small>${esc(p.name)}</small></div><div><span class="big">${sec(r.duration)}</span><small>total time</small></div>` + ['success', 'warning', 'failed', 'skipped'].filter((k) => sm[k]).map((k) => `<div><span class="big" style="color:${COL[k]}">${sm[k]}</span><small>${k}</small></div>`).join('');
  const axis = `<div class="axis"><div></div><div><span>0s</span><span>${sec(total / 2)}</span><span>${sec(total)}</span></div><div></div></div>`;
  $('tl').innerHTML = axis + r.jobs.map((j) => `<div class="row"><div class="n" title="${esc(j.name)}">${esc(j.name)}<i>${esc(j.stage)}</i></div><div class="track">${j.status === 'skipped' ? '' : `<div class="bar" style="--c:${COL[j.status]};left:${(j.start / total) * 100}%;width:${Math.max(((j.end - j.start) / total) * 100, 0.8)}%"></div>`}</div><div class="t">${j.status === 'skipped' ? 'skipped' : sec(j.end - j.start)}</div></div>`).join('')
    + '<div class="leg">' + Object.keys(COL).map((k) => `<span><b style="--c:${COL[k]}"></b>${k}</span>`).join('') + '</div>';
}
$('yml').addEventListener('input', go); $('sc').onchange = go;
$('theme').onclick = () => { const d = document.documentElement; d.dataset.theme = d.dataset.theme === 'dark' ? '' : 'dark'; };
await go(); window.__ready = true;
