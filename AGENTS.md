# Easy HMS Musha repository guide

- `apps/web/` — Go/Laravel and React/Inertia clinic app. Start with `apps/web/AGENTS.md` for conventions and installed framework documentation. Keep clinic behavior in `features/`, shared React UI in `ui/`, and Go wiring in `platform/`.
- `apps/desktop/` — Tauri host console and native lifecycle tests. It consumes the shared clinic payload and is not yet the stable updater.
- `tooling/release/` — Clinic payload, installers, version sync, and package verification. `tooling/dev/` holds developer-only tooling.
- `docs/` is organized by reader; `docs/README.md` is the index. `docs/contributing/` covers local setup, testing, frontend rules, and releases. `docs/project/product-delivery.md` holds the acceptance rules, and `docs/project/production-hardening.md` tracks the open operations, scaling, and layout workstream. Keep the docs in the house style: a table of contents and an Introduction on every page, short sentences, and `> [!NOTE]`/`> [!WARNING]` admonitions.

Commit messages and PR titles follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), as described in `CONTRIBUTING.md`, for example `fix(billing): …`.

Run `npm ci` from the root. Use `npm run doctor` to diagnose the development environment and `npm run verify` for the fast clinic gate. Run `npm run test:e2e` for browser changes and the native checks in `docs/contributing/desktop-console.md` for launcher or payload changes. Rebuild assets before standalone Go HTTP tests that render pages.

Use `npm run demo` for walkthroughs. It uses synthetic records on loopback and is deliberately separate from `npm run dev` and clinic data. Never seed or reset a real clinic for a demo. Put generated reports, logs, and build artifacts under `.agents/artifacts/`.
