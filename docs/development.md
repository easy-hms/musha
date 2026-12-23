# Develop Lara LAN

Install Go using the version in `apps/web/go.mod`, Node 24, and [Caddy](https://caddyserver.com/docs/install). Put `go` and `caddy` on `PATH`. From the workspace root:

1. Run `npm ci` and copy `apps/web/.env.example` to `apps/web/.env`.
2. In `apps/web`, run `go run . key:generate` and `go run . migrate`. Use `go run . staff:add-clinician` to create a local demo account; the password is not echoed.
3. From the workspace root, run `npm run dev` and open **<https://localhost:8443>** once your browser trusts the development CA. The command starts Caddy, Go, the queue worker, and Vite. Use synthetic patients for all demos.

## Local HTTPS

Caddy creates a project-local certificate authority on the first run. The public root is `apps/web/storage/framework/caddy/pki/authorities/local/root.crt`. Caddy does **not** change your trust store automatically. Trust only this public root on your development machine; never import or share `root.key`, and never bypass a browser certificate warning.

- macOS: Import `root.crt` in **Keychain Access → login** and explicitly trust it for SSL.
- Windows: After reviewing the local root, import it for your user with `certutil -user -addstore Root apps/web/storage/framework/caddy/pki/authorities/local/root.crt`.
- Linux: Import the root in your browser’s certificate settings or follow your distribution’s CA trust instructions. Some browsers use a separate trust store.

To check HTTPS without changing system trust, run `curl --cacert apps/web/storage/framework/caddy/pki/authorities/local/root.crt https://localhost:8443/up`. Restart the browser after importing the root if necessary. Keep the ignored Caddy storage directory to reuse the same CA on restart; if it is deleted, remove the old trust entry and trust the new public root.

The app, Vite assets, and hot reload all use the same HTTPS origin. Caddy and the upstream listeners are loopback-only. If a port is occupied, set `LARA_DEV_HTTPS_PORT`, `LARA_DEV_APP_PORT`, or `LARA_DEV_VITE_PORT` before running `npm run dev` (defaults: `8443`, `8000`, and `5173`). The printed HTTPS URL is the browser entry point. For other devices, use the separate [LAN deployment checklist](lan-deployment.md), not this development proxy.

## Checks

- Run `npm run doctor` to check local tool versions, dependencies, dev ports, and HTTPS setup. It does not print `.env` contents or start the clinic. A port in use may mean you already have a dev server running. The HTTPS probe runs only when the HTTPS port is occupied and reports curl's trust, not whether every browser trusts the certificate.
- Run `npm run verify` from the workspace root for the fast clinic gate. It checks versions, lint, types, development tooling, and browser-rule coverage; then builds production web assets and runs the Go tests and vet. The Inertia contract test checks literal Go page names and the shared error page against the built React resolver and emitted chunks.
- `npm run check` and `npm run types:check` check formatting, lint, and types.
- `npm run build`, `npm test`, and `go -C apps/web vet ./...` build assets and verify the Go app against isolated SQLite databases.
- Install the Playwright browsers with `npm exec --workspace @lara-lan/web -- playwright install chromium webkit`; then run `npm run test:e2e`. Tests use fresh synthetic SQLite databases, never the local `.env` or clinic data. Use `npm run test:e2e:smoke` for the key Chromium workflows or `npm run test:e2e -- --project=webkit` for WebKit.

The build and synthetic browser tests do not require Caddy. When serving built assets directly, rebuild and restart the Go server together; do not run an older Go binary against a newly generated asset manifest.

## Synthetic demos

Run `npm run demo` from the repository root. It builds the frontend, starts a fresh loopback-only clinic, and prints the browser URL and generated credentials for the admin, clinician, and staff roles. It seeds a small patient directory, an appointment for the displayed clinic date, a checked-in visit, and dispensing catalog items. The demo server does not read the app's `.env` or accept a database, port, or installation path. Press Ctrl+C to stop the server and discard the demo state under `.agents/artifacts/`.

## Layout

`apps/web` is the Go module and the Inertia/React app. Application settings live there, while the workspace root owns shared npm commands. Keep routes, handlers, models, and pages with their owning feature in `features/`. `platform/` owns Go framework wiring and the embedded HTML layout. `ui/` owns the shared React shell, reusable components, styles, and shared Inertia pages. Framework-managed schema history lives in `database/`.

See the [architecture decisions](architecture/decisions.md), [product delivery matrix](product-delivery.md), [production hardening workstream](production-hardening.md), and [release guide](releases.md).

## UI styling

Use Tailwind utilities for new layout, spacing, size, and typography. Use `text-xs` for metadata, `text-sm` for navigation and compact controls, `text-base` for reading and mobile inputs, `text-lg` for section headings, and `text-2xl`/`md:text-3xl` for page titles. Use `min-h-11` for form controls and primary touch actions; compact controls such as table sort buttons can be smaller. Prefer the shared spacing steps `1`, `2`, `3`, `4`, `6`, and `8`, `rounded-lg` for controls, and `rounded-xl` for cards. Reuse `TablePage`, `DataTable`, `FilterPanel`, and `Empty` rather than duplicating their layout.

Shared `clinic-*` primitives live in the Tailwind components layer so utilities can override them. Use custom CSS for print rules, calendar geometry, and animation or responsive behavior that is clearer as CSS. Instrument Sans and its license ship in the production build; do not add a runtime font CDN.

Reuse the Base UI dropdown menu for action lists and the Base UI tabs for panels within one page. Keep Inertia links for navigation between URLs. When tabs share a form, keep the panels mounted so hidden controls retain their values and submit together. Close menus around POST actions only after success so server errors can remain visible.
