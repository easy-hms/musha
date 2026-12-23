# Build and publish Lara LAN

The [CI and releases workflow](../.github/workflows/e2e.yml) runs **Fast clinic checks** and **Browser journeys** independently on pull requests and `main`. Native packaging runs on release-related changes, on manual workflow runs, and for every versioned release. It boots the Windows and Linux packages on their native runners with fresh synthetic SQLite data and checks the macOS packages’ bundle signatures and architectures. Windows gets a PowerShell installer in a ZIP, not an MSI. CI artifacts are available from the corresponding workflow run. Require the fast and browser jobs for branch protection; the package matrix can be skipped on ordinary changes, but stable publication requires all three gates to pass.

## Publish a stable release

1. For user-facing changes, run `npm run changeset`, select `@lara-lan/web` and a semver bump, and describe the change for clinic users. Commit the generated Markdown file with the feature. Docs-only changes do not need a changeset.
2. After changesets merge into `main`, CI opens or updates **Release Lara LAN**. That PR updates the workspace version, changelog, and lockfile. Tauri reads the bundle version from the web workspace. Review the notes and merge after checks pass; do not manually bump versions or push a release tag.
3. Merging the version PR triggers packaging. When acceptance and packaging pass, CI creates the `vX.Y.Z` tag and GitHub Release at the tested commit, using the Changesets notes and attaching `SHA256SUMS`, plus `SHA256SUMS.minisig` once [checksum signing](#windows-and-checksum-signing) is on. Packages are never published to npm. If a release run fails, rerun the workflow for that same commit rather than bumping the version again.

In GitHub **Settings → Actions → General**, enable **Allow GitHub Actions to create and approve pull requests** so Changesets can open the version PR. If GitHub marks its checks as approval-required, choose **Approve workflows to run** on the PR.

The README uses `releases/latest/download/` and fixed filenames, so its URLs follow the latest release without a README edit. Before the first successful release there are no downloadable assets.

The package matrix builds Tauri macOS `.pkg` candidates for Apple silicon and Intel. The separate [Tauri desktop launcher pilot](desktop-launcher.md) still builds test bundles on desktop platforms; neither workflow publishes a Tauri updater feed.

## macOS release signing

Tauri is the only macOS packager. The `.pkg` files keep the same download filenames and install **Lara LAN Console**. Unsigned packages stay in CI artifacts. Stable releases omit macOS downloads unless both `MACOS_SIGN_RELEASES=true` and `MACOS_TAURI_RELEASES=true` are set. Enable the latter only after the migration and signed update rehearsals in [HARD-52](production-hardening.md#f-release-and-distribution) pass. Configure the following before enabling publication:

| Scope | Name | Value |
| --- | --- | --- |
| Variables | `MACOS_APP_SIGN_IDENTITY`, `MACOS_INSTALLER_SIGN_IDENTITY` | Full Developer ID Application and Developer ID Installer identity names |
| Secrets | `MACOS_CERTIFICATES_P12_BASE64`, `MACOS_CERTIFICATES_PASSWORD` | Base64-encoded PKCS#12 export containing both identities and their private keys, and its password |
| Secrets | `MACOS_NOTARY_KEY_BASE64`, `MACOS_NOTARY_KEY_ID`, `MACOS_NOTARY_ISSUER` | Base64-encoded App Store Connect team API key (`.p8`), key ID, and issuer ID for notarization |

CI signs and notarizes only a new release version on `main` when both flags are enabled. A signing or notarization failure then blocks the release. Keep both flags enabled after beginning Mac distribution so future stable releases continue to include the Mac assets.

## Windows and checksum signing

[HARD-51](production-hardening.md#f-release-and-distribution) signs what clinics download. Each part stays off until its variable is `true`, so a release without signing configured still publishes as before.

**Checksums (minisign).** With `CHECKSUM_SIGN_RELEASES=true`, the publish job signs `SHA256SUMS` and attaches `SHA256SUMS.minisig`. Before the job signs, it checks the signature against the committed `tooling/release/minisign.pub`, which is the key clinics are told to trust, and a mismatch blocks the release. To set it up once:

1. On a trusted machine, run `minisign -G -W -p tooling/release/minisign.pub -s lara-lan-release.key`. `-W` leaves the key unencrypted because GitHub's secret store protects it.
2. Commit `tooling/release/minisign.pub`. Store the full contents of `lara-lan-release.key` as the `MINISIGN_SECRET_KEY` secret, keep an offline backup, and then delete the local copy.
3. Set `CHECKSUM_SIGN_RELEASES=true`.

Rotating the key means committing a new `minisign.pub` and telling clinics the new key through a channel other than the release itself.

**Windows (Authenticode).** With `WINDOWS_SIGN_RELEASES=true`, the packager signs `clinic.exe`, `caddy/caddy.exe`, `install.ps1`, and `start.ps1` before it zips the release. CI then checks that each file has a valid, timestamped signature, and a failure blocks the release. No provider has been chosen yet. New code-signing keys must be held in an HSM, so use a managed service such as Azure Artifact Signing or a cloud HSM certificate signed through `jsign`. To set it up:

1. Add the provider's login step, for example `azure/login` over OIDC, where the package job marks it. Pin it to a commit SHA.
2. Set the `WINDOWS_SIGN_COMMAND` variable to a JSON array naming the signing command and its arguments. The packager appends the four file paths. Always timestamp the signatures. For example, with Artifact Signing: `["signtool","sign","/v","/fd","SHA256","/tr","http://timestamp.acs.microsoft.com","/td","SHA256","/dlib","<path>\\Azure.CodeSigning.Dlib.dll","/dmdf","<path>\\metadata.json"]`.
3. Set `WINDOWS_SIGN_RELEASES=true`.

`LARA_WINDOWS_SIGN_COMMAND` runs the same hook in local builds.

**Actions.** Every workflow pins its actions to a full commit SHA, with the release tag in a comment. Dependabot proposes updates weekly. Review an update's release before merging it, and pin any new action the same way.

For local builds, run `npm ci`, then `npm run package:installer -- windows amd64`, `npm run package:installer -- linux amd64`, or `npm run package:mac -- arm64` on an Apple silicon Mac with stable Rust and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) (`amd64` on an Intel Mac). Output goes to `.agents/artifacts/`. Cross-building the Windows ZIP on a Unix host requires `zip` and `unzip` and does not substitute for running it on Windows.

## Bundled Caddy

The Windows and Linux packages include the Caddy release pinned in `tooling/release/caddy.json`. Packaging downloads it from Caddy's GitHub release and refuses an archive whose SHA-512 differs from the pin. It then places `caddy` (or `caddy.exe`), Caddy's `LICENSE`, and a `VERSION` file under `caddy/` in the package. Downloads are cached in `.agents/artifacts/caddy-cache/`. `npm run desktop:prepare` places the same `caddy/` directory in the Tauri payload, so the macOS `.pkg` and the desktop pilot bundles include it. `package-mac-tauri.mjs` signs `caddy/caddy` with the hardened runtime, as it does the clinic executable.

To update Caddy, change `version` and each target's `file` and `sha512` in `caddy.json`. Take the hashes from that release's `caddy_<version>_checksums.txt` and verify its signature as Caddy's release notes describe. Then package each target. Package verification configures LAN HTTPS on a free port and starts the bundled Caddy. It checks `/up` and `/login` over HTTPS using the generated clinic root and confirms the cookies are `Secure`. It also checks that a client without that root rejects the connection.

## Local rehearsals

Use only synthetic data for rehearsals. Never run an install or upgrade rehearsal on a live clinic host.

- **LAN backup and restore:** from the workspace root, with dependencies installed and `go`, `node`, `openssl`, and `sqlite3` on `PATH`, run `node tooling/release/rehearse-lan-deployment.mjs`. It builds the deployment binary and puts an HTTPS proxy in front of it on loopback, with a test certificate authority (CA) that only the drill client trusts. It does not change OS trust or expose a LAN port. It then backs up the clinic, restores it into a separate app directory, and verifies a synthetic visit, lab event, and referral attachment. This covers part of [OPS-02](product-delivery.md); it does not replace the Caddy, device, and separate-host checks in the [LAN deployment checklist](lan-deployment.md).
- **macOS package:** install the matching `.pkg` on a disposable Mac, launch **Lara LAN Console**, and verify first setup, browser access, and shutdown. Rehearse [migration and signed updates](desktop-launcher.md) separately before enabling stable downloads.

## Clinic payload boundary

Product-wide packaging, version checks, and package verification live in `tooling/release/`. The CLI archives and `npm run desktop:prepare` use `clinic-payload.mjs` to build a target-specific Go executable, matching frontend under `public/`, and the starter `install.env`. The macOS packager uses `desktop:prepare` to embed this payload in the Tauri app. Each payload includes `payload.json` with the clinic version, platform, and architecture. Each build stages its own assets rather than packaging whatever happens to be in the development build directory.
