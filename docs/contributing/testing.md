# Testing

- [Introduction](#introduction)
- [Run the checks](#run-the-checks)
- [Browser tests](#browser-tests)
    - [Install the browsers](#install-the-browsers)
    - [Run the suite](#run-the-suite)
    - [Write a browser test](#write-a-browser-test)
- [Keep the acceptance matrix in sync](#keep-the-acceptance-matrix-in-sync)

## Introduction

Every clinic rule in Easy HMS Local has an ID in the [product delivery](../project/product-delivery.md) matrix, such as `EXAM-01`. Each ID is backed by a Playwright browser journey or a Go HTTP test. Every test runs against a fresh synthetic SQLite database, never your `.env` or clinic data.

## Run the checks

Run these from the repository root:

| Command | What it checks |
| --- | --- |
| `npm run verify` | The fast gate: versions, documentation links and structure, lint, types, development tooling, and browser-rule coverage. It then builds production assets and runs the Go tests and `go vet`. Run it before every pull request. |
| `npm run check` | Formatting and lint only. |
| `npm run types:check` | TypeScript types only. |
| `npm run build` | Production web assets. |
| `npm test` | The Go test suite. |
| `npm run test:e2e` | The Playwright browser journeys. Run it for any change a user can see. |
| `npm run doctor` | Your development environment. |

`npm run verify` includes an Inertia contract test. It checks that the page names in Go and the shared error page match the built React resolver.

> [!NOTE]
> Go HTTP tests that render pages read the built asset manifest. After you change frontend code, rebuild with `npm run build` before running those tests on their own. Likewise, never run an older Go binary against newly built assets.

Changes to the desktop console or the clinic payload also need the native checks in [Desktop console](desktop-console.md#build-and-test).

## Browser tests

### Install the browsers

```sh
npm exec --workspace @easy-hms-local/web -- playwright install chromium webkit
```

The browser tests do not need Caddy.

### Run the suite

```sh
npm run test:e2e                         # every journey
npm run test:e2e:smoke                   # the key Chromium journeys
npm run test:e2e -- --project=webkit     # WebKit only
npm run test:e2e -- --grep RX-01         # one rule
```

To debug, run a test with `--debug=cli` and attach the [Playwright CLI](https://playwright.dev/docs/getting-started-cli) to the session it prints. After a failure, traces and screenshots are in `.agents/artifacts/playwright-results/`.

### Write a browser test

- Start the title with the rule IDs it covers, such as `[EXAM-01, RX-01]`.
- Keep the action under test in the browser. Use the clinician-page and role fixtures to sign in, unless sign-in is what you are testing.
- Use authenticated HTTP requests only for setup that another journey already covers, never to skip the behavior under test.
- Make each test pass alone and in any order. Each one clones a synthetic template database, runs on its own port, and closes its own browser contexts.
- The synthetic host freezes the clinic clock. For scheduling edge cases, set a different instant and timezone with `test.use({ clinicClock: … })`.
- Use semantic locators and web-first assertions. When a filter loads asynchronously, wait for its network response, not a fixed delay.
- Name steps with `test.step` when a journey spans several rules.
- Prefer a few real journeys across features, plus targeted tests for exceptions.

## Keep the acceptance matrix in sync

The [product delivery](../project/product-delivery.md) matrix is the source of truth for what Easy HMS Local does. Update it in the same pull request as the behavior:

1. Before you build, add or update the rule: who acts, what they need first, and the observable result. Include at least one rejection, retry, or exception where it matters to the clinic.
2. Mark each row with its evidence. **Browser** rules need a Playwright test titled with the ID. **HTTP** rules name their Go test file instead.
3. When a test exposes a missing or ambiguous edge case, record the agreed behavior in the matrix first, then assert it.
4. When you defer work, leave a **Planned** row that says why. Never mark untested work as covered.

`npm run test:e2e` fails if a Browser row has no test, or if a test names an ID that is missing or not marked Browser. Operations and distribution work that is not yet a clinic rule belongs in [production hardening](../project/production-hardening.md) instead.
