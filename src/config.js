// Reads a small YAML subset: nested maps by indentation, "- item" lists, [a, b] inline lists, strings, numbers, booleans.
export class ConfigError extends Error {}

const scalar = (s) => { s = s.trim(); if (s === 'true') return true; if (s === 'false') return false; if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s); if (/^(["']).*\1$/.test(s)) return s.slice(1, -1); if (s.startsWith('[') && s.endsWith(']')) return s.slice(1, -1).split(',').map((x) => x.trim()).filter(Boolean).map(scalar); return s; };

export function parseYaml(text) {
  const lines = text.replace(/\t/g, '  ').split('\n').map((raw, i) => ({ raw, n: i + 1, indent: raw.length - raw.trimStart().length, body: raw.trim() })).filter((l) => l.body && !l.body.startsWith('#'));
  let p = 0;
  function block(indent) {
    if (p >= lines.length || lines[p].indent < indent) return null;
    if (lines[p].body.startsWith('- ')) { const arr = []; while (p < lines.length && lines[p].indent === indent && lines[p].body.startsWith('- ')) arr.push(scalar(lines[p++].body.slice(2))); return arr; }
    const obj = {};
    while (p < lines.length && lines[p].indent === indent) {
      const l = lines[p++], m = /^([\w.-]+):\s*(.*)$/.exec(l.body);
      if (!m) throw new ConfigError(`Line ${l.n}: expected "key: value"`);
      if (m[2] !== '') obj[m[1]] = scalar(m[2]);
      else { const child = lines[p]; obj[m[1]] = child && child.indent > indent ? block(child.indent) : null; }
    }
    if (p < lines.length && lines[p].indent > indent) throw new ConfigError(`Line ${lines[p].n}: unexpected indentation`);
    return obj;
  }
  const out = block(lines.length ? lines[0].indent : 0);
  if (p < lines.length) throw new ConfigError(`Line ${lines[p].n}: unexpected indentation`);
  return out ?? {};
}

export function loadPipeline(text) {
  const c = parseYaml(text);
  if (!c.stages || !Array.isArray(c.stages) || !c.stages.length) throw new ConfigError('"stages" must be a list');
  if (!c.jobs || typeof c.jobs !== 'object') throw new ConfigError('"jobs" is missing');
  const jobs = {};
  for (const [name, j] of Object.entries(c.jobs)) {
    if (!j || !c.stages.includes(j.stage)) throw new ConfigError(`Job "${name}" needs a stage from: ${c.stages.join(', ')}`);
    const steps = [].concat(j.steps || []); if (!steps.length) throw new ConfigError(`Job "${name}" has no steps`);
    jobs[name] = { name, stage: j.stage, steps, needs: [].concat(j.needs || []), allowFailure: j.allow_failure === true };
    for (const n of jobs[name].needs) if (!c.jobs[n]) throw new ConfigError(`Job "${name}" needs unknown job "${n}"`);
  }
  return { name: c.name || 'pipeline', stages: c.stages, jobs };
}
