import { ConfigError } from './config.js';

// A job depends on its explicit needs and on every job in earlier stages.
export function dependencies(p) {
  const rank = Object.fromEntries(p.stages.map((s, i) => [s, i])), deps = {};
  for (const j of Object.values(p.jobs)) deps[j.name] = new Set([...j.needs, ...Object.values(p.jobs).filter((o) => rank[o.stage] < rank[j.stage]).map((o) => o.name)]);
  return deps;
}
// Kahn's algorithm. Returns jobs in a valid order, or throws and names the jobs stuck in a loop.
export function order(p) {
  const deps = dependencies(p), left = new Map(Object.entries(deps).map(([k, v]) => [k, new Set(v)])), out = [];
  while (left.size) {
    const ready = [...left].filter(([, d]) => d.size === 0).map(([k]) => k).sort();
    if (!ready.length) throw new ConfigError(`Circular needs between: ${[...left.keys()].sort().join(', ')}`);
    for (const r of ready) { left.delete(r); out.push(r); for (const d of left.values()) d.delete(r); }
  }
  return out;
}
