import { dependencies, order } from './graph.js';

// Runs a pipeline on a virtual clock. `exec(cmd, job)` returns { ok, ms, log? } (it may be async).
// Jobs start when every dependency has finished, up to `parallel` at a time.
export async function run(p, exec, { parallel = 3 } = {}) {
  const deps = dependencies(p); const seq = order(p);
  const res = {}; let failed = false; const slots = Array(parallel).fill(0);
  for (const name of seq) {
    const job = p.jobs[name], d = [...deps[name]];
    const brokenDep = d.some((x) => res[x].status === 'failed' || res[x].status === 'skipped');
    const readyAt = Math.max(0, ...d.map((x) => res[x].end));
    if (brokenDep && !d.every((x) => res[x].status === 'success' || res[x].status === 'warning' || (res[x].status === 'failed' && p.jobs[x].allowFailure))) { res[name] = { name, stage: job.stage, status: 'skipped', start: readyAt, end: readyAt, logs: [] }; continue; }
    const slot = slots.indexOf(Math.min(...slots)), start = Math.max(readyAt, slots[slot]); let t = start, status = 'success'; const logs = [];
    for (const cmd of job.steps) {
      const r = await exec(cmd, job); t += r.ms; logs.push({ cmd, ok: r.ok, ms: r.ms, log: r.log || '' });
      if (!r.ok) { status = job.allowFailure ? 'warning' : 'failed'; break; }
    }
    slots[slot] = t; res[name] = { name, stage: job.stage, status, start, end: t, logs };
    if (status === 'failed') failed = true;
  }
  const jobs = seq.map((n) => res[n]);
  return { jobs, ok: !failed, duration: Math.max(0, ...jobs.map((j) => j.end)), summary: jobs.reduce((s, j) => ({ ...s, [j.status]: (s[j.status] || 0) + 1 }), {}) };
}
