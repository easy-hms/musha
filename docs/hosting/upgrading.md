# Upgrading

- [Introduction](#introduction)
- [Before you upgrade](#before-you-upgrade)
- [Upgrade the macOS console](#upgrade-the-macos-console)
- [Upgrade a Windows or Linux installation](#upgrade-a-windows-or-linux-installation)
    - [Linux](#linux)
    - [Windows](#windows)
- [After you upgrade](#after-you-upgrade)
- [Go back to the earlier version](#go-back-to-the-earlier-version)

## Introduction

Each release lists its changes in the [release notes](https://github.com/2wce/easy-hms-local/releases). An upgrade replaces the program files and migrates the database. Your records, `.env`, and certificates stay where they are.

> [!WARNING]
> The Windows and Linux installers do not upgrade yet. They refuse to install over an existing installation. Until they do ([HARD-12](../project/production-hardening.md)), upgrade by hand as described below, and rehearse it on a copy of the installation first.

## Before you upgrade

1. Read the release notes for every version between yours and the new one.
2. [Check the download](../getting-started/installation.md#check-the-download).
3. Choose a time when no staff are using the clinic.
4. You can skip versions. The migrations from every version in between run in order.

> [!WARNING]
> Never install an older version over an upgraded clinic. A database migrated by a newer version cannot be used by an older one.

## Upgrade the macOS console

1. In **Easy HMS Local Console**, choose **Back up now**.
2. Choose **Quit launcher**.
3. Open the new `.pkg` and follow the installer.
4. Open **Easy HMS Local Console**. On its first launch, the new version backs up the database again, then migrates it.

In a build with a signed update channel, **Install update** does all of this for you. See [Updates](desktop-console.md#updates).

## Upgrade a Windows or Linux installation

Every file in a release must come from the same version. Replace these together, and nothing else:

| Replace | Keep |
| --- | --- |
| `clinic` (or `clinic.exe`) | `.env` |
| `public/` | `storage/` |
| `caddy/`, if you use bundled HTTPS | `Caddyfile` |
| `start.sh` (or `start.ps1`) and `LAN-DEPLOYMENT.md` | |

### Linux

1. Stop the clinic.
2. From the installation directory, [make a backup](lan-deployment.md#make-a-backup), and copy `.env` and `storage/caddy` somewhere safe:

    ```sh
    ./clinic maintenance:backup --output=/absolute/path/before-upgrade.sqlite
    ```

3. Extract the new release into a new, empty folder. Do not run its `install.sh`.
4. Replace the files listed above with the ones from the new release.
5. Migrate the database:

    ```sh
    ./clinic migrate --force
    ```

6. If you use port 443, give Caddy permission to bind it again. Replacing `caddy/caddy` removes it:

    ```sh
    sudo setcap cap_net_bind_service=+ep caddy/caddy
    ```

7. Start the clinic with `./start.sh`.

### Windows

1. Stop the clinic.
2. From the installation directory, make a backup, and copy `.env` and `storage\caddy` somewhere safe:

    ```powershell
    .\clinic.exe maintenance:backup --output=C:\path\before-upgrade.sqlite
    ```

3. Unblock the new ZIP, as in [Install on Windows](../getting-started/installation.md#install-on-windows), and extract it into a new, empty folder. Do not run its `install.ps1`.
4. Replace the files listed above with the ones from the new release.
5. Migrate the database with `.\clinic.exe migrate --force`.
6. Start the clinic with `.\start.ps1`.

## After you upgrade

1. Open the clinic's `/up` address, and check that it responds.
2. Sign in, open a known patient and visit, and sign out.
3. Ask staff to reload the clinic in their browsers.
4. Record the new version beside your backups.

## Go back to the earlier version

If the upgrade fails, do not start the earlier version against the migrated database. Instead:

1. Stop the clinic.
2. Put back the earlier version's files.
3. Restore the backup you took before upgrading, as in [Rehearse a restore](lan-deployment.md#rehearse-a-restore).
4. Start the clinic, and [report the problem](https://github.com/2wce/easy-hms-local/issues/new/choose).

Work saved after the upgrade is not in that backup.
