# Clinic administration

- [Introduction](#introduction)
- [Add your team](#add-your-team)
    - [Import staff from a CSV file](#import-staff-from-a-csv-file)
    - [Share setup links](#share-setup-links)
- [Recover a password](#recover-a-password)
    - [Staff and clinicians](#staff-and-clinicians)
    - [Administrators](#administrators)
- [Reconcile the cash drawer](#reconcile-the-cash-drawer)
- [Change the clinic timezone](#change-the-clinic-timezone)

## Introduction

Clinic administrators manage staff accounts and the end-of-day cash count from the browser. Some tasks, such as creating or recovering another administrator, run only on the host. That way a browser account can never grant administrator access. The [staff access policy](../architecture/staff-access-policy.md) lists what each role can do.

## Add your team

In **Administration → Staff accounts**, add people one at a time or import a list. Browser accounts can be `staff` or `clinician`. Administrators can only be created on the host.

### Import staff from a CSV file

The file must be UTF-8 and start with this exact header:

```csv
name,email,role
Ada Moyo,ada@example.org,staff
Tendai Dube,tendai@example.org,clinician
```

An import holds at most 100 rows. It is all or nothing: one invalid or duplicate row cancels the whole import. Imports cannot include passwords or administrators. Imported accounts stay disabled until each person sets a password.

### Share setup links

No email server is needed. Generate setup links for the imported batch, or for one pending account. Then share each link privately. A link works once and expires after 48 hours. Generating a new link replaces the old one.

> [!NOTE]
> Generate links from the clinic's HTTPS address when staff will open them on other devices. A link generated on the host's loopback address works only on the host. There, use a separate browser profile so the administrator stays signed in.

## Recover a password

### Staff and clinicians

1. In **Staff accounts**, open the account's **Actions** menu and choose **Get password reset link**.
2. Generate the link in the side panel, check who it is for, and share it privately.
3. The recipient opens the link, ideally in a private window if someone else is signed in, and chooses a new password.

The link expires after 30 minutes and works once. Using it replaces the old password, ends the account's existing sessions, and returns the recipient to sign in.

Browser recovery is only for active staff and clinician accounts. It cannot target administrators, disabled accounts, or pending accounts, and it never re-enables an account.

### Administrators

Recover an administrator on the host. From the clinic data directory that contains `.env`, run the installed executable:

```sh
./clinic staff:reset-password
```

On Windows, run `.\clinic.exe staff:reset-password`. The command asks for the email and the new password. It does not re-enable a disabled account.

## Reconcile the cash drawer

Administrators open **Cash reconciliation**, choose the clinic day and currency, and compare the recorded payments and refunds with the physical drawer.

1. Enter the opening float and the counted cash.
2. If the count and the ledger differ, add a note explaining why.
3. Save the count.

Each saved count keeps its figures. If a payment or refund arrives after a count, the day is marked for a recount instead of changing history. Invoice corrections and voids are not cash movements, so they do not appear here. This screen never changes invoices or receipts.

## Change the clinic timezone

The clinic stores its timezone, such as `Africa/Harare`, when it is set up. Appointment days, the queue, lab lists, and cash counts follow it, whatever the host's own setting. Moving the database to another host keeps it.

Change it only if it was set wrongly. From the clinic data directory that contains `.env`, run:

```sh
./clinic clinic:timezone Africa/Harare
```

On Windows, run `.\clinic.exe clinic:timezone Africa/Harare`. Use a name from the [IANA timezone list](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones). The command rejects names it does not know.

> [!WARNING]
> Saved appointment times do not move. An appointment booked for 09:00 stays at 09:00 in the new timezone. Check the next few days of bookings after a change.
