# Releases

- [Introduction](#introduction)
- [Continuous integration](#continuous-integration)
- [Publish a release](#publish-a-release)
    - [Repository settings](#repository-settings)
- [Build packages locally](#build-packages-locally)
- [Signing](#signing)
    - [Checksums](#checksums)
    - [Windows](#windows)
    - [macOS](#macos)
    - [Workflow actions](#workflow-actions)
- [Bundled Caddy](#bundled-caddy)
- [Clinic payload](#clinic-payload)
- [Release rehearsals](#release-rehearsals)

## Introduction

Easy HMS Musha ships as a Windows ZIP, a Linux archive, and macOS `.pkg` installers. All are built from one versioned [clinic payload](#clinic-payload). [Changesets](https://github.com/changesets/changesets) manages versions and release notes. A release is published only when every test and packaging check passes on the exact commit being released.

## Continuous integration

The [CI and releases](../../.github/workflows/e2e.yml) workflow runs on every pull request and every push to `main`:

| Job | Runs when |
| --- | --- |
| **Fast clinic checks** | Always |
| **Browser journeys** | Always |
| **Package** | A pull request changes release files, a version is released, or someone starts the workflow by hand |

Packaging builds only the targets a change can affect. Changes to release tooling build Windows and Linux. Changes to the desktop console, the macOS packager, Caddy, or the workflow also build the Apple silicon package. A release, or a run started by hand, builds all four. Each package boots on its native runner with fresh synthetic data. Windows and Linux packages are also checked over HTTPS through the bundled Caddy.

Require **Fast clinic checks**, **Browser journeys**, and **Pull request title** in branch protection. The [Pull request title](../../.github/workflows/pr-title.yml) check enforces the [title rule](../../CONTRIBUTING.md#commit-and-pull-request-titles). See [Repository settings](#repository-settings). A release additionally needs every package to pass.

## Publish a release

1. For any change clinics will notice, run `npm run changeset`. Select `@easy-hms-musha/web`, choose a semver bump, and describe the change for clinic users. Commit the generated file with the change. Docs-only changes do not need one.
2. Once changesets reach `main`, CI opens or updates a `chore(release): release Easy HMS Musha` pull request. It bumps the version, writes the changelog, and updates the lockfile. Tauri reads its version from the web workspace.
3. Review the notes and merge the release pull request after its checks pass.
4. CI packages every target. When all checks pass, it creates the `vX.Y.Z` tag and the GitHub Release at that commit, with the Changesets notes, `SHA256SUMS`, and `SHA256SUMS.minisig` once [checksum signing](#checksums) is on.

Never bump the version or push a release tag by hand. If a release run fails, rerun the workflow for the same commit instead of releasing a new version. Packages are never published to npm.

The README links to `releases/latest/download/` with fixed file names, so its download links follow each new release without an edit.

### Repository settings

In **Settings → Actions → General**, enable **Allow GitHub Actions to create and approve pull requests** so Changesets can open the release pull request. If GitHub holds the checks for approval, choose **Approve workflows to run** on that pull request.

Allow squash merging only, and use the pull request title as the commit title. Every commit on `main` then follows Conventional Commits:

```sh
gh api -X PATCH repos/easy-hms/musha -F allow_squash_merge=true -F allow_merge_commit=false \
  -F allow_rebase_merge=false -f squash_merge_commit_title=PR_TITLE -f squash_merge_commit_message=PR_BODY
```

Branch protection, CodeQL, and secret scanning need a public repository on the free plan. The repository is public, and these settings are applied. To reapply them, for example after a transfer:

```sh
gh api -X PUT repos/easy-hms/musha/branches/main/protection --input - <<'EOF'
{"required_status_checks":{"strict":false,"checks":[{"context":"Fast clinic checks"},{"context":"Browser journeys"},{"context":"Pull request title"}]},
 "enforce_admins":false,"required_pull_request_reviews":null,"restrictions":null,
 "allow_force_pushes":false,"allow_deletions":false}
EOF
gh api -X PATCH repos/easy-hms/musha --input - <<'EOF'
{"security_and_analysis":{"secret_scanning":{"status":"enabled"},"secret_scanning_push_protection":{"status":"enabled"}}}
EOF
gh api -X PUT repos/easy-hms/musha/private-vulnerability-reporting
```

The [CodeQL workflow](../../.github/workflows/codeql.yml) runs on every pull request and push to `main`. It skips itself if the repository is ever made private again.

## Build packages locally

From the repository root, after `npm ci`:

```sh
npm run package:installer -- windows amd64
npm run package:installer -- linux amd64
npm run package:mac -- arm64     # on an Apple silicon Mac; use amd64 on an Intel Mac
```

The macOS package also needs stable Rust and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/). Output goes to `.agents/artifacts/`. Building the Windows ZIP on macOS or Linux needs `zip` and `unzip`, and it does not replace a test run on Windows.

## Signing

Each kind of signing stays off until its repository variable is `true`. A release without signing configured still publishes.

### Checksums

With `CHECKSUM_SIGN_RELEASES=true`, the publish job signs `SHA256SUMS` with [minisign](https://jedisct1.github.io/minisign/) and attaches `SHA256SUMS.minisig`. It first checks the signature against the committed `tooling/release/minisign.pub`, which is the key clinics are told to trust. A mismatch blocks the release.

To set it up once:

1. On a trusted machine, run `minisign -G -W -p tooling/release/minisign.pub -s easy-hms-musha-release.key`. `-W` leaves the key unencrypted, because GitHub's secret store protects it.
2. Commit `tooling/release/minisign.pub`.
3. Store the full contents of `easy-hms-musha-release.key` as the `MINISIGN_SECRET_KEY` secret. Keep an offline backup, then delete the local copy.
4. Set `CHECKSUM_SIGN_RELEASES=true`.

To rotate the key, commit a new `minisign.pub` and announce it to clinics somewhere other than the release itself.

### Windows

With `WINDOWS_SIGN_RELEASES=true`, the packager Authenticode-signs `clinic.exe`, `caddy/caddy.exe`, `install.ps1`, and `start.ps1` before zipping them. CI then checks that each file has a valid, timestamped signature, and a failure blocks the release.

No signing provider is configured yet. New code-signing keys must be held in an HSM, so use a managed service such as Azure Artifact Signing, or a cloud HSM certificate through `jsign`:

1. Add the provider's login step, such as `azure/login` over OIDC, where the package job marks it. Pin it to a commit SHA.
2. Set the `WINDOWS_SIGN_COMMAND` variable to a JSON array of the signing command and its arguments. The packager appends the four file paths. Always timestamp. For example, with Artifact Signing:

    ```json
    ["signtool","sign","/v","/fd","SHA256","/tr","http://timestamp.acs.microsoft.com","/td","SHA256","/dlib","<path>\\Azure.CodeSigning.Dlib.dll","/dmdf","<path>\\metadata.json"]
    ```

3. Set `WINDOWS_SIGN_RELEASES=true`.

Set `EASY_HMS_MUSHA_WINDOWS_SIGN_COMMAND` to run the same hook in a local build.

### macOS

Unsigned macOS packages stay in CI artifacts. Stable releases include them only when both `MACOS_SIGN_RELEASES=true` and `MACOS_TAURI_RELEASES=true`. Turn on the second only after the migration and signed-update rehearsals in [HARD-52](../project/production-hardening.md#f-release-and-distribution) pass. Configure:

| Kind | Name | Value |
| --- | --- | --- |
| Variables | `MACOS_APP_SIGN_IDENTITY`, `MACOS_INSTALLER_SIGN_IDENTITY` | The full Developer ID Application and Developer ID Installer identity names |
| Secrets | `MACOS_CERTIFICATES_P12_BASE64`, `MACOS_CERTIFICATES_PASSWORD` | A base64 PKCS#12 export of both identities and their private keys, and its password |
| Secrets | `MACOS_NOTARY_KEY_BASE64`, `MACOS_NOTARY_KEY_ID`, `MACOS_NOTARY_ISSUER` | A base64 App Store Connect team API key (`.p8`), its key ID, and the issuer ID |

CI signs and notarizes only new release versions on `main`. A signing or notarization failure blocks the release. Once you begin distributing for Mac, keep both flags on so every release includes the Mac packages.

### Workflow actions

Every workflow pins its actions to a full commit SHA, with the release tag in a comment. Dependabot proposes updates weekly. Read each update's release notes before merging it, and pin any new action the same way.

## Bundled Caddy

Every package includes the Caddy release pinned in `tooling/release/caddy.json`. Packaging downloads it from Caddy's GitHub release, and refuses an archive whose SHA-512 does not match the pin. It places `caddy` (or `caddy.exe`), Caddy's `LICENSE`, and a `VERSION` file under `caddy/`. Downloads are cached in `.agents/artifacts/caddy-cache/`. On macOS, `package-mac-tauri.mjs` signs `caddy/caddy` with the hardened runtime, like the clinic executable.

To update Caddy:

1. Change `version`, and each target's `file` and `sha512`, in `caddy.json`. Take the hashes from that release's `caddy_<version>_checksums.txt`, and verify its signature as Caddy's release notes describe.
2. Package each target. Package verification configures HTTPS on a free port, starts Caddy, and checks `/up` and `/login` over HTTPS with the generated root. It confirms cookies are `Secure`, and that a client without the root is refused.

## Clinic payload

The terminal installers and the desktop console share one payload, built by `tooling/release/clinic-payload.mjs`:

- a Go executable for the target platform
- the matching frontend under `public/`
- the starter `install.env`
- Caddy, under `caddy/`
- `payload.json`, recording the clinic version, platform, and architecture

Each build stages its own assets instead of packaging whatever is in the development build. `npm run desktop:prepare` places the payload in the Tauri app.

## Release rehearsals

> [!WARNING]
> Rehearse with synthetic data only. Never run an install or upgrade rehearsal on a clinic host.

- **Backup and restore:** with `go`, `node`, `openssl`, and `sqlite3` on `PATH`, run `node tooling/release/rehearse-lan-deployment.mjs`. It builds the clinic, puts an HTTPS proxy in front of it on loopback with a test certificate authority that only the drill trusts, then backs up, restores into a separate directory, and checks a synthetic visit, lab event, and attachment. It changes no OS trust settings and opens no network port. It covers part of OPS-02, and does not replace the device and separate-host checks in [clinic network deployment](../hosting/lan-deployment.md).
- **macOS package:** install the `.pkg` on a disposable Mac, open **Easy HMS Musha Console**, and check first setup, browser access, and shutdown. Rehearse migration and signed updates separately before enabling Mac downloads.
