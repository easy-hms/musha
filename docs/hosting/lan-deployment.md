# Clinic network deployment

- [Introduction](#introduction)
- [Deployment rules](#deployment-rules)
- [Bundled HTTPS (Windows and Linux)](#bundled-https-windows-and-linux)
    - [Ports](#ports)
    - [Firewall](#firewall)
    - [Change the address or port](#change-the-address-or-port)
    - [Certificate storage](#certificate-storage)
- [HTTPS in the desktop console](#https-in-the-desktop-console)
- [Trust the clinic certificate](#trust-the-clinic-certificate)
- [Use your own proxy](#use-your-own-proxy)
- [Back up and restore](#back-up-and-restore)
    - [Make a backup](#make-a-backup)
    - [Rehearse a restore](#rehearse-a-restore)

## Introduction

This guide covers what a host operator does before staff rely on Easy HMS Musha: serve it over HTTPS on the clinic network, trust its certificate on each staff device, and prove that a backup restores. Windows and Linux installations include this guide as `LAN-DEPLOYMENT.md`. The latest version is in the [Easy HMS Musha documentation](https://github.com/2wce/easy-hms-musha/blob/main/docs/hosting/lan-deployment.md).

> [!WARNING]
> Rehearse every step on a separate host with synthetic patients first. Never run an install, upgrade, or restore rehearsal on a host that holds real clinic records.

## Deployment rules

These rules apply whichever proxy you use:

1. Give the host a stable address on the clinic network and a local DNS name. Restrict access to the clinic network, and do not forward ports from the internet.
2. Set the host's timezone to the clinic's timezone. Setup suggests it, and the clinic stores its own timezone from then on. Appointment days and cash reports follow the stored one. See [Change the clinic timezone](../clinic/administration.md#change-the-clinic-timezone).
3. Deploy the `clinic` executable and `public/` from the same release together. Keep `storage/` and `.env` outside anything an upgrade replaces. Run the clinic under a dedicated OS account.
4. Keep `APP_ENV=production` and `APP_DEBUG=false`. Keep the `APP_KEY` generated at installation for the life of the clinic, including across restores.
5. Bind the app to loopback. Only the HTTPS proxy listens on the clinic network.
6. On every kind of staff device, open the HTTPS address without bypassing a warning. Check `/up`, sign in, save one synthetic record, and sign out. Confirm that port 8000 cannot be reached from another device. If the clinic must work without internet, test with it disconnected.

## Bundled HTTPS (Windows and Linux)

The Windows and Linux downloads include [Caddy](https://caddyserver.com) as the HTTPS proxy. When the installer asks **Let staff devices on the clinic network connect over HTTPS?**, answer yes. Then enter the name staff devices will use for this host.

The suggested name is the host's own name with `.local`, such as `front-desk.local`. Devices on the same network find `.local` names automatically. On Linux this needs `avahi-daemon` running. You can also use a name from the clinic's DNS, such as `clinic.home.arpa`. IP addresses are not accepted, because the certificate covers a name.

The installer writes a `Caddyfile` next to `.env` and sets `APP_URL`, `SESSION_SECURE_COOKIE=true`, and `EASY_HMS_MUSHA_TRUST_LOOPBACK_PROXY=true`. From then on, `start.sh` or `start.ps1` runs the clinic and Caddy together, and stops both when either one stops.

### Ports

Staff use port 443, so the address has no port number.

Linux reserves port 443 for administrators. The installer offers to run `sudo setcap cap_net_bind_service=+ep` once on the installed `caddy/caddy`. If you decline, Caddy uses port 8443, and the address ends in `:8443`. Replacing the `caddy` binary removes this permission, so run `setcap` again afterwards.

On Windows, Caddy fails to start if another program, such as IIS, already uses port 443.

### Firewall

Allow inbound TCP on the HTTPS port from the clinic network only. Keep port 8000 closed; the app listens only on `127.0.0.1`.

On Windows, the installer prints a `New-NetFirewallRule` command to run from an administrator PowerShell. The rule applies to the Private network profile, so mark the clinic network as Private. On Linux with `ufw`, for example:

```sh
sudo ufw allow from 192.168.1.0/24 to any port 443 proto tcp
```

### Change the address or port

Stop the clinic. From the installation directory, run `lan:configure`, and then start the clinic again:

```sh
./clinic lan:configure --address=front-desk.local --port=443
```

On Windows, run `.\clinic.exe lan:configure`. Both options are optional, and running the command again replaces the previous settings. Staff devices keep trusting the same certificate.

### Certificate storage

Caddy keeps its certificate authority under `storage/caddy/pki/authorities/local/`.

> [!WARNING]
> `root.key` in that folder is the certificate authority's private key. Never copy it to a device. Back up `storage/caddy` with the same protection as `.env`. If you lose it, every staff device has to trust a new certificate.

## HTTPS in the desktop console

On macOS, **Easy HMS Musha Console** bundles the same Caddy. Enter the staff address under **Staff HTTPS address**, and the console configures and runs it on port 443. See the [desktop console](https://github.com/2wce/easy-hms-musha/blob/main/docs/hosting/desktop-console.md) guide.

## Trust the clinic certificate

Caddy creates the clinic's root certificate the first time it starts, at `storage/caddy/pki/authorities/local/root.crt` in the installation directory. The start script prints the full path. In Easy HMS Musha Console, **Show certificate file** opens it, and the console shows its SHA-256 fingerprint. The root certificate is valid for 10 years. Caddy renews the server certificates itself.

Install **only `root.crt`** on each staff device, and on the host if staff sign in there. Use the clinic's device-management tool if it has one. Before trusting the certificate, compare its SHA-256 fingerprint on the device with the one on the host:

```sh
openssl x509 -noout -fingerprint -sha256 -in root.crt
```

In PowerShell 7, `(Get-PfxCertificate root.crt).GetCertHashString('SHA256')` prints the same hex without colons. Then trust it:

- **Windows:** from an administrator PowerShell, run `Import-Certificate -FilePath root.crt -CertStoreLocation Cert:\LocalMachine\Root`.
- **macOS:** open `root.crt` in Keychain Access, add it to the **System** keychain, and set **When using this certificate** to **Always Trust**.
- **iPhone and iPad:** install the certificate as a profile, then turn it on under **Settings → General → About → Certificate Trust Settings**.
- **Android:** open **Settings → Security → Encryption & credentials → Install a certificate → CA certificate**.
- **Firefox:** turn on `security.enterprise_roots.enabled` in `about:config`, or import the certificate under **Settings → Privacy & Security → Certificates**.

## Use your own proxy

Use this when the clinic already runs a reviewed proxy on the host. Replace `clinic.home.arpa` with the clinic's DNS name:

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_URL=https://clinic.home.arpa
SERVER_HOST=127.0.0.1
SERVER_PORT=8000
SESSION_SECURE_COOKIE=true
EASY_HMS_MUSHA_TRUST_LOOPBACK_PROXY=true
```

`APP_URL` must be the exact HTTPS origin. `EASY_HMS_MUSHA_TRUST_LOOPBACK_PROXY=true` trusts forwarded headers from `127.0.0.1` only, so enable it only when the proxy runs on the same host. The proxy must preserve the configured host and set the forwarded headers itself. A proxy on a different host needs its own reviewed trusted-proxy configuration.

A matching Caddy site:

```caddyfile
clinic.home.arpa {
    tls internal
    reverse_proxy 127.0.0.1:8000
}
```

Validate the proxy configuration before you start it. Install only the proxy's public root certificate on approved devices, never its private key.

## Back up and restore

### Make a backup

From the installation directory, write a snapshot to a new file. The path must be absolute:

```sh
./clinic maintenance:backup --output=/absolute/path/clinic-2026-12-24.sqlite
```

On Windows, run `.\clinic.exe maintenance:backup --output=C:\path\clinic-2026-12-24.sqlite`. The command takes a consistent snapshot while the clinic runs and refuses to overwrite an existing file. Referral documents are stored in the database, so they are included.

Then:

1. Record the app version beside the backup.
2. Back up `.env` and `storage/caddy` separately. `.env` holds the app key.
3. Keep backups on encrypted storage away from the host, readable only by authorized operators.
4. Agree how often to back up with the clinic, based on how much recent work it can afford to lose. Backups are not yet scheduled automatically.

> [!WARNING]
> Do not copy the live database file instead. A copy taken while the clinic runs can be inconsistent.

### Rehearse a restore

A backup is only proven once it restores. Repeat this drill after any change to storage or deployment:

1. Restore to a new directory on an isolated test host, never over a live database. Use the same app version as the backup, and point `DATABASE_URL` at the restored file. Do not copy database sidecar files from another deployment.
2. Before starting the clinic, check the restored file. This must print exactly `ok`, with no foreign-key rows:

    ```sh
    sqlite3 "$RESTORED_DB" 'PRAGMA integrity_check; PRAGMA foreign_key_check;'
    ```

3. Sign in as a synthetic clinician. Find a known patient and visit, and download a known attachment. Compare its checksum with the original, and check that a staff account cannot download it.
4. Check that the newest expected visit and lab event are present.
5. Record how long the restore took, the backup's timestamp, and anything missing.
