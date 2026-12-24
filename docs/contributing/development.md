# Development

- [Introduction](#introduction)
- [Requirements](#requirements)
- [Set up the project](#set-up-the-project)
- [Local HTTPS](#local-https)
    - [Trust the development certificate](#trust-the-development-certificate)
    - [Change the ports](#change-the-ports)
- [Synthetic demos](#synthetic-demos)
- [Repository layout](#repository-layout)
- [Next steps](#next-steps)

## Introduction

Easy HMS Musha is a [Laravel for Go](https://laravel.com/go/docs) server with an Inertia, React, and TypeScript frontend. Clinic data lives in SQLite. The macOS host console is a [Tauri](https://v2.tauri.app) app. This guide sets up a development machine. The [testing guide](testing.md) covers the checks to run before a pull request.

> [!WARNING]
> Never use real patient records in development, demos, or tests. Every command here works with synthetic data.

## Requirements

- Go, at the version in `apps/web/go.mod`
- Node 24
- [Caddy](https://caddyserver.com/docs/install)

Put `go` and `caddy` on your `PATH`. For desktop console work you also need stable Rust and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

After installing, run `npm run doctor` from the repository root. It checks tool versions, dependencies, dev ports, and local HTTPS, and says what to fix. It does not print `.env` or start the clinic.

## Set up the project

From the repository root:

```sh
npm ci
cp apps/web/.env.example apps/web/.env
go -C apps/web run . key:generate
go -C apps/web run . migrate
go -C apps/web run . staff:add-clinician
npm run dev
```

`staff:add-clinician` creates a local account, and asks for its password without echoing it. To give the local clinic a timezone other than your computer's, run `go -C apps/web run . clinic:timezone Africa/Harare`. `npm run dev` starts Caddy, the Go server, the queue worker, and Vite. Open **<https://localhost:8443>** once your browser [trusts the development certificate](#trust-the-development-certificate).

> [!NOTE]
> Before release, migrations are rewritten in place. If `migrate` fails or a page reports that the clinic installation row is missing, recreate the local database with `go -C apps/web run . migrate:fresh`. This deletes local development data, so never run it against a clinic.

## Local HTTPS

The app, Vite assets, and hot reload all share one HTTPS origin. Caddy and the servers behind it listen only on loopback. This proxy is for development only. To serve other devices, follow [clinic network deployment](../hosting/lan-deployment.md).

### Trust the development certificate

Caddy creates a project-local certificate authority on its first run. Its public root is:

```
apps/web/storage/framework/caddy/pki/authorities/local/root.crt
```

Caddy does **not** change your trust store, so trust this root yourself:

- **macOS:** import `root.crt` into **Keychain Access → login**, and set it to be trusted for SSL.
- **Windows:** review the root, then run `certutil -user -addstore Root apps/web/storage/framework/caddy/pki/authorities/local/root.crt`.
- **Linux:** import the root in your browser's certificate settings, or follow your distribution's CA trust instructions. Some browsers keep a separate trust store.

Restart the browser if it still warns. To check HTTPS without changing any trust store:

```sh
curl --cacert apps/web/storage/framework/caddy/pki/authorities/local/root.crt https://localhost:8443/up
```

> [!WARNING]
> Trust only this public root, and only on your development machine. Never import or share `root.key`, and never click through a certificate warning.

Caddy reuses the same certificate authority while its storage directory exists. If you delete it, remove the old trust entry and trust the new root.

### Change the ports

If a port is taken, set these before `npm run dev`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `EASY_HMS_MUSHA_DEV_HTTPS_PORT` | `8443` | The HTTPS address you open |
| `EASY_HMS_MUSHA_DEV_APP_PORT` | `8000` | The Go server |
| `EASY_HMS_MUSHA_DEV_VITE_PORT` | `5173` | The Vite dev server |

The HTTPS URL that `npm run dev` prints is always the one to open.

## Synthetic demos

For a walkthrough, run:

```sh
npm run demo
```

It builds the frontend and starts a fresh clinic on loopback. It prints the address and generated sign-in details for an admin, a clinician, and a staff account. The demo clinic has a few patients, an appointment for the displayed clinic date, a checked-in visit, and dispensing catalog items.

The demo never reads `apps/web/.env`, and it accepts no database, port, or installation path. Press Ctrl+C to stop it and discard its data under `.agents/artifacts/`.

> [!WARNING]
> Never seed or reset a real clinic for a demo. `npm run demo` is deliberately separate from `npm run dev` and from any clinic data.

## Repository layout

| Path | Contents |
| --- | --- |
| `apps/web/features/` | Clinic behavior. Each feature keeps its routes, handlers, models, React pages, and tests together. |
| `apps/web/ui/` | The shared React shell, reusable components, styles, and shared Inertia pages. |
| `apps/web/platform/` | Go framework wiring and the embedded HTML layout. |
| `apps/web/database/` | Migrations and schema history. |
| `apps/desktop/` | The Tauri host console. |
| `tooling/release/` | Packaging, installers, version sync, and package verification. |
| `tooling/dev/` | Developer-only tooling, such as `npm run doctor`. |
| `docs/` | This documentation. |

Application settings live in `apps/web`. The repository root owns the shared npm commands. `apps/web/AGENTS.md` lists the Go and Laravel conventions.

## Next steps

- [Testing](testing.md): what to run before a pull request.
- [Frontend](frontend.md): styling rules and shared components.
- [Architecture decisions](../architecture/decisions.md): why the code is shaped the way it is.
