# LAN deployment and recovery checklist

Rehearse on a non-production host with synthetic patients and an attached synthetic referral PDF. A local browser suite cannot certify device trust or prove a clinic backup can be restored.

## HTTPS on the LAN

The Windows and Linux downloads include [Caddy](https://caddyserver.com) as the HTTPS proxy, and the installer can set it up for you. On macOS, **Lara LAN Console** bundles the same Caddy: enter the staff address under **Staff HTTPS address** and the console sets it up and runs it on port 443 ([details](desktop-launcher.md)). To use a proxy of your own, follow [Use your own proxy](#use-your-own-proxy).

These rules apply either way:

1. Give the clinic host a stable LAN address and a local DNS name. Restrict access to the clinic network and do not forward ports from the internet. Set the host timezone to the clinic's timezone.
2. Deploy the `clinic` executable and `public/` from the same release together. Keep the persistent `storage/` directory and production `.env` outside anything replaced on upgrade. Run under a dedicated OS account.
3. Keep `APP_ENV=production` and `APP_DEBUG=false`. Generate a unique `APP_KEY` at first installation and preserve it across restarts and restores. Run the production migration before starting the new server.
4. Bind the app to loopback. Only the HTTPS proxy listens on the LAN.
5. On every supported device class, open the HTTPS address without bypassing a warning. Check `/up`, sign in, complete one synthetic write, and sign out. Confirm the session cookie is secure and that port 8000 cannot be reached from another device. If the clinic must work offline, test with the internet disconnected.

### Bundled HTTPS (Windows and Linux)

When the installer asks **Let staff devices on the clinic network connect over HTTPS?**, answer yes. Then enter the name staff devices will use for this host. The suggested name is the host's own name with `.local`, such as `front-desk.local`, which devices on the same network find automatically. On Linux this needs `avahi-daemon` running. You can also use a name from the clinic's DNS, such as `clinic.home.arpa`. IP addresses are not accepted.

The installer writes a `Caddyfile` next to `.env` and sets `APP_URL`, `SESSION_SECURE_COOKIE=true`, and `LARA_LAN_TRUST_LOOPBACK_PROXY=true`. From then on, `start.sh` or `start.ps1` runs the clinic and Caddy together and stops both when either one stops.

- **Port.** Staff use port 443, so the address has no port number. Linux normally reserves port 443 for administrators. The installer then offers to run `sudo setcap cap_net_bind_service=+ep` on the installed `caddy/caddy` once. If you decline, Caddy uses port 8443 and the address ends in `:8443`. Replacing the `caddy` binary removes this permission, so run the `setcap` command again after replacing it. On Windows, Caddy fails to start if another program, such as IIS, already uses port 443.
- **Firewall.** Allow inbound TCP on the HTTPS port from the clinic network only. On Windows, the installer prints a `New-NetFirewallRule` command to run from an administrator PowerShell. The rule applies to the Private network profile, so mark the clinic network as Private. Keep port 8000 closed. The app listens only on `127.0.0.1`.
- **Changing the address or port.** Stop the clinic. From the installation directory, run `./clinic lan:configure` (Windows: `.\clinic.exe lan:configure`), optionally with `--address=<name>` and `--port=<port>`. Then start it again. Rerunning it replaces the previous settings. Staff devices keep trusting the same clinic certificate.
- **Certificate storage.** Caddy keeps its certificate authority under `storage/caddy/pki/authorities/local/`. `root.key` there is the certificate authority's private key: never copy it to a device. Back up `storage/caddy` with the same protection as `.env`. If you lose it, every device has to trust a new certificate.

### Trust the clinic certificate

Caddy creates the clinic's root certificate the first time it starts: `storage/caddy/pki/authorities/local/root.crt` in the installation directory. The start script prints the full path. In Lara LAN Console, **Show certificate file** opens it, and the console shows its SHA-256 fingerprint so you can compare it on each device. The root certificate is valid for 10 years, and Caddy renews the server certificates itself.

Install **only `root.crt`** on each staff device, and on the host if staff sign in there. Use the clinic's device-management process where there is one. Before trusting it, compare the certificate's SHA-256 fingerprint on the device with the one on the host, for example `openssl x509 -noout -fingerprint -sha256 -in root.crt`.

- **Windows:** from an administrator PowerShell, `Import-Certificate -FilePath root.crt -CertStoreLocation Cert:\LocalMachine\Root`.
- **macOS:** open `root.crt` in Keychain Access, add it to the System keychain, and set **When using this certificate** to **Always Trust**.
- **iPhone and iPad:** install the certificate as a profile. Then turn it on under **Settings → General → About → Certificate Trust Settings**.
- **Android:** use **Settings → Security → Encryption & credentials → Install a certificate → CA certificate**.
- **Firefox:** on Windows and macOS, turn on `security.enterprise_roots.enabled`, or import the certificate under **Settings → Privacy & Security → Certificates**.

### Use your own proxy

Use this when the clinic already runs a reviewed proxy. Set `APP_URL` to the exact HTTPS origin and set `SESSION_SECURE_COOKIE=true`. Only enable `LARA_LAN_TRUST_LOOPBACK_PROXY=true` when the proxy runs on the same host and connects from `127.0.0.1`. It trusts forwarded headers from loopback only. The proxy must preserve the configured host and set the forwarded headers itself. A proxy on a different host needs a separately reviewed trusted-proxy configuration.

Replace `clinic.home.arpa` with the clinic's DNS name:

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_URL=https://clinic.home.arpa
SERVER_HOST=127.0.0.1
SERVER_PORT=8000
SESSION_SECURE_COOKIE=true
LARA_LAN_TRUST_LOOPBACK_PROXY=true
```

A Caddy site for that setup:

```caddyfile
clinic.home.arpa {
    tls internal
    reverse_proxy 127.0.0.1:8000
}
```

Validate the proxy configuration before starting it. Install only the proxy's public root certificate on approved devices, never its private key.

## SQLite backup and restore

1. Back up using SQLite's backup API (`sqlite3 "$DB" ".backup '$BACKUP'"` on the clinic host), not a copy of the live main database file. The backup destination must be a new protected file, not the live path. Record the app version and back up the production configuration and key separately in protected storage. Private referral documents are stored in the database.
2. Put backups on encrypted storage separate from the clinic host, with access limited to authorized operators. Set retention and backup frequency with the clinic based on how much recent work it can afford to lose.
3. Restore to a new directory on an isolated test host, never over the live database during a drill. Use the matched app version and point `DATABASE_URL` at the restored file. Do not copy active database sidecar files from another deployment. Before startup, `sqlite3 "$RESTORED_DB" 'PRAGMA integrity_check; PRAGMA foreign_key_check;'` should return exactly `ok` with no foreign-key rows.
4. Sign in with a synthetic clinician, find the known patient and visit, and download the synthetic attachment. Compare its checksum with the original and verify unauthorized staff cannot download it. Verify the newest expected visit and lab event are present. Record elapsed time, backup timestamp, and any missing data. Repeat after storage or deployment changes.

Lara LAN developers also run an automated loopback rehearsal of the backup and restore steps from the source repository. It does not replace these checks on clinic hardware.
