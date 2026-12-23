# Pilot checklist: one host, two staff devices

Use this checklist to set up a small pilot: one computer runs the clinic, and two staff devices open it in a browser over the clinic network. It needs no purchased certificates. Caddy creates the clinic's own HTTPS certificate, and you trust it once on each staff device. For background on any step, see the [LAN deployment checklist](lan-deployment.md).

Use a Windows or Linux computer as the host. That path is tested end to end. The macOS console's built-in HTTPS has not been run on a Mac yet.

Write these down as you go:

| Item | Value |
| --- | --- |
| Host IP (reserved in the router) | |
| Staff address, such as `https://front-desk.local` | |
| Certificate SHA-256 fingerprint | |

## Before you start

- [ ] Reserve a fixed IP for the host in the router's DHCP settings.
- [ ] Set the host's timezone to the clinic's timezone.
- [ ] Turn off sleep on the host. Staff lose access while it sleeps.
- [ ] Get the release onto the host. Downloads need access to the private GitHub repository. Otherwise copy the file over on USB. Check it against `SHA256SUMS` as described in [Check the download](getting-started.md#check-the-download).
- [ ] Windows: right-click the ZIP, choose **Properties**, tick **Unblock**, and only then extract it. The scripts are not code-signed yet, so PowerShell refuses to run them from a blocked ZIP. If SmartScreen appears, choose **More info → Run anyway**.
- [ ] Linux: make sure `avahi-daemon` is running so `.local` names work (`systemctl status avahi-daemon`).

## Set up the host

- [ ] Run `.\install.ps1` (Windows) or `./install.sh` (Linux). Create the first administrator when asked.
- [ ] Answer **yes** to **Let staff devices on the clinic network connect over HTTPS?** Accept the suggested `<host>.local` name or enter your own. IP addresses are not accepted.
- [ ] Linux: accept the one-time `setcap` prompt so the address uses port 443. If you decline, the address ends in `:8443`.
- [ ] Windows: from an administrator PowerShell, run the `New-NetFirewallRule` command the installer printed. Set the clinic network to **Private** under **Settings → Network & internet**. Linux with a firewall: allow the HTTPS port from the clinic network only, for example `sudo ufw allow from 192.168.1.0/24 to any port 443 proto tcp`.
- [ ] Start the clinic with the printed `start.ps1` or `start.sh` command. Leave it running.
- [ ] Note the `root.crt` path that the start script prints. Record its fingerprint with `openssl x509 -noout -fingerprint -sha256 -in root.crt`, or in PowerShell 7 on Windows with `(Get-PfxCertificate root.crt).GetCertHashString('SHA256')`, which prints the same hex without colons.
- [ ] Copy **only `root.crt`** to a USB stick. Never copy `root.key`, `.env`, or anything else from `storage/`.

## Set up each staff device

- [ ] Install `root.crt` as a trusted root and check that the fingerprint matches the one you recorded:
  - **Windows:** from an administrator PowerShell, `Import-Certificate -FilePath root.crt -CertStoreLocation Cert:\LocalMachine\Root`.
  - **macOS:** open it in Keychain Access, add it to the **System** keychain, and set **When using this certificate** to **Always Trust**.
  - **iPhone and iPad:** install it as a profile, then turn it on under **Settings → General → About → Certificate Trust Settings**.
  - **Android:** **Settings → Security → Encryption & credentials → Install a certificate → CA certificate**.
  - **Firefox:** turn on `security.enterprise_roots.enabled` in `about:config`, or import the certificate under **Settings → Privacy & Security → Certificates**.
- [ ] Open the staff address by name, not by IP. The certificate only covers the name. The page must load with **no** certificate warning. If you see one, fix the trust step instead of clicking through.
- [ ] If the name does not resolve, add a line to the device's hosts file, such as `192.168.1.50 front-desk.local`, or add the name to the router's DNS. Phones and tablets need the router option.
- [ ] Sign in as a staff account, save one test record, and sign out.

## Before staff rely on it

- [ ] From another device, confirm `http://<host IP>:8000` does **not** load. Only HTTPS should be reachable.
- [ ] Make a backup from the installation directory: `./clinic maintenance:backup --output=/absolute/path/clinic-YYYY-MM-DD.sqlite` (Windows: `.\clinic.exe maintenance:backup --output=C:\path\clinic-YYYY-MM-DD.sqlite`). Store it off the host along with `.env` and the `storage/caddy` folder. Keep these protected: `.env` holds the app key, and `storage/caddy` holds the certificate's private key.
- [ ] Agree who makes backups and how often. Backups are not scheduled automatically yet.
- [ ] If you lose `storage/caddy`, both staff devices must trust a new certificate. If you rename the host, the `.local` name changes too. Stop the clinic, run `clinic lan:configure --address=<new name>`, and start it again. The devices keep trusting the same certificate.
