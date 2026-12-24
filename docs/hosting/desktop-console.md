# Desktop console

- [Introduction](#introduction)
- [Run the clinic](#run-the-clinic)
- [Staff HTTPS](#staff-https)
- [Backups](#backups)
- [Diagnostics](#diagnostics)
- [Updates](#updates)
- [Data locations](#data-locations)
    - [Move from Lara LAN](#move-from-lara-lan)

## Introduction

Easy HMS Local Console is a small native window for the host operator. It starts the clinic server, opens the clinic in the system browser, and handles staff HTTPS, backups, and updates. It never shows patient records, and it grants no access inside the clinic app. Staff still sign in through the browser.

The console is the macOS installer. On Windows and Linux it is a pilot: those clinics use the [terminal installers](../getting-started/installation.md) for now. The console does not yet download updates on its own.

## Run the clinic

Use **Start**, **Open clinic**, **Stop**, and **Restart** to control the server. Stop and Restart let requests already in progress finish first.

Closing the window hides the console to the tray, or minimizes it where there is no tray, and the clinic keeps running. Use **Quit launcher** to stop the clinic and exit. If the console exits unexpectedly, the clinic server shuts down too.

The server always listens on loopback at `SERVER_PORT`, which defaults to `8000`. If that port is already in use, the console reports an error instead of starting a second server.

## Staff HTTPS

The console bundles [Caddy](https://caddyserver.com) to serve the clinic to staff devices over HTTPS.

1. Under **Staff HTTPS address**, enter the name staff devices will use. The console suggests `<host>.local`. IP addresses are refused.
2. Choose **Turn on staff HTTPS**. The console configures the address, restarts the clinic if it is running, and runs Caddy beside it.
3. Once Caddy has created the clinic certificate, the console shows its SHA-256 fingerprint. **Show certificate file** opens `root.crt` so you can [trust it on staff devices](lan-deployment.md#trust-the-clinic-certificate).
4. Use **Copy staff link** to share the address, and **Test staff link** to check it.

Caddy listens on port 443. The Linux pilot uses 8443, because it does not request permission for port 443. If Caddy cannot start, the clinic does not start either. If Caddy stops later, the status changes to **needs attention**, and **Restart** brings it back.

> [!NOTE]
> **Test staff link** only proves the address works from the host. Open it on a staff device before you share it.

## Backups

**Back up now** writes a consistent SQLite snapshot under `storage/backups`, and the main window shows the newest one. Keep separate, protected copies of the data and `.env` away from the host. The console cannot restore a backup. Follow [Rehearse a restore](lan-deployment.md#rehearse-a-restore) instead.

## Diagnostics

**Export diagnostics** records the app version, platform, console status, and whether HTTPS, backups, and updates are configured. It never includes logs, URLs, environment values, database contents, or patient records, so it is safe to attach to a support request.

## Updates

In a build with a signed update channel, check the version and release notes, then choose **Install update**.

1. The console downloads the update and verifies its signature while the clinic keeps running.
2. It stops the clinic and takes a backup. If the backup fails, it does not install.
3. It installs the update. If the installer reports an error, the clinic stays stopped. Check the installed version before you reopen it.
4. On first launch, the new version backs up the database again before migrating it.

> [!WARNING]
> Never install an older version over an upgraded clinic. The console refuses to start a database that a newer version has migrated.

## Data locations

| Platform | Data directory |
| --- | --- |
| macOS | `~/Library/Application Support/Easy HMS Local Console` |
| Windows pilot | `%APPDATA%\Easy HMS Local Console` |
| Linux pilot | `$XDG_DATA_HOME/Easy HMS Local Console` |

The directory holds `.env`, the SQLite database, and `storage/`. The console does not import a terminal installation.

The Windows and Linux pilots require `DATABASE_URL=sqlite:storage/database.sqlite`. They refuse other databases rather than migrate one without a known backup target. Do not point a pilot at real records for its first trial.

### Move from Lara LAN

Easy HMS Local was called Lara LAN before its first release. If you ran a pre-release **Lara LAN** or **Lara LAN Console** build on a Mac:

1. Quit it, and back up `~/Library/Application Support/Lara LAN Desktop`.
2. Rename that folder to `Easy HMS Local Console`.
3. In its `.env`, rename `LARA_LAN_TRUST_LOOPBACK_PROXY` to `EASY_HMS_LOCAL_TRUST_LOOPBACK_PROXY`, if it is there.
4. Install **Easy HMS Local Console**, and open it from the same macOS account. It reuses the database, `.env`, and accounts.
5. Check that staff can sign in, then remove the old app from Applications.

Never run the old and new apps at the same time.
