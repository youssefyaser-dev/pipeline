import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYaml, loadPipeline, ConfigError } from '../src/config.js';
import { order, dependencies } from '../src/graph.js';
import { run } from '../src/runner.js';
import { SAMPLE, fakeExec } from '../src/sample.js';

test('yaml subset: maps, lists, inline lists, scalars', () => {
  const y = parseYaml('a: 1\nb: true\nc: hello\nd: [x, y]\ne:\n  f: "q"\n  g:\n    - one\n    - two\n# comment\n');
  assert.deepEqual(y, { a: 1, b: true, c: 'hello', d: ['x', 'y'], e: { f: 'q', g: ['one', 'two'] } });
});

test('yaml errors carry the line number', () => {
  assert.throws(() => parseYaml('a: 1\nnot a pair\n'), /Line 2/); assert.throws(() => parseYaml('a: 1\n    b: 2\n'), /Line 2.*indentation/);
});

test('pipeline loading validates stages, steps and needs', () => {
  const p = loadPipeline(SAMPLE); assert.equal(p.name, 'Harbor web app'); assert.equal(Object.keys(p.jobs).length, 8); assert.equal(p.jobs.lint.allowFailure, true);
  assert.throws(() => loadPipeline('stages: [a]\njobs:\n  x:\n    stage: b\n    steps: [ls]\n'), /needs a stage/);
  assert.throws(() => loadPipeline('stages: [a]\njobs:\n  x:\n    stage: a\n'), /no steps/);
  assert.throws(() => loadPipeline('stages: [a]\njobs:\n  x:\n    stage: a\n    needs: [nope]\n    steps: [ls]\n'), /unknown job "nope"/);
});

test('order respects stages and needs', () => {
  const p = loadPipeline(SAMPLE), o = order(p), at = (n) => o.indexOf(n);
  assert.ok(at('install') < at('compile') && at('compile') < at('unit') && at('unit') < at('image') && at('image') < at('staging') && at('staging') < at('smoke'));
  assert.deepEqual([...dependencies(p).image].sort(), ['api-tests', 'compile', 'install', 'lint', 'unit']);
});

test('circular needs are reported with the jobs involved', () => {
  const p = loadPipeline('stages: [s]\njobs:\n  a:\n    stage: s\n    needs: [b]\n    steps: [x]\n  b:\n    stage: s\n    needs: [a]\n    steps: [x]\n  c:\n    stage: s\n    steps: [x]\n');
  assert.throws(() => order(p), /Circular needs between: a, b/);
});

test('timeline: parallel jobs overlap, later stages wait', async () => {
  const r = await run(loadPipeline(SAMPLE), fakeExec(), { parallel: 3 }), by = Object.fromEntries(r.jobs.map((j) => [j.name, j]));
  assert.equal(by.install.start, 0); assert.equal(by.install.end, 21000); assert.equal(by.compile.start, 21000);
  assert.equal(by.unit.start, by.compile.end); assert.equal(by['api-tests'].start, by.compile.end);
  assert.equal(by.image.start, Math.max(by.lint.end, by.unit.end, by['api-tests'].end)); assert.equal(r.duration, by.smoke.end);
});

test('allow_failure keeps the pipeline green but marks a warning', async () => {
  const r = await run(loadPipeline(SAMPLE), fakeExec());
  assert.equal(r.ok, true); assert.equal(r.summary.warning, 1); assert.equal(r.summary.success, 7);
});

test('a hard failure skips everything after it', async () => {
  const r = await run(loadPipeline(SAMPLE), fakeExec(undefined, new Set(['npm test -- --unit'])));
  const by = Object.fromEntries(r.jobs.map((j) => [j.name, j.status]));
  assert.equal(r.ok, false); assert.equal(by.unit, 'failed'); assert.equal(by['api-tests'], 'success'); assert.equal(by.image, 'skipped'); assert.equal(by.smoke, 'skipped');
});

test('a failing step stops the rest of its job', async () => {
  const r = await run(loadPipeline(SAMPLE), fakeExec(undefined, new Set(['docker build -t harbor/web .'])));
  const image = r.jobs.find((j) => j.name === 'image'); assert.equal(image.status, 'failed'); assert.equal(image.logs.length, 1);
});

test('parallel limit delays jobs', async () => {
  const a = await run(loadPipeline(SAMPLE), fakeExec(), { parallel: 3 }), b = await run(loadPipeline(SAMPLE), fakeExec(), { parallel: 1 });
  assert.ok(b.duration > a.duration);
});
