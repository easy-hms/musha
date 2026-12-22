# Lara LAN

An npm workspace containing a Laravel for Go app with Inertia and React.

## Install on a clinic host

On macOS 13 or later, open the installer package and then open **Lara LAN** in Applications. It starts the clinic locally and opens the browser. Enter the clinic name and the first administrator's details; setup signs you in and takes you to **Staff accounts**. Keep the app open while working. Closing the window leaves the clinic running; quitting the app stops it. The host does not need Go or Node.

To build the native installer on a development Mac, install Apple's Command Line Tools, run `npm ci`, then `npm run package:mac`. Use `npm run package:mac -- amd64` for an Intel Mac. The package is written to `.agents/artifacts/`. Local builds are ad hoc signed at the app level, with an unsigned installer. For distribution, pass `LARA_MAC_APP_SIGN_IDENTITY` and `LARA_MAC_INSTALLER_SIGN_IDENTITY` with the applicable Developer ID identities and notarize and staple the package before sharing.

CSV files use the exact header `name,email,role`; roles are `staff` or `clinician`. Imports are all-or-nothing, limited to 100 rows, and do not accept passwords. After import, generate the batch of setup links and share each one privately. No email server is needed: each person chooses their own password using a single-use link that expires after 48 hours. Links generated from the Mac's loopback address work only on that Mac; use a separate browser profile or private window so the admin stays signed in. For other devices, generate links from the clinic's LAN HTTPS address. Administrator accounts are never imported.

The Mac app keeps `.env` and SQLite under `~/Library/Application Support/Lara LAN Desktop`, separate from the app bundle, and does not automatically move data from an earlier Terminal installation. The desktop launcher is loopback-only and does not configure system startup, LAN HTTPS, firewall rules, or device trust. Follow `docs/lan-deployment.md` for a separately configured LAN host.

For Linux or command-line maintenance, `npm run package:installer -- linux amd64` builds the Terminal bundle. Extract it, run `./install.sh`, and follow the printed start command. An existing installation is not overwritten.

On a Mac with a signed update channel configured, choose **Lara LAN → Check for Updates…**. Updates replace the app, not the clinic data. Older installations need one package upgrade to get the updater. See [Mac release and update instructions](docs/mac-updates.md).

## Run from the workspace root

- `npm ci` installs frontend dependencies.
- For a fresh checkout, copy `apps/web/.env.example` to `apps/web/.env`. From `apps/web`, run `go run . key:generate` and `go run . migrate` to initialize the local SQLite database.
- `npm run dev` starts the Go server, queue worker, and Vite.
- `npm run build` builds the frontend assets.
- `npm test` runs the Go tests against isolated SQLite databases. Build the frontend assets first with `npm run build`.
- `npm run test:e2e` runs the Chromium journeys and targeted WebKit checks. First run `npm exec --workspace @lara-lan/web -- playwright install chromium webkit` and ensure `go` is on `PATH`. Each test starts its own loopback server with a fresh copy of a migrated, synthetic SQLite template; it does not use a demo database or the local `.env`.
- `npm run test:e2e:smoke` runs the core booking-to-handover and access-control journeys on Chromium. Run `npm run test:e2e -- --project=webkit` for just the WebKit checks.
- `npm run types:check` checks the frontend types.

When using `go run . serve` with built assets, rebuild and restart the server together. Do not run older Go binaries against the same `apps/web/public/build` directory after rebuilding: their Inertia responses may not match what the new React pages expect. During development, prefer `npm run dev` so both sides update together.

## App layout

`apps/web` is the full-stack app and the Go module root. App configuration lives at that level: `.env`, `.air.toml`, `vite.config.ts`, and `tsconfig.json`. The workspace root only owns JavaScript workspace setup and shared commands. Run direct Go and Laravel commands from `apps/web`.

```text
apps/web/
  features/
    welcome/       # Go routes and handler, React page, artwork, HTTP test
    users/         # User model and its factory
    optometry/     # Clinical exam state
    visits/        # Visit workspace and consultation workflow
  platform/       # Laravel boot, shared routes and middleware, views and error page
  database/       # Laravel-managed migrations, schema dumps, and seeders
  public/         # Static files and built assets
  storage/        # Runtime data
  tests/          # Shared HTTP test setup
  app.tsx         # Inertia entry point and page resolution
  app.css         # Shared styles
  main.go         # Server entry point
```

Add code to the feature that owns it, not to a global directory named after its technical role. A feature with a web page registers its routes from its Go package and renders a component by its app-relative path without the extension, for example `features/welcome/page`. Put shared Laravel wiring in `platform/`; keep migrations and schema dumps in `database/` so Laravel's CLI can manage them there.

## First clinic workflow

After migrating, run `go run . staff:add-clinician` from `apps/web` to create an account. The command prompts for a password without echoing it. Start the app and open `/login`, then choose **Patients → New patient → Register and check in**, record and finalize an exam, and complete the consultation. The onboarding page checks for possible matches and can also save a patient without opening a visit. Clinicians can save a draft and resume later. The visit update and its audit event commit together, including when a request is retried.

The optional **Insurance** and **Referrals** tabs can also be filled later from the patient profile. Insurance is recorded, not verified. Clinicians can attach private documents to incoming referrals and print issued outgoing referrals and prescriptions.

Use synthetic patient data for demos. Before clinical use, follow the [LAN deployment and recovery checklist](docs/lan-deployment.md) for HTTPS and SQLite backup and restore, including private attachments. After updating an existing installation, run `go run . migrate` from `apps/web` before restarting it.

See the [architecture decisions](.agents/artifacts/architecture-decisions.md) for the LAN storage, workflow boundaries, and audit design.
The [product delivery matrix](docs/product-delivery.md) records acceptance rules, edge cases, and which test layer verifies each one. On failure, Playwright saves traces, screenshots, clinic server logs, and a diagnostics attachment with rule IDs, the clinic clock, recent page paths, failed local requests, and browser errors under `.agents/artifacts/playwright-results/`.
