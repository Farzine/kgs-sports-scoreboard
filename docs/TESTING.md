# Testing

| Level       | Where                    | What it covers                                                                                                         |
| ----------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Unit        | `src/**/*.test.{ts,tsx}` | Scoring, tie-breaks, draws, Swiss pairing, cuts, progression, times, CSV, the autosave and the forms of the score desk |
| Integration | `tests/integration/`     | Services on a real MongoDB replica set: sign-in, permissions, simultaneous scores, corrections, resets, public data    |
| Browser     | `tests/e2e/`             | The production build with a desktop and a phone: setting up, scoring every sport, live updates, TV display             |

```bash
npm run test:unit          # seconds
npm run test:integration   # starts its own MongoDB
npm run test:e2e           # builds first, then opens a browser
npm run check              # types, lint, unit and integration
```

The first browser run needs `npx playwright install chromium-headless-shell`.

## Good to know

- No test uses `.env.local`. Integration and browser tests start their own MongoDB in memory and set the address themselves.
- No test calls OpenRouter. The integration tests replace `fetch`, and the browser tests get their answer from `tests/e2e/fake-openrouter.mjs`.
- `tests/e2e/server.ts` fills that database with the demo event and four accounts. Their password is made up for every run.
- Browser tests run one after another because they share one event. Tests that change a result create their own competition where they can.
- `tests/e2e/visual.spec.ts` saves pictures of the main pages in `test-results/visual`. It checks layout and accessibility problems that a program can find. Look at the pictures yourself after a design change.
- After a failed browser test, `npx playwright show-report` shows a recording of every step.

## Adding a rule

Write the unit test next to the engine first, with the losing and the tied case. Then change the engine and `docs/SPORTS_SCORING_RULES.md`.
