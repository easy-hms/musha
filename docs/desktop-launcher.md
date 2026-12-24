# Tauri clinic host

Lara LAN Console starts the bundled Go server and opens the clinic in the system browser. Staff still use the browser address configured for the clinic; the launcher does not grant access to any browser administration screens. Tauri is the only macOS launcher. Windows and Linux desktop builds remain pilots, and the release workflow does not publish an update manifest.

## Operate the launcher

- **Clinic status:** Start, open, stop, or restart the server. Closing the window hides it to the tray (or minimizes where a tray is unavailable); it does not stop the server. Use **Quit launcher** to stop the server and exit. Stop and restart allow in-flight requests to finish. The Go server also shuts down when its launcher pipe closes unexpectedly.
- **Staff access:** The server always binds to loopback at `SERVER_PORT` (default `8000`). The console bundles Caddy for LAN HTTPS. Enter the staff address under **Staff HTTPS address**; it suggests `<host>.local`, and IP addresses are refused. The console runs `clinic lan:configure`, restarts the clinic if it is running, and then supervises Caddy beside it. Caddy listens on port 443, or 8443 on Linux because the console does not ask for `setcap`. If Caddy cannot start, the clinic does not start either. If Caddy stops later, the status changes to **needs attention** and **Restart** brings it back. Once Caddy has created the clinic root certificate, the console shows its SHA-256 fingerprint, and **Show certificate file** opens `root.crt` in the file manager so you can [trust it on staff devices](lan-deployment.md#trust-the-clinic-certificate). Use **Copy staff link** and **Test staff link**; a successful test only proves reachability from the host. Verify from a staff device before sharing the address. A port already in use is an error, not an invitation to open another server.
- **Backups:** **Back up now** creates a consistent SQLite snapshot under `storage/backups`. The main window shows the newest snapshot and where it is. Keep separate protected backups of the data and `.env`; there is no in-app restore.
- **Diagnostics:** The export contains app version, platform, launcher status, and whether HTTPS, backup, and updates are configured. It excludes raw logs, URLs, environment values, database contents, and patient records.
- **Updates:** In a signed-channel build, check the version and notes before choosing **Install update**. Download and signature verification precede downtime. The launcher then stops the server and takes a snapshot before installing. If backup fails, it does not install. If the installer reports an error, the clinic stays stopped; check the installed version before reopening. On first launch of a new version the launcher snapshots the existing database again before migrating. Do not downgrade an upgraded clinic in place.

## Data locations

On macOS, the console uses `~/Library/Application Support/Lara LAN Desktop`. If moving from the old **Lara LAN** app, quit it and back up the data directory before installing **Lara LAN Console**. Open the console from the same macOS account so it can reuse SQLite, `.env`, and existing accounts. Both apps use the same `launch.lock`; do not run them together. Verify sign-in and any reverse proxy on `SERVER_PORT` (default `8000`) before removing the old app from Applications. Do not remove the data directory. Terminal installations are not imported automatically.

On Windows and Linux, the pilot uses `Lara LAN Desktop` under the current user’s app-data directory (`%APPDATA%` or `$XDG_DATA_HOME`, respectively). It does not automatically adopt terminal installations. The pilot requires `DATABASE_URL=sqlite:storage/database.sqlite`; it refuses alternate databases rather than migrating one without a known backup target. Do not point the pilot at live records for the first trial.

## Build and verify

Use a native runner with Go, Node, Rust, and the [Tauri platform prerequisites](https://v2.tauri.app/start/prerequisites/). From the repository root:

`desktop:prepare` stages the [shared clinic payload](releases.md#clinic-payload-boundary) in Tauri’s generated resources. The launcher does not build or copy web assets itself at packaging time.

```sh
npm ci
npm run desktop:prepare
npx --yes @tauri-apps/cli@2.10.1 icon apps/desktop/icon.svg --output apps/desktop/src-tauri/generated/icons
export CARGO_TARGET_DIR="$PWD/.agents/artifacts/tauri-build"
cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml
```

The launcher test starts two simulated release versions against an isolated SQLite directory. It exercises first setup and login, exclusive ownership, graceful stop, upgrade backup failure, successful migration, and downgrade rejection. This is not a signed updater installation test. To run the window locally, use `cargo run --locked --manifest-path apps/desktop/src-tauri/Cargo.toml` with the same target directory. This opens the current account’s actual launcher data path; use a disposable OS account or host for the pilot. The **Desktop launcher pilot** GitHub workflow packages unsigned test builds separately from stable releases.

## Rehearse signed updates

For a signing rehearsal, pass a Tauri config overlay to `tauri build --config` with `bundle.createUpdaterArtifacts: true` and `plugins.updater` configured with the pinned public key and HTTPS manifest endpoint. Inject `TAURI_SIGNING_PRIVATE_KEY` and its password through CI secrets, not the config. See the [Tauri updater guide](https://v2.tauri.app/plugin/updater/). Use the native publisher signing and notarization requirements for installers in addition to Tauri’s archive signature. Keep the source repository private; serve the manifest and archives from a distribution endpoint the clinic hosts can reach without embedded GitHub credentials.

Before publishing to clinics, install signed version A and update to version B on each supported packaging target using synthetic records, including an interrupted download and a failed backup. After a clean update, verify staff sign-in, existing data, the backup, and the expected host URL. Publish and verify immutable archives before swapping the manifest. The pilot workflow uploads build artifacts only; production update hosting and signed update rehearsals remain release gates.
