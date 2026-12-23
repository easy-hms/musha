# Set up Lara LAN

Install Lara LAN on the computer that will host the clinic. You do not need Go or Node. On Windows and Linux, the installer asks whether staff devices on the clinic network should connect over HTTPS. If you answer yes, it sets up the bundled Caddy proxy for the name you choose. Otherwise, the installation is reachable only from that computer. Before putting clinical records into the app, follow the [LAN deployment checklist](lan-deployment.md). It covers installing the clinic certificate on staff devices and rehearsing backups.

| Platform | First setup |
| --- | --- |
| Windows (64-bit Intel/AMD) | Extract the ZIP and run `.\install.ps1` in an interactive PowerShell terminal that allows reviewed local scripts. The default install location is `%LOCALAPPDATA%\Lara LAN`. Use the printed `start.ps1` command and open the printed sign-in address. Do not change your organization’s PowerShell policy. |
| Linux (64-bit Intel/AMD) | Extract the archive, run `./install.sh` in a terminal, and follow the printed `start.sh` command. Open the printed sign-in address. The default location is `~/.local/share/lara-lan` or `$XDG_DATA_HOME/lara-lan`. |
| macOS 13 or later | Open the `.pkg`, then open **Lara LAN Console** in Applications. Choose **Open clinic** after the server starts. Enter your clinic name and create the first administrator. Closing the launcher window leaves the clinic running; use **Quit launcher** to stop it. |

The Windows and Linux installers create the first administrator interactively and never overwrite an existing installation. Keep the host running while staff are connected. The Mac desktop installation keeps `.env` and SQLite under `~/Library/Application Support/Lara LAN Desktop`; it does not automatically move data from an earlier terminal installation. See the [desktop launcher guide](desktop-launcher.md) for migration and the [deployment checklist](lan-deployment.md) for upgrades on a separate LAN host.

For a first pilot with one host and a couple of staff devices, follow the [pilot checklist](pilot-checklist.md).

## Check the download

If the release includes `SHA256SUMS.minisig`, check the download before you install it. Install [minisign](https://jedisct1.github.io/minisign/), put the download, `SHA256SUMS`, and `SHA256SUMS.minisig` in one folder, and run:

```sh
minisign -Vm SHA256SUMS -p minisign.pub
sha256sum --ignore-missing -c SHA256SUMS   # macOS: shasum -a 256 --ignore-missing -c SHA256SUMS
```

`minisign.pub` is the [Lara LAN release key](../tooling/release/minisign.pub). Get it from this repository, not from the release itself. On Windows, run `Get-FileHash` on the ZIP and compare the result with its line in `SHA256SUMS`. Signed Windows releases also show **Valid** under `Get-AuthenticodeSignature .\clinic.exe`. Do not install a download that fails any of these checks.

## Recover a staff password

In **Staff accounts**, open the row’s **Actions** menu for an active staff or clinician account and select **Get password reset link**. Generate the link in the side panel, verify the recipient, and share it privately. It expires in 30 minutes and can be used once. Use clinic HTTPS for another device; a link issued on loopback works only on the host. The recipient should open the link in a private window if anyone is already signed in. Using the link invalidates the previous password and sessions, then asks the recipient to sign in again.

Browser recovery does not grant access to administrator, disabled, or pending accounts. To recover an administrator from the host, run the installed `clinic` executable with `staff:reset-password` from the clinic data directory that contains its `.env`. The command prompts for the email and new password. It does not re-enable disabled accounts.

## Reconcile the drawer

Open **Cash reconciliation** as an admin, choose the clinic day and currency, and compare payments and refunds with the physical drawer. Enter the opening float and counted cash. A mismatch needs a note. Each saved count preserves its figures; a late payment or refund marks the day for recount without rewriting history. Corrections and voids are not cash movements, and this screen does not change invoices or cash receipts.

## Add your team

In **Administration → Staff accounts**, add users individually or import a CSV with the exact header `name,email,role`. Roles are `staff` or `clinician`; administrators and passwords cannot be imported. Imports are all-or-nothing and limited to 100 rows.

Generate setup links and share each link privately. No email server is required: each staff member chooses a password through a single-use link that expires after 48 hours. Generate links from the LAN HTTPS address for staff using other devices. Loopback links work only on the host, where a separate browser profile keeps the administrator signed in.
