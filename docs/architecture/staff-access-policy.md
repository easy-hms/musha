# Staff access policy

- [Introduction](#introduction)
- [Capabilities by role](#capabilities-by-role)
- [How access is enforced](#how-access-is-enforced)
- [Host operations](#host-operations)

## Introduction

Laravel Go sessions admit active accounts with one of three role codes: `staff` (reception/operations), `clinician`, or `admin` (operations with manual invoice exception authority). Admin is not a clinical role. All belong to a single clinic; there is no provider-assignment or multi-clinic access boundary. Guests, disabled accounts and unrecognized roles have no access to staff resources.

## Capabilities by role

| Capability | Active staff | Active clinician | Active admin |
| --- | --- | --- | --- |
| Patient search, registration, demographics, coverage, appointments and check-in | Yes | Yes | Yes |
| Operational visit queue and patient visit history (metadata only) | Yes | Yes | Yes |
| Read clinical visits, exam findings and referral reasons | No | Yes | No |
| Save/finalize an exam, close a consultation, issue a prescription | No | Yes | No |
| Sign an exam amendment, issue/download an outgoing referral, replace or reissue a prescription | No | Yes | No |
| View/create invoices and record cash payments | Yes | Yes | Yes |
| Manually correct or void an invoice or record a cash refund | No | No | Yes |
| Cancel dispensing before submission or after verified lab cancellation (includes an automatic credit) | Yes | Yes | Yes |
| Correct insurance and archive or restore a patient record | Yes | Yes | Yes |
| Correct an incoming referral, attach or download private documents, merge patient records | No | Yes | No |
| Draft/confirm dispensing and read the issued per-eye values needed for it | Yes | Yes | Yes |
| Submit eligible orders, track fulfillment, and print their optical snapshots | Yes | Yes | Yes |
| Confirm a submitted lab job was stopped and the frame was returned | No | No | Yes |
| Provision staff/clinicians and manage their access over HTTP | No | No | Yes |
| Import staff/clinicians from CSV and activate imported accounts | No | No | Yes |
| Inspect and add catalog entries over HTTP | No | No | Yes |
| Manage administrator accounts over HTTP | No | No | No |

## How access is enforced

Operational route groups require a Laravel session and the staff ability. Named mutation and clinical abilities use `auth.Authorize` before handlers load a record or write data. UI links and clinical response fields use `auth.Can`; hiding a control is not an authorization rule. Clinical referral reasons may be supplied during intake by staff, but the saved reason is not returned to them. Dispensing returns optical values only, not exam content or prescription notes. Relationship queries still scope nested records to the requested patient or visit.

## Host operations

The native Mac first-launch wizard provisions the first admin only on a fresh database, with a temporary launcher token and a loopback-only connection. It becomes unavailable once setup completes. Subsequent administrator provisioning remains a host operation.

Run these on the clinic host, from the directory that holds its `.env`. Installed clinics run `./clinic <command>` (Windows: `.\clinic.exe <command>`). In development, run `go run . <command>` from `apps/web`.

- `staff:add-admin` provisions a dedicated admin account without modifying an existing account.
- `staff:revoke-sessions` prompts for the account email and ends every existing session on its next request, without changing the password.
- `staff:disable` revokes sessions and blocks new sign-ins; conduct or clinical records attributed to that user are retained.
- `staff:enable` restores sign-in for an allowed role, but does not restore previous sessions.

Only trusted host administrators should have shell or database access. Session generation is checked against the user loaded by Laravel on each request, and invalidation uses Laravel’s logout and Inertia’s history clearing. Revocation does not erase data already seen or end a request that has already passed authorization. Deployment still needs HTTPS, restricted host access, and verified backup and restore before using real patient data.
