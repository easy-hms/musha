# Desktop console

- [Introduction](#introduction)
- [Build and test](#build-and-test)
- [Run the console locally](#run-the-console-locally)
- [Rehearse signed updates](#rehearse-signed-updates)

## Introduction

Easy HMS Musha Console lives in `apps/desktop/`. It is a Tauri app that supervises the clinic server and Caddy. Its screen is plain HTML, CSS, and JavaScript in `apps/desktop/ui/`, and its native code is Rust in `apps/desktop/src-tauri/`. Host operators should read the [desktop console](../hosting/desktop-console.md) guide instead.

The console does not build the clinic itself. `npm run desktop:prepare` stages the shared [clinic payload](releases.md#clinic-payload) into Tauri's generated resources: the Go server, its web assets, and Caddy.

## Build and test

You need Go, Node, stable Rust, and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform. From the repository root:

```sh
npm ci
npm run desktop:prepare
npx --yes @tauri-apps/cli@2.10.1 icon apps/desktop/icon.svg --output apps/desktop/src-tauri/generated/icons
export CARGO_TARGET_DIR="$PWD/.agents/artifacts/tauri-build"
cargo fmt --check --manifest-path apps/desktop/src-tauri/Cargo.toml
cargo clippy --locked --all-targets --manifest-path apps/desktop/src-tauri/Cargo.toml -- -D warnings
cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml
```

The test starts two simulated release versions against an isolated SQLite directory. It covers first setup and sign-in, exclusive ownership of the data directory, graceful stop, a failed upgrade backup, a successful migration, and a refused downgrade. It does not install a signed update.

Pull requests run these checks on Linux. The **Desktop launcher pilot** workflow builds unsigned test bundles for macOS, Windows, and Linux. It runs only when started by hand, and stays separate from stable releases.

## Run the console locally

```sh
cargo run --locked --manifest-path apps/desktop/src-tauri/Cargo.toml
```

Use the same `CARGO_TARGET_DIR` as above.

> [!WARNING]
> The console opens the real data directory for your OS account. Run it under a disposable account or on a spare machine, never on a clinic host.

## Rehearse signed updates

Signed updates are not enabled yet. To rehearse them:

1. Pass a config overlay to `tauri build --config`. Set `bundle.createUpdaterArtifacts: true`, and configure `plugins.updater` with the pinned public key and the HTTPS manifest endpoint. See the [Tauri updater guide](https://v2.tauri.app/plugin/updater/).
2. Inject `TAURI_SIGNING_PRIVATE_KEY` and its password through CI secrets, never the config file.
3. Sign and notarize the installers with each platform's own requirements, in addition to Tauri's archive signature.
4. Serve the manifest and archives from a distribution endpoint the clinic hosts can reach without GitHub credentials.

Before publishing to clinics, install signed version A and update it to version B on every supported platform, using synthetic records. Include an interrupted download and a failed backup. After a clean update, check staff sign-in, existing data, the backup, and the staff address. Publish and verify the archives before you switch the manifest to them.
