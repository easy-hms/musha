# LAN deployment and recovery checklist

Rehearse on a non-production host with synthetic patients and an attached synthetic referral PDF. A local browser suite cannot certify device trust or prove a clinic backup can be restored.

## HTTPS on the LAN

1. Give the clinic host a stable LAN address and local DNS name. Restrict access to the clinic network; do not forward ports from the internet. Set the host timezone to the clinic's timezone.
2. Deploy matching `go build` and `npm run build` output together, including `public/`. Keep the persistent `storage/` directory and production `.env` outside anything replaced on upgrade. Run under a dedicated OS account.
3. Set `APP_ENV=production`, `APP_DEBUG=false`, `APP_URL` to the exact HTTPS origin, and `SESSION_SECURE_COOKIE=true`. Generate a unique `APP_KEY` at first installation; preserve it across restarts and restores. Run the production migration before starting the new server.
4. Bind the app to loopback and put an HTTPS reverse proxy on the LAN. Configure Laravel's trusted proxies for the proxy's exact address, not a client subnet or wildcard. The proxy must preserve the configured host and set forwarded headers itself. Use a certificate for the DNS name; for an internal CA, install only its public trust certificate through the clinic's device-management process.
5. On every supported device class, open the HTTPS URL without bypassing any warning, check `/up`, sign in, complete one synthetic write, and sign out. Confirm the session cookie is secure and the app port cannot be reached over the LAN. Test with the internet disconnected if offline LAN operation is a requirement.

### Example: Caddy and Laravel on the same host

Replace `clinic.home.arpa` with the clinic's DNS name. In the app environment:

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_URL=https://clinic.home.arpa
SERVER_HOST=127.0.0.1
SERVER_PORT=8000
SESSION_SECURE_COOKIE=true
LARA_LAN_TRUST_LOOPBACK_PROXY=true
```

Only enable `LARA_LAN_TRUST_LOOPBACK_PROXY` for this topology. It trusts forwarded headers from `127.0.0.1` only; keep the upstream inaccessible from the LAN. Give Caddy the following site configuration and restrict inbound HTTPS to approved networks with the host firewall:

```caddyfile
clinic.home.arpa {
    tls internal
    reverse_proxy 127.0.0.1:8000
}
```

Set the app key and absolute SQLite path in protected host configuration. Validate the proxy configuration before starting it. Install the Caddy **public root certificate** only on approved devices, never the CA private key. A different proxy host requires a separately reviewed trust configuration.

## SQLite backup and restore

1. Back up using SQLite's backup API (`sqlite3 "$DB" ".backup '$BACKUP'"` on the clinic host), not a copy of the live main database file. The backup destination must be a new protected file, not the live path. Record the app version and back up the production configuration and key separately in protected storage. Private referral documents are stored in the database.
2. Put backups on encrypted storage separate from the clinic host, with access limited to authorized operators. Set retention and backup frequency with the clinic based on how much recent work it can afford to lose.
3. Restore to a new directory on an isolated test host, never over the live database during a drill. Use the matched app version and point `DATABASE_URL` at the restored file. Do not copy active database sidecar files from another deployment. Before startup, `sqlite3 "$RESTORED_DB" 'PRAGMA integrity_check; PRAGMA foreign_key_check;'` should return exactly `ok` with no foreign-key rows.
4. Sign in with a synthetic clinician, find the known patient and visit, and download the synthetic attachment. Compare its checksum with the original and verify unauthorized staff cannot download it. Verify the newest expected visit and lab event are present. Record elapsed time, backup timestamp, and any missing data. Repeat after storage or deployment changes.

## Local rehearsal

From the workspace root, with dependencies installed and `go`, `node`, `openssl`, and `sqlite3` on `PATH`, run `node .agents/artifacts/rehearse-lan-deployment.mjs`. It builds the deployment binary and uses fresh synthetic directories on loopback. The test CA is trusted only by the drill client; it does not change OS trust, expose a LAN port, or read the clinic database. The drill uses a synthetic PNG referral attachment and restores into a separate app directory. This does not replace the Caddy, device, and separate-host checks above.
