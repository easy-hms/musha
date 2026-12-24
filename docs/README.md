# Easy HMS Musha documentation

Easy HMS Musha is optometry practice software for a single clinic. One host computer runs it, and staff open it in a browser over the clinic network. These guides are grouped by who reads them.

## Getting started

- [Features](getting-started/features.md): what Easy HMS Musha does today, and what it does not do yet.
- [Installation](getting-started/installation.md): install Easy HMS Musha on the clinic host and check the download.
- [Pilot checklist](getting-started/pilot-checklist.md): set up one host and two staff devices, step by step.

## Running the clinic

- [Clinic administration](clinic/administration.md): add staff, recover passwords, and reconcile the cash drawer.

## Hosting

- [Clinic network deployment](hosting/lan-deployment.md): HTTPS for staff devices, certificate trust, and backup and restore. Windows and Linux installations include a copy as `LAN-DEPLOYMENT.md`.
- [Desktop console](hosting/desktop-console.md): run the clinic from Easy HMS Musha Console on macOS, and the Windows and Linux pilots.
- [Upgrading](hosting/upgrading.md): move to a new release, and go back if it fails.
- [Troubleshooting](hosting/troubleshooting.md): certificate warnings, unreachable addresses, and ports in use.

## Contributing

- [Development](contributing/development.md): local setup, HTTPS, demos, and repository layout.
- [Testing](contributing/testing.md): the checks to run, browser tests, and keeping the acceptance matrix in sync.
- [Frontend](contributing/frontend.md): UI styling rules and shared components.
- [Desktop console](contributing/desktop-console.md): build, test, and rehearse updates for the Tauri console.
- [Releases](contributing/releases.md): versioning, packaging, signing, and publishing.

## Architecture

- [Architecture decisions](architecture/decisions.md): the accepted decisions behind the design.
- [Staff access policy](architecture/staff-access-policy.md): which roles can do what.

## Project status

- [Product delivery](project/product-delivery.md): every clinic rule and the test that proves it.
- [Production hardening](project/production-hardening.md): the remaining operations, distribution, and code-structure work.
- [Dunhu readiness](project/dunhu-readiness.md): what Musha must get right now so the Dunhu edition can sync later.
