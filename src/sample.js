export const SAMPLE = `name: Harbor web app
stages: [build, test, package, deploy]
jobs:
  install:
    stage: build
    steps:
      - npm ci
  compile:
    stage: build
    needs: [install]
    steps:
      - npm run build
  lint:
    stage: test
    allow_failure: true
    steps:
      - npm run lint
  unit:
    stage: test
    steps:
      - npm test -- --unit
  api-tests:
    stage: test
    steps:
      - npm test -- --api
  image:
    stage: package
    steps:
      - docker build -t harbor/web .
      - docker push harbor/web
  staging:
    stage: deploy
    steps:
      - ./deploy.sh staging
  smoke:
    stage: deploy
    needs: [staging]
    steps:
      - ./smoke.sh
`;
// Durations in milliseconds for each command. A failing lint run shows allow_failure at work.
export const TIMES = { 'npm ci': 21000, 'npm run build': 34000, 'npm run lint': 9000, 'npm test -- --unit': 26000, 'npm test -- --api': 41000, 'docker build -t harbor/web .': 48000, 'docker push harbor/web': 12000, './deploy.sh staging': 17000, './smoke.sh': 8000 };
export const FAILS = new Set(['npm run lint']);
export const fakeExec = (times = TIMES, fails = FAILS) => async (cmd) => ({ ok: !fails.has(cmd), ms: times[cmd] ?? 1000, log: fails.has(cmd) ? 'exit code 1' : 'ok' });
