# Product delivery

- [Introduction](#introduction)
- [Acceptance matrix](#acceptance-matrix)
- [Change a rule](#change-a-rule)

## Introduction

This matrix lists every clinic rule Easy HMS Musha promises, and the test that proves it. It is the source of truth for what the app does. The scope began as a port of the Easy HMS consultation workflow to a single-host SQLite app, but only a passing test here counts as delivered.

## Acceptance matrix

Each row is one rule. The **Evidence** column says how it is proven:

- **Browser:** a Playwright journey exercises the rule in a fresh synthetic clinic. Its title starts with the rule ID.
- **HTTP:** a Go feature test exercises it. The row names the test file. This is not a browser regression test.
- **Planned:** not delivered, and not tested.

The edge cases in each row matter as much as the happy path.

| ID | Evidence | Acceptance behavior and edges |
| --- | --- | --- |
| AUTH-01 | Browser | Staff can register and bill but cannot directly open the exam or prescription. Only admins see invoice corrections. The account menu opens by keyboard, Escape returns focus, and signing out from the mobile drawer revokes access to the protected workspace. |
| AUTH-02 | HTTP | Disabled or unknown roles cannot sign in; host commands provision staff and revoke existing sessions. See `features/users/access_test.go`. |
| AUTH-03 | Browser | A browser admin can combine directory filters and provision, disable and re-enable a staff account through dialogs. Disabling invalidates an already signed-in browser. Regular staff cannot open administration. |
| AUTH-04 | Browser | An admin can import a UTF-8 staff roster without passwords. A duplicate existing email rolls back the entire import. Generate setup links in one batch; a pending staff member chooses and confirms their own password without email. |
| AUTH-05 | Browser | A migrated but empty clinic opens first-launch setup only through a launcher link. The setup token is removed from the browser address; the form reports invalid inputs and an unreachable server. Saving creates the named clinic and signs the first admin into Staff accounts. Setup no longer shows the form after creation. |
| AUTH-06 | Browser | An admin can generate a private reset link for an active staff or clinician account without email. The fragment disappears from the address bar, and resetting the password invalidates the old password and active sessions. |
| AUTH-07 | HTTP | Staff cannot issue recovery links. Browser recovery cannot target admins, disabled accounts, or pending accounts. Reissuing, expiration, disability, and successful use invalidate a recovery link. Administrator password recovery is available from the host console. |
| CARE-01 | Browser | Register a patient without starting a visit, then open the booked patient from the clinic schedule. Walk-in check-in is exercised separately in the role and clinical journeys. |
| CARE-02 | HTTP | Combine patient filters and paginate the full directory; detect potential duplicates without blocking registration. Optional coverage and incoming referrals can be recorded and corrected; reception cannot see referral clinical notes or private files. See patient directory, onboarding, and record maintenance tests. |
| CARE-03 | Browser | Switch registration tabs with the keyboard, preserve optional drafts, and focus the first invalid field after sending an incomplete form. Corrections preserve earlier coverage and referral entries. Clinicians can attach and download a private referral document; reception cannot see the clinical reason or access the file, even with its link. |
| REC-01 | Browser | Archive, restore, and merge duplicates with reasons and retained history. A merged source cannot be restored independently. |
| SCHED-01 | Browser | Book in clinic-local time, find it in the day list, and check in from the booking. The booking links to the same visit; unsupported page sizes fall back to five. |
| SCHED-02 | Browser | Open a month-calendar day by keyboard, retain focus, distinguish empty days, and mark an overdue booking as a no-show; run mobile accessibility checks. |
| SCHED-03 | Browser | Navigate appointment actions with the arrow keys and return focus on Escape. Rescheduling creates a successor and keeps the original appointment visible with its rescheduled status. |
| SCHED-04 | HTTP | Retried check-in cannot open another visit; reject invalid appointment actions and duplicate recall conversion. See `features/visits/booking_check_in_test.go` and patient dashboard tests. |
| SCHED-05 | Browser | A recall date does not create an appointment. Explicit recall booking creates a scheduled appointment and removes that recommendation from the list of recalls to book. |
| SCHED-06 | Browser | Reject a nonexistent local appointment time during the spring daylight-saving transition; accept and list the first valid time after the gap. |
| SCHED-07 | HTTP | Before clinic midnight a booking is not a no-show in its scheduled minute and tomorrow cannot check in. At midnight the previous day can no longer check in and the new day can. See `features/visits/booking_check_in_test.go`. |
| EXAM-01 | Browser | Empty exam cannot enter review. Save and reload a draft, preserve a zero measurement, finalize the exam, then complete the consultation. |
| EXAM-02 | Browser | A signed amendment appears separately on a completed visit. The original examination remains read-only. |
| EXAM-03 | HTTP | Reject conflicting per-eye input, invalid IOP/recall values, and stale revisions. Blank or “not measured/examined” flags alone cannot finalize an exam. See the exam and exam-health tests. |
| RX-01 | Browser | Prefill from finalized subjective refraction; preserve blank and zero distinctly; review adjusted optics and issue a read-only prescription. |
| RX-02 | Browser | Replace an issued prescription, reissue an unchanged copy, and preserve original optics. Printed superseded copies are marked for reference only. |
| DOC-01 | Browser | Issue an outgoing referral, download the text letter, and render the issued referral as a print-ready PDF without application buttons. Test the prescription print view separately. |
| BILL-01 | Browser | Create an invoice and record partial and final cash payments. Reject an overpayment and retain the legacy invoice deep link. |
| BILL-02 | Browser | An admin can append an invoice correction and a cash refund; both entries remain visible in history. |
| BILL-03 | HTTP | Idempotent payments, void eligibility, and rejection of payments against void invoices. A voided invoice can be replaced only once; stale receipts or corrections cannot mutate its replacement. See `features/visits/invoice_events_test.go` and `prescription_billing_test.go`. |
| CASH-01 | Browser | Admins review payments and refunds by clinic-local day and currency, open the linked invoice, and record an opening float and closing drawer count. Differences require a note and recounts preserve previous entries. |
| CASH-02 | HTTP | Dates honor local-day boundaries; currencies never mix and non-cash corrections are excluded. A stale cash count cannot be saved after ledger changes, and staff cannot read or record reconciliations. |
| DISP-01 | Browser | Save fitting details, review and confirm the quote, and carry fitting details into the submitted lab snapshot. |
| DISP-02 | Browser | Cancel before lab submission, credit the dispensing charge, and make the released frame available to another quote, including a replacement on the same visit against the current invoice. |
| DISP-03 | Browser | Only admins can open catalog administration. Frames and lens packages share a table; combine filters, use a keyboard-dismissible create dialog, and confirm the new frame and initial stock are available when quoting. |
| STOCK-01 | Browser | An admin can record signed adjustments and physical counts with reasons, see balances and movement history, and open the low-stock catalog filter from the clinic overview. Staff cannot access stock administration. |
| STOCK-02 | HTTP | Stale counts and changes below reserved stock are refused; a failed ledger write leaves the balance unchanged. Reservation, release and handover events commit with their workflow or roll back. See `features/inventory/handler_test.go` and `features/visits/{dispensing,lab}_test.go`. |
| DISP-04 | Browser | An admin sets optical limits and a tint surcharge for a lens package. An uncovered prescription cannot select it; an inclusive matching band plus one tint charge applies. Changing the rule after saving does not change the reviewed quote or invoice when confirmed. |
| DISP-05 | HTTP | Only admins can view or change catalog, frame inventory, and lens pricing administration. Direct requests from staff and clinicians are forbidden. Non-admins use configured prices and available stock through dispensing and handover, not through manual stock or pricing controls. See `features/dispensing/pricing_test.go`, `features/inventory/handler_test.go`, and `features/visits/{dispensing,lab}_test.go`. |
| HOME-01 | Browser | Staff can open Overview, see active bookings for today and the next six clinic days (including zero-booking days), open any plotted day's schedule, consult the visits and lab queues, and follow unpaid invoice links. Only admins see inventory alerts. |
| HOME-02 | HTTP | Failed lab QC appears as an exception, then clears when a remake is sent. See `features/visits/lab_test.go`. |
| LAB-01 | Browser | Unpaid orders cannot submit; paid orders enter the local queue. Print a work order without patient identity and record manual send, receipt and a passed quality check before collection. Reload the result, show stock deduction, and reflect handover in the queue. |
| LAB-02 | HTTP | Submission retries do not duplicate an order; the snapshot retains the original optics. Reject stale or out-of-order fulfillment actions and require a reason for failed QC. Record remake, re-receipt, manual notification and dispatch. Reject collection after dispatch; delivery and stock deduction roll back together and retry safely. See `features/visits/lab_test.go`. |
| LAB-03 | Browser | Only an admin can confirm that a submitted lab job was cancelled and the frame is back. This unlocks billing but keeps the frame reserved until the charge can be reversed. Reject dispensing cancellation while the invoice cannot absorb the credit; record the cash refund and then cancel to release the frame. |
| LAB-04 | Browser | Replace a voided invoice and cancelled dispensing order on the same visit, pay the replacement, and submit a fresh lab snapshot. The old invoice ledger and lab order remain viewable and read-only, and an old tab cannot advance the new order. |
| UI-01 | Browser | Key screens render in Chromium with no uncaught browser errors; keyboard focus, mobile overflow, and axe are checked on the calendar and print view. This is not a full accessibility audit. |
| UI-02 | Browser | Staff combine filters in the Visits and Lab queues without putting patient names or filter values into the URL. |
| UI-03 | Browser | WebKit can sign in, open the appointment calendar and staff menu, follow a legacy invoice deep link, and render an issued prescription in print media. PDF generation remains covered in Chromium. |
| UI-04 | Browser | Clinic navigation uses compact, shared text sizes. The desktop icon rail preserves accessible link names and the user's collapse preference. The mobile drawer opens by keyboard, returns focus on Escape, and closes after selecting a destination. Staff do not see admin-only links. |
| UI-05 | Browser | Patients, Visits and Lab share heading, table and control metrics. Instrument Sans loads from the clinic host, and expanded patient filters reflow on narrow screens when the root font size increases. |
| OPS-01 | Planned | Recovery for a frame that cannot be returned is not delivered. External lab transmission is out of scope: staff send orders manually. Patient contact and courier dispatch are recorded manually, not sent or tracked by an external service. |
| OPS-02 | Planned | A synthetic loopback rehearsal verified HTTPS, the SQLite online backup, and restore of a private attachment, visit, and lab event. Clinic-device certificate trust and a separate-host restore still require deployment sign-off. See [clinic network deployment](../hosting/lan-deployment.md). Electron/offline sync and insurance claims processing are outside the LAN delivery scope. |
| DESK-01 | Browser | In the desktop console, the host operator sees local and staff status separately, opens update details, and must confirm downtime before stopping the server or installing the selected version. This Playwright test uses a simulated launcher bridge; the native upgrade rehearsal is separate. |
| DESK-02 | Planned | Promote the Tauri pilot to the stable channel only after a signed installer-to-installer update rehearsal passes on every platform. The native synthetic test currently verifies launcher startup, upgrade backups, and preserved sign-in, not archive delivery. See [desktop console](../contributing/desktop-console.md). |
| SCHED-08 | Planned | Provider availability, room/resource conflicts, and appointment reminders are not delivered. |

## Change a rule

Update this matrix in the same pull request as the behavior it describes. The [testing guide](../contributing/testing.md#keep-the-acceptance-matrix-in-sync) explains how, and `npm run test:e2e` fails when a Browser row and its tests disagree. The [architecture decisions](../architecture/decisions.md) record why the rules exist.
