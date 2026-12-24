# Installation

- [Introduction](#introduction)
- [Requirements](#requirements)
- [Check the download](#check-the-download)
- [Install on Windows](#install-on-windows)
- [Install on Linux](#install-on-linux)
- [Install on macOS](#install-on-macos)
- [Next steps](#next-steps)

## Introduction

Install Easy HMS Musha on the computer that will host the clinic. Every other device reaches it in a browser over the clinic network, so only the host needs the download.

The installers never overwrite an existing installation. Each one creates the first administrator and generates a unique application key. On Windows and Linux, the installer also offers to set up HTTPS for staff devices.

> [!WARNING]
> Before you enter real patient records, follow the [clinic network deployment](../hosting/lan-deployment.md) guide. It covers trusting the clinic certificate on staff devices and rehearsing a backup and restore.

For a first trial with one host and a couple of staff devices, follow the [pilot checklist](pilot-checklist.md) instead. It walks through every step below in order.

## Requirements

The host needs:

- 64-bit Windows, 64-bit Intel or AMD Linux, or macOS 13 or later
- a fixed address on the clinic network, reserved in the router
- the clinic's timezone set as the system timezone, so setup can suggest it
- sleep turned off while the clinic is open

You do not need Go, Node, or any other developer tool.

## Check the download

Each release publishes `SHA256SUMS`. Once release signing is on, it also publishes `SHA256SUMS.minisig`. Check the download before you install it.

To check the signature, install [minisign](https://jedisct1.github.io/minisign/). Put the download, `SHA256SUMS`, and `SHA256SUMS.minisig` in one folder, and run:

```sh
minisign -Vm SHA256SUMS -p minisign.pub
sha256sum --ignore-missing -c SHA256SUMS   # macOS: shasum -a 256 --ignore-missing -c SHA256SUMS
```

`minisign.pub` is the [Easy HMS Musha release key](../../tooling/release/minisign.pub). Take it from this repository, not from the release.

On Windows, run `Get-FileHash` on the ZIP and compare the result with its line in `SHA256SUMS`. Signed Windows releases also show **Valid** for `Get-AuthenticodeSignature .\clinic.exe`.

> [!WARNING]
> Do not install a download that fails any of these checks.

## Install on Windows

1. Right-click the ZIP, choose **Properties**, tick **Unblock**, and then extract it. PowerShell refuses to run scripts from a blocked ZIP. If SmartScreen appears, choose **More info**, then **Run anyway**.
2. In an interactive PowerShell terminal, run `.\install.ps1`. Do not change your organization's PowerShell policy to do this.
3. Enter the clinic name and timezone, then create the first administrator when asked.
4. Choose whether staff devices should connect over HTTPS. See [Bundled HTTPS](../hosting/lan-deployment.md#bundled-https-windows-and-linux).
5. Start the clinic with the `start.ps1` command the installer prints, then open the sign-in address it prints.

The default location is `%LOCALAPPDATA%\Easy HMS Musha`.

## Install on Linux

1. Extract the archive.
2. In a terminal, run `./install.sh`.
3. Enter the clinic name and timezone, then create the first administrator when asked.
4. Choose whether staff devices should connect over HTTPS. See [Bundled HTTPS](../hosting/lan-deployment.md#bundled-https-windows-and-linux).
5. Start the clinic with the `start.sh` command the installer prints, then open the sign-in address it prints.

The default location is `$XDG_DATA_HOME/easy-hms-musha`, which is usually `~/.local/share/easy-hms-musha`.

## Install on macOS

1. Open the `.pkg` and follow the installer.
2. Open **Easy HMS Musha Console** from Applications.
3. Choose **Open clinic** once the server starts.
4. Enter the clinic name, check the clinic timezone, and create the first administrator.

Closing the console window leaves the clinic running. Use **Quit launcher** to stop it. To let staff devices connect, enter an address under **Staff HTTPS address**. See the [desktop console](../hosting/desktop-console.md) guide.

The console keeps `.env` and the SQLite database in `~/Library/Application Support/Easy HMS Musha Console`. It does not import an earlier terminal installation.

## Next steps

- [Deploy on the clinic network](../hosting/lan-deployment.md) so staff devices can connect.
- [Add your team](../clinic/administration.md#add-your-team).
