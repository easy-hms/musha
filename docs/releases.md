# Build and publish Lara LAN

The [CI and releases workflow](../.github/workflows/e2e.yml) runs **Fast clinic checks** and **Browser journeys** independently on pull requests and `main`. Native packaging runs on release-related changes, on manual workflow runs, and for every versioned release. It boots the Windows and Linux packages on their native runners with fresh synthetic SQLite data and checks the macOS packages’ bundle signatures and architectures. Windows gets a PowerShell installer in a ZIP, not an MSI. CI artifacts are available from the corresponding workflow run. Require the fast and browser jobs for branch protection; the package matrix can be skipped on ordinary changes, but stable publication requires all three gates to pass.

## Publish a stable release

1. For user-facing changes, run `npm run changeset`, select `@lara-lan/web` and a semver bump, and describe the change for clinic users. Commit the generated Markdown file with the feature. Docs-only changes do not need a changeset.
2. After changesets merge into `main`, CI opens or updates **Release Lara LAN**. That PR updates the workspace version and changelog, lockfile, and macOS bundle version and build number. Review the notes and merge after checks pass; do not manually bump versions or push a release tag.
3. Merging the version PR triggers packaging. When acceptance and packaging pass, CI creates the `vX.Y.Z` tag and GitHub Release at the tested commit, using the Changesets notes and attaching `SHA256SUMS`. Packages are never published to npm. If a release run fails, rerun the workflow for that same commit rather than bumping the version again.

In GitHub **Settings → Actions → General**, enable **Allow GitHub Actions to create and approve pull requests** so Changesets can open the version PR. If GitHub marks its checks as approval-required, choose **Approve workflows to run** on the PR.

The README uses `releases/latest/download/` and fixed filenames, so its URLs follow the latest release without a README edit. Before the first successful release there are no downloadable assets. This does not publish a Sparkle feed; see [Mac updates](mac-updates.md) for that separate channel.

The [Tauri desktop launcher](desktop-launcher.md) is a separate pilot. Its native CI artifacts are not promoted to stable releases or published as an update channel.

## macOS release signing

Unsigned macOS packages stay in CI artifacts and are not attached to stable releases. To include macOS downloads, set the repository variable `MACOS_SIGN_RELEASES=true` and configure the following:

| Scope | Name | Value |
| --- | --- | --- |
| Variables | `MACOS_APP_SIGN_IDENTITY`, `MACOS_INSTALLER_SIGN_IDENTITY` | Full Developer ID Application and Developer ID Installer identity names |
| Secrets | `MACOS_CERTIFICATES_P12_BASE64`, `MACOS_CERTIFICATES_PASSWORD` | Base64-encoded PKCS#12 export containing both identities and their private keys, and its password |
| Secrets | `MACOS_NOTARY_KEY_BASE64`, `MACOS_NOTARY_KEY_ID`, `MACOS_NOTARY_ISSUER` | Base64-encoded App Store Connect team API key (`.p8`), key ID, and issuer ID for notarization |

Signing and notarization run only for a new release version on `main`. A signing or notarization failure blocks the release when signing is enabled. Keep the signing flag enabled after beginning Mac distribution so future stable releases continue to include the Mac assets.

For local builds, run `npm ci`, then `npm run package:installer -- windows amd64`, `npm run package:installer -- linux amd64`, or `npm run package:mac -- arm64` on macOS with Apple’s Command Line Tools (`amd64` for Intel). Artifacts are written to `.agents/artifacts/`. Cross-building the Windows ZIP on a Unix host requires `zip` and does not substitute for running it on Windows.

## Local rehearsals

Both rehearsals use only synthetic data in fresh temporary directories, and neither reads a clinic database or `.env`.

- **LAN backup and restore:** from the workspace root, with dependencies installed and `go`, `node`, `openssl`, and `sqlite3` on `PATH`, run `node tooling/release/rehearse-lan-deployment.mjs`. It builds the deployment binary and puts an HTTPS proxy in front of it on loopback, with a test certificate authority (CA) that only the drill client trusts. It does not change OS trust or expose a LAN port. It then backs up the clinic, restores it into a separate app directory, and verifies a synthetic visit, lab event, and referral attachment. This covers part of [OPS-02](product-delivery.md); it does not replace the Caddy, device, and separate-host checks in the [LAN deployment checklist](lan-deployment.md).
- **macOS package:** after `npm run package:mac -- arm64`, run `node tooling/release/verify-mac-installer.mjs [path/to/package.pkg] [chromium|webkit]`. The defaults are `.agents/artifacts/lara-lan-macos-arm64.pkg` and Chromium. It expands the package without installing it and launches the app with an isolated home directory, then drives first setup in the browser.

## Clinic payload boundary

Product-wide packaging, version sync, and package verification live in `tooling/release/`. The stable CLI archives, Swift macOS installer, and `npm run desktop:prepare` all use `clinic-payload.mjs` to build a target-specific Go executable, matching frontend under `public/`, and the starter `install.env`. Each payload includes `payload.json` with the clinic version, platform, and architecture. Each build stages its own assets rather than packaging whatever happens to be in the development build directory. The public commands, download filenames, and persistent clinic data locations are unchanged.
