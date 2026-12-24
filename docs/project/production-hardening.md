# Production hardening

- [Introduction](#introduction)
- [How to use this plan](#how-to-use-this-plan)
- [Exit criteria](#exit-criteria)
- [Sequencing](#sequencing)
- [A. Repository and docs consistency](#a-repository-and-docs-consistency)
- [B. Clinic operations](#b-clinic-operations)
- [C. Data integrity and security](#c-data-integrity-and-security)
- [D. Query growth and scalability](#d-query-growth-and-scalability)
- [E. Code structure and maintainability](#e-code-structure-and-maintainability)
- [F. Release and distribution](#f-release-and-distribution)
- [Out of scope](#out-of-scope)

## Introduction

This workstream makes Easy HMS Musha safe for a clinic to run without a developer present. The clinical workflows are delivered and covered by the [product delivery matrix](product-delivery.md). What remains is operations, distribution, query growth, and code layout. This plan comes from the 2026-12-22 application review.

## How to use this plan

- Each item has an ID (`HARD-xx`), a status, and a **Done when** check that someone else can verify. Statuses: **Open**, **In progress**, **Needs decision** (choose an approach before building), and **Done**.
- When an item changes behavior that staff or a host operator can observe, add or update the matching row in the [delivery matrix](product-delivery.md) in the same change. That might be a backup schedule, a throttle, or an upgrade path. Mark the row Planned until a test covers it. These IDs are for tracking only. `check-delivery.mjs` does not read them.
- Link the pull request next to the item when you start it. Mark an item Done only after its check passes on a fresh clone, not just on a working tree.
- Keep the [releases](../contributing/releases.md), [LAN deployment](../hosting/lan-deployment.md), and [getting started](../getting-started/installation.md) guides accurate as items land. Do not describe a capability in those guides before it ships.

## Exit criteria

The workstream is complete when a clinic can do all of the following on Windows, Linux, and macOS using only the release download and the shipped docs:

- install it
- reach it over LAN HTTPS
- survive a host reboot
- take scheduled off-host backups
- upgrade one version
- restore a backup on a separate host

Do the rehearsal with synthetic data only.

## Sequencing

1. **Track A first.** The repository must match the docs before any other change can be reviewed reliably.
2. **Tracks B and F next.** These are the release blockers.
3. **Tracks C and D can run in parallel with B and F.** Each item is small and independently shippable.
4. **Track E last.** Restructuring is easier once the operational behavior has stopped moving. Do it in separate, behavior-preserving pull requests.

## A. Repository and docs consistency

| ID | Status | Work | Done when |
| --- | --- | --- | --- |
| HARD-01 | Done | Commit the in-flight layout move (`8f9e0d5`). Shared React UI moves out of `platform/` and `platform/ui` into `ui/`, release tooling moves out of `apps/web/release` into `tooling/release`, the developer tooling into `tooling/dev`, and the root `AGENTS.md` is added. Remove the empty `apps/web/release/` and `apps/web/platform/ui/` directories. | A fresh clone of `main` passes `npm ci && npm run verify`, and `git ls-files` shows no paths under the old locations. |
| HARD-02 | Done | Move tracked reference material out of the gitignored `.agents/artifacts/` scratch area. Architecture and staff policy go to `docs/architecture/`, and the LAN rehearsal goes to `tooling/release/`. Update every link, and remove the `.gitignore` exceptions. | `.agents/artifacts/` has no tracked files, and no doc links to it except as a place for generated output. |
| HARD-03 | Done | Make the shipped `LAN-DEPLOYMENT.md` self-contained. It told operators to run a repo-only rehearsal script; that now lives in the release guide. | An installed copy references only files and commands present in the install or on the host. |
| HARD-04 | Done | Remove unused Laravel scaffold keys (Redis, SQS, AWS, Reverb, Slack) from `apps/web/.env.example`. | Every key in `.env.example` is read by the app or documented as optional. |
| HARD-05 | Done | Make the repository public. `easy-hms/musha` is public under AGPL-3.0. The docs are organized by reader, with an index and a table of contents on every page. `LICENSE`, `SECURITY.md`, and `CONTRIBUTING.md` are in place, with no links to private repositories. A scan of the full history found no secrets or real patient data. Branch protection requires the fast checks and the title check, and secret scanning, push protection, and private vulnerability reporting are on. | A visitor without repository access can follow every link in the README and `docs/`, and GitHub shows the AGPL-3.0 license. |

## B. Clinic operations

| ID | Status | Work | Done when |
| --- | --- | --- | --- |
| HARD-10 | Open | Schedule backups. Use the existing `maintenance:backup` command (`VACUUM INTO`) as the single supported method, which `lan-deployment.md` now documents in place of the `sqlite3 .backup` recipe. Add a schedule, retention pruning, and a configurable off-host destination. Back up `.env` and `APP_KEY` alongside, under protected permissions. | A fresh install produces timestamped backups on a schedule without operator action and prunes to the configured retention. A failed backup is visible to the host operator. |
| HARD-11 | Open | Add service supervision for terminal installs: a systemd unit on Linux, a scheduled task or service on Windows, and a launchd agent wherever the Mac launcher isn't in use. Today `start.sh` and `start.ps1` run in the foreground. | After the host reboots, or the server process is killed, the clinic answers `/up` again without anyone logging in. |
| HARD-12 | Open | Add an upgrade and rollback runbook for Windows and Linux installs. The installer refuses an existing directory, so ship an `upgrade` path that does four things. It backs up first. It replaces the binary and `public/` together. It migrates. It refuses a downgrade. | An operator upgrades version A to B in place, using the shipped docs only, and can roll back by restoring the pre-upgrade backup with the matching version A binary. |
| HARD-13 | Open | Write a live restore runbook: restoring after a failed disk or host, as distinct from the existing drill. Also write it into the OPS-02 sign-off. | A restore onto a separate host, from an off-host backup plus the protected `.env`, passes the integrity and attachment checks in `lan-deployment.md`. |
| HARD-14 | Open | Capture and rotate logs. Today it is `LOG_CHANNEL=stderr` with no capture. Keep PHI out of the logs. | Server output persists under `storage/logs` (or the platform log service) with bounded size, and the diagnostics export can report where the logs are without including their contents. |
| HARD-15 | In progress | Package LAN HTTPS. Decided: bundle Caddy in the Windows and Linux packages. The installer asks for the staff address, suggesting `<host>.local`, and runs `clinic lan:configure`. That writes the `Caddyfile`, `APP_URL`, and the secure-cookie and loopback-proxy settings. The start scripts run Caddy beside the clinic. Caddy uses port 443, or 8443 on Linux when the operator declines the one-time `setcap`. Package verification checks HTTPS, `Secure` cookies, and rejection by untrusting clients. On macOS, Easy HMS Musha Console bundles the same Caddy. Its **Staff HTTPS address** form runs `lan:configure`, the console supervises Caddy on port 443 (8443 on Linux pilots), and it shows the root certificate's fingerprint. The console's Rust supervision still needs a native run on a Mac. Only the public root certificate is distributed. Remaining: the device-trust and firewall checks on clinic hardware. | A clinic that follows the shipped docs gets a trusted HTTPS origin, `APP_URL` and secure cookies set correctly, and the app port unreachable from the LAN. |

## C. Data integrity and security

| ID | Status | Work | Done when |
| --- | --- | --- | --- |
| HARD-20 | Open | Confirm or set the SQLite connection behavior: WAL, `busy_timeout`, foreign keys, and immediate write transactions. Nothing in the repo sets these. Most read-then-write paths use plain `db.Transaction`, and only `billing/invoice_events.go` and `users/recovery.go` retry. | A Go test runs concurrent payments, lab handovers, and consultation completions against one SQLite file, with no 500 responses. Every write path either uses immediate transactions or retries on a busy database. |
| HARD-21 | Open | Validate referral uploads by their content. `features/patients/referral_documents.go` trusts the content type the client declares. Check the file's actual bytes (for example with `http.DetectContentType` or a PDF header check). | An HTTP test that uploads a non-PDF file labeled `application/pdf` is rejected. |
| HARD-22 | Open | Throttle `POST /staff/setup` the same way as `/staff/recover`. | An HTTP test shows the setup POST is rate-limited. |
| HARD-23 | Needs decision | Record the intended lab-page access. The lab show and print pages expose prescription optics to every staff role, while AUTH-01 restricts direct access to prescriptions. Either restrict the lab pages, or state the exception in AUTH-01 and AUTH-07 or a new rule. | The delivery matrix states who can see lab optics, and a test asserts it. |
| HARD-24 | Open | Write data-handling guidance: retention, host disk encryption, who may hold backups, and what the patient activity history does and does not audit. | `lan-deployment.md` (or a linked doc) covers retention, encryption at rest, and audit scope. Any gaps are recorded in the matrix as Planned rows. |

## D. Query growth and scalability

SQLite on one host is the intended topology and suits a single clinic. These items keep daily screens fast as the clinic's history grows. Measure each one against a synthetic database with several years of visits, and record the before and after timings in the pull request.

| ID | Status | Work | Done when |
| --- | --- | --- | --- |
| HARD-30 | Open | Stop re-deriving visit progress on every read. `features/visits/progress.go` evaluates a correlated `CASE` with nine branches for every visit row, and the queue, the dashboard, and the summaries all use it. Store the progress as a column, updated in the transactions that change it, or limit the derivation to an indexed candidate set. | The queue and dashboard query plans no longer scan every visit, and the existing visits, lab, and dashboard tests pass unchanged. |
| HARD-31 | Open | Make date filters and name search indexable. Store a clinic-local `checked_in_on` date in place of `date(checked_in_at,'localtime')`. Replace the `instr(lower(first||' '||last))` scans with a normalized name key or FTS5. Add indexes for `visits.stage` and `lab_orders.fulfillment_status`. | `EXPLAIN QUERY PLAN` for the queue, lab queue, and patient directory filters shows index use, and SCHED-07 and the clinic-midnight tests still pass. |
| HARD-32 | Open | Remove the repeated whole-table subquery in the patient directory. `features/patients/directory.go` runs a `GROUP BY` over all visits three times per request: for the summary, the count, and the page. | Each directory request touches the visits table at most once, and the result is bounded by page size. |
| HARD-33 | Needs decision | Choose where referral attachments are stored. They live in the database, up to 8 MB each, so the database and every full backup grow without bound. Either move them to `storage/` with a stored checksum and include them in HARD-10 backups, or keep them in the database and add a size warning. | The decision is recorded in [`docs/architecture/decisions.md`](../architecture/decisions.md). The restore drill still verifies the attachment checksum, and the host operator can see the database and attachment size. |

## E. Code structure and maintainability

Ship each item as a behavior-preserving pull request. Put no feature changes in the same pull request.

| ID | Status | Work | Done when |
| --- | --- | --- | --- |
| HARD-40 | Open | Extract `features/scheduling/` from `features/patients/`. It takes appointments, appointment outcomes, recall bookings, the schedule pages, and `profile/schedule`. Move the clinic clock (`ClinicNow`) to a neutral shared package. `billing` currently imports `patients` only for that clock. | `patients` holds only record, intake, onboarding, and maintenance code, and no feature imports `patients` just for the clock. |
| HARD-41 | Open | Consolidate the dispensing logic that lives in other features: `features/billing/dispensing.go` and `features/prescriptions/dispensing.go`. | The dispensing rules live under `features/dispensing/`, or behind one narrow interface that it owns. |
| HARD-42 | Open | Define the visit progress and eligibility rules once. Today `visits/progress.go`, `lab`, `billing`, and `dispensing` each encode the same conditions (`eligible`, `invoiceLabOrders`, `activeConfirmedOrders`). Do this together with HARD-30. | Each rule is defined in one package and reused, and a rule change touches one file. |
| HARD-43 | Open | Move the cross-feature journey tests out of `features/visits/`. That covers `lab_test.go`, `dispensing_test.go`, `invoice_events_test.go`, `prescription_billing_test.go`, and `cash_reconciliation_test.go`. Move each to the feature it tests, or to a clearly named integration package. Update the test references in the delivery matrix. | Each Go test lives with the feature it covers or in the integration package, and every HTTP row in the matrix points at the right file. |
| HARD-44 | Open | Share the queue UI. `features/visits/queue` and `features/lab/queue` duplicate their filters and tables. Promote the common parts to `ui/`, and move truly shared components (`visits/progress`, `dispensing/fitting`) out of the features that other features import them from. | No feature imports React modules from a sibling feature, and UI-02 and UI-05 pass. |
| HARD-45 | Open | Split the oversized modules: the dispensing page (about 550 lines), the prescriptions page (about 540), the users administration page (about 460), `billing/invoice-panel.tsx`, `dispensing/handler.go`, and `billing/handler.go`. | Each page file holds the Inertia wiring and composes its section components, and the existing browser journeys pass. |
| HARD-46 | Open | Contract-check the Inertia page props. The TypeScript prop types are written by hand, and `tests/contract/inertia_test.go` checks page names only. Generate the types from the Go structs, or extend the contract test to compare prop shapes. | Renaming a Go prop field without updating its page fails `npm run verify`. |
| HARD-47 | Needs decision | Decide on SSR. `vite.config.ts` and `app.tsx` configure SSR, but the Go server does not render on the server. Remove the SSR build, scripts, and `serverHead`, or wire SSR up deliberately. | There is one documented render mode, and `npm run build` produces only what that mode uses. |
| HARD-48 | Open | Prevent blank screens and silent failures. Add a React error boundary in `ClinicShell`, and surface the swallowed `catch` in `features/users/administration/page.tsx`. Audit the per-feature CSS against the Tailwind-first rules in [development](../contributing/frontend.md). | A render error shows the shared error page. No catch block discards an error the user needs to see. Custom CSS is limited to the allowed cases. |
| HARD-49 | Open | Organize `apps/web/tests/e2e/` into `specs/` and `support/`. Update the spec discovery in `check-delivery.mjs` in the same change. | The delivery check and the Playwright config find every spec at its new path. |

## F. Release and distribution

| ID | Status | Work | Done when |
| --- | --- | --- | --- |
| HARD-50 | In progress | Make the downloads reachable by clinics. Decided: make the repository public (HARD-05), so the README links to GitHub Releases work without an account. A separate distribution host may still be needed for the update feeds. | A clinic host without GitHub access can download each stable artifact, plus its checksum, from the README links. |
| HARD-51 | In progress | Sign what clinics download. Done: every workflow pins its actions to a commit SHA, and Dependabot keeps the pins current. The publish job can sign `SHA256SUMS` with minisign (`CHECKSUM_SIGN_RELEASES`) and checks the signature against the committed `tooling/release/minisign.pub`. The packager has a provider-neutral Authenticode hook for `clinic.exe`, `caddy.exe`, and the PowerShell scripts, and CI checks for valid, timestamped signatures (`WINDOWS_SIGN_RELEASES`). Remaining: generate and commit the minisign key, then choose and wire the Authenticode provider. | Every stable release asset carries a verifiable signature, and the verification steps are in `releases.md`. |
| HARD-52 | In progress | Tauri is the only macOS packaging path. Rehearse migration from previous desktop and terminal installations before enabling stable macOS downloads. Keep DESK-02 Planned until its signed update rehearsal passes on every supported platform. | A synthetic macOS migration preserves clinic data and verifies access on the configured port. A signed Tauri-to-Tauri update passes, and stable releases include signed, notarized Tauri installers. |
| HARD-53 | Open | Make the build reproducible enough to verify. Use `-trimpath`, set the version through `-ldflags`, and record the toolchain versions in `payload.json`. | Two CI builds of the same commit produce the same Go binary checksum for each target. |

## Out of scope

The following are out of scope for this workstream, as recorded in the delivery matrix:

- multi-clinic or multi-host deployments
- Electron or offline sync
- insurance claims
- external lab transmission

Clinical feature gaps, such as SCHED-08 (provider availability and reminders) and reporting or exports, stay in the delivery matrix rather than this plan.
