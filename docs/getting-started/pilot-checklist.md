# Pilot checklist

- [Introduction](#introduction)
- [Before you start](#before-you-start)
- [Set up the host](#set-up-the-host)
- [Set up each staff device](#set-up-each-staff-device)
- [Before staff rely on it](#before-staff-rely-on-it)

## Introduction

Use this checklist for a small pilot. One computer runs the clinic, and two staff devices open it in a browser over the clinic network. You do not need to buy certificates. Caddy creates the clinic's own HTTPS certificate, and you trust it once on each staff device. For background on any step, see [clinic network deployment](../hosting/lan-deployment.md).

> [!NOTE]
> Use a Windows or Linux computer as the host. That path is tested end to end. The macOS console's built-in HTTPS has not yet been run on a Mac.

Write these down as you go:

| Item | Value |
| --- | --- |
| Host IP (reserved in the router) | |
| Staff address, such as `https://front-desk.local` | |
| Certificate SHA-256 fingerprint | |

## Before you start

- [ ] Reserve a fixed IP for the host in the router's DHCP settings.
- [ ] Set the host's timezone to the clinic's timezone. Setup suggests it as the clinic timezone.
- [ ] Turn off sleep on the host. Staff lose access while it sleeps.
- [ ] Download the release on the host, or copy it over on USB. [Check the download](installation.md#check-the-download).
- [ ] Windows: right-click the ZIP, choose **Properties**, tick **Unblock**, and only then extract it. The scripts are not code-signed yet, so PowerShell refuses to run them from a blocked ZIP. If SmartScreen appears, choose **More info → Run anyway**.
- [ ] Linux: make sure `avahi-daemon` is running so `.local` names work (`systemctl status avahi-daemon`).

## Set up the host

- [ ] Run `.\install.ps1` (Windows) or `./install.sh` (Linux). Create the first administrator when asked.
- [ ] Answer **yes** to **Let staff devices on the clinic network connect over HTTPS?** Accept the suggested `<host>.local` name or enter your own. IP addresses are not accepted.
- [ ] Linux: accept the one-time `setcap` prompt so the address uses port 443. If you decline, the address ends in `:8443`.
- [ ] Windows: from an administrator PowerShell, run the `New-NetFirewallRule` command the installer printed. Set the clinic network to **Private** under **Settings → Network & internet**.
- [ ] Linux with a firewall: allow the HTTPS port from the clinic network only, for example `sudo ufw allow from 192.168.1.0/24 to any port 443 proto tcp`.
- [ ] Start the clinic with the printed `start.ps1` or `start.sh` command. Leave it running.
- [ ] Note the `root.crt` path that the start script prints. Record its fingerprint with `openssl x509 -noout -fingerprint -sha256 -in root.crt`. In PowerShell 7 on Windows, use `(Get-PfxCertificate root.crt).GetCertHashString('SHA256')`, which prints the same hex without colons.
- [ ] Copy **only `root.crt`** to a USB stick.

> [!WARNING]
> Never copy `root.key`, `.env`, or anything else from `storage/` to a staff device.

## Set up each staff device

- [ ] Install `root.crt` as a trusted root, and check that its fingerprint matches the one you recorded. The steps for each device are in [Trust the clinic certificate](../hosting/lan-deployment.md#trust-the-clinic-certificate).
- [ ] Open the staff address by name, not by IP, because the certificate only covers the name. The page must load with **no** certificate warning. If you see one, fix the trust step instead of clicking through.
- [ ] If the name does not resolve, add it to the router's DNS, or add a line such as `192.168.1.50 front-desk.local` to the device's hosts file. Phones and tablets need the router option.
- [ ] Sign in as a staff account, save one test record, and sign out.

## Before staff rely on it

- [ ] From another device, confirm `http://<host IP>:8000` does **not** load. Only HTTPS should be reachable.
- [ ] Make a backup from the installation directory: `./clinic maintenance:backup --output=/absolute/path/clinic-YYYY-MM-DD.sqlite`. On Windows, run `.\clinic.exe maintenance:backup --output=C:\path\clinic-YYYY-MM-DD.sqlite`.
- [ ] Store the backup off the host, along with `.env` and the `storage/caddy` folder. Protect all three: `.env` holds the app key, and `storage/caddy` holds the certificate's private key.
- [ ] Agree who makes backups and how often. Backups are not scheduled automatically yet.
- [ ] Know the recovery rules. If you lose `storage/caddy`, both staff devices must trust a new certificate. If you rename the host, its `.local` name changes too: stop the clinic, run `clinic lan:configure --address=<new name>`, and start it again. The devices keep trusting the same certificate.
