# Troubleshooting

- [Introduction](#introduction)
- [Installation](#installation)
    - [PowerShell refuses to run the installer](#powershell-refuses-to-run-the-installer)
    - [The installer says the directory already exists](#the-installer-says-the-directory-already-exists)
- [Staff devices](#staff-devices)
    - [The browser shows a certificate warning](#the-browser-shows-a-certificate-warning)
    - [The .local address does not open](#the-local-address-does-not-open)
    - [The clinic opens on the host but not on other devices](#the-clinic-opens-on-the-host-but-not-on-other-devices)
- [Starting the clinic](#starting-the-clinic)
    - [The HTTPS proxy stopped](#the-https-proxy-stopped)
    - [Port 8000 is already in use](#port-8000-is-already-in-use)
    - [The clinic stops when the host sleeps](#the-clinic-stops-when-the-host-sleeps)
- [Asking for help](#asking-for-help)

## Introduction

This page covers the problems clinics meet most often when installing and running Easy HMS Musha. Each section names the symptom, then the fix. If yours is not here, see [Asking for help](#asking-for-help).

## Installation

### PowerShell refuses to run the installer

Windows blocks scripts from a downloaded ZIP. Delete the extracted folder. Right-click the ZIP, choose **Properties**, tick **Unblock**, and extract it again. If SmartScreen appears, choose **More info**, then **Run anyway**.

Do not change your organization's PowerShell execution policy to work around this.

### The installer says the directory already exists

The installers never overwrite an existing installation. To upgrade, follow [Upgrading](upgrading.md). To make a fresh trial installation, choose a different directory.

## Staff devices

### The browser shows a certificate warning

The device does not trust the clinic's certificate yet. Do not bypass the warning. Instead, [trust the clinic certificate](lan-deployment.md#trust-the-clinic-certificate) on the device.

If the device already trusts it:

- Check that the address matches the one you configured. The certificate covers that name only, and never an IP address.
- Compare the device's certificate fingerprint with the one on the host. If `storage/caddy` was lost or replaced, Caddy created a new certificate authority, and every device has to trust the new `root.crt`.
- In Firefox, turn on `security.enterprise_roots.enabled`, or import the certificate into Firefox itself.

### The .local address does not open

Devices find `.local` names over multicast DNS.

- Check that the device is on the same network as the host, not a guest network.
- On a Linux host, check that `avahi-daemon` is running.
- Some Android devices and some routers do not support `.local` names. Use a name from the clinic's DNS instead, such as `clinic.home.arpa`, and change it with [`lan:configure`](lan-deployment.md#change-the-address-or-port).

### The clinic opens on the host but not on other devices

- Check that the host firewall allows inbound TCP on the HTTPS port from the clinic network. See [Firewall](lan-deployment.md#firewall).
- On Windows, the firewall rule applies to the Private profile. Mark the clinic network as Private.
- Check that bundled HTTPS is on. Without it, the clinic listens only on `127.0.0.1:8000`, which other devices cannot reach. That is intended.

## Starting the clinic

### The HTTPS proxy stopped

The start script prints **The HTTPS proxy stopped** when Caddy cannot run.

- **Another program uses the port.** On Windows, IIS and some other servers use port 443. Stop that program, or move the clinic to another port with `lan:configure`.
- **Linux refuses port 443.** Only administrators may use ports below 1024. Give Caddy permission with `sudo setcap cap_net_bind_service=+ep caddy/caddy`. Replacing the `caddy` binary, for example during an upgrade, removes this permission.

In **Easy HMS Musha Console**, the status shows **needs attention** when Caddy stops. Fix the cause, then choose **Restart**.

### Port 8000 is already in use

Another program, or a second copy of the clinic, is using `SERVER_PORT`. Stop the other copy. To use a different port, change `SERVER_PORT` in `.env`. With bundled HTTPS, run `lan:configure` afterwards so Caddy forwards to the new port.

### The clinic stops when the host sleeps

A sleeping host cannot serve staff devices. Turn off sleep on the host while the clinic is open. The clinic does not start automatically after a reboot yet, so start it again after every restart.

## Asking for help

1. Search the [existing issues](https://github.com/2wce/easy-hms-musha/issues).
2. If nothing matches, [open a bug report](https://github.com/2wce/easy-hms-musha/issues/new/choose). In **Easy HMS Musha Console**, **Export diagnostics** gives a summary that is safe to attach.

> [!WARNING]
> Never include real patient data, `.env`, or `root.key` in an issue. Report security problems privately, as the [security policy](../../SECURITY.md) describes.
