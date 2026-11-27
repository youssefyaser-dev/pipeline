# PipeLine

A CI pipeline runner in plain JavaScript. It reads a pipeline file, works out which job can start when, runs the steps through a function you provide, and draws the result as a timeline. Time is virtual, so a 3-minute pipeline runs in a few milliseconds.

![Timeline](docs/screenshots/green.png)

## Pipeline file
A small YAML subset (maps, lists, `[a, b]`, strings, numbers, booleans), parsed in `src/config.js` with line numbers in errors.

```yaml
stages: [build, test, deploy]
jobs:
  compile:
    stage: build
    steps:
      - npm run build
  lint:
    stage: test
    allow_failure: true
    steps:
      - npm run lint
  release:
    stage: deploy
    needs: [compile]
    steps:
      - ./deploy.sh
```

## Rules
- A job waits for its `needs` and for every job in earlier stages.
- `src/graph.js` orders jobs with Kahn's algorithm. A loop in `needs` is reported with the jobs involved.
- Steps run in order. The first failing step stops its job. `allow_failure: true` turns that into a warning and the pipeline stays green.
- A hard failure marks every job that depends on it as skipped. Independent jobs in the same stage still finish.
- `parallel` limits how many jobs run at once.

```js
import { loadPipeline } from './src/config.js';
import { run } from './src/runner.js';
const result = await run(loadPipeline(text), async (cmd, job) => ({ ok: true, ms: 1200 }), { parallel: 3 });
result.ok; result.duration; result.jobs;   // status, start, end and step logs per job
```

![Failing tests](docs/screenshots/failed-dark.png)

## Run and test
```
npm start      # http://localhost:8790
npm test
```
MIT licensed. The commands and timings in the page are made up.
