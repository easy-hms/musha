# Architecture decisions

- [Introduction](#introduction)
- [ADR 001 — One LAN server owns SQLite](#adr-001--one-lan-server-owns-sqlite)
- [ADR 002 — Visits coordinate; clinical features own their records](#adr-002--visits-coordinate-clinical-features-own-their-records)
- [ADR 003 — Commit workflow state and its audit record together](#adr-003--commit-workflow-state-and-its-audit-record-together)
- [ADR 004 — Staff intake and clinical editing are separate permissions](#adr-004--staff-intake-and-clinical-editing-are-separate-permissions)
- [ADR 005 — Adapt upstream's visual language, not its components](#adr-005--adapt-upstreams-visual-language-not-its-components)
- [ADR 006 — TanStack Table controls the directory; SQLite owns the row set](#adr-006--tanstack-table-controls-the-directory-sqlite-owns-the-row-set)
- [ADR 007 — Patient registration gets a dedicated onboarding page](#adr-007--patient-registration-gets-a-dedicated-onboarding-page)
- [ADR 008 — Insurance and referrals are optional intake records](#adr-008--insurance-and-referrals-are-optional-intake-records)
- [ADR 009 — The patient record is a dashboard, not a visit](#adr-009--the-patient-record-is-a-dashboard-not-a-visit)
- [ADR 010 — Structured examination capture without a rigid wizard](#adr-010--structured-examination-capture-without-a-rigid-wizard)
- [ADR 011 — Record eye health and show prior measurements as reference](#adr-011--record-eye-health-and-show-prior-measurements-as-reference)
- [ADR 012 — The visit queue shares directory controls](#adr-012--the-visit-queue-shares-directory-controls)
- [ADR 013 — Issue prescriptions as separate clinical records](#adr-013--issue-prescriptions-as-separate-clinical-records)
- [ADR 014 — Consultation billing starts with a cash ledger](#adr-014--consultation-billing-starts-with-a-cash-ledger)
- [ADR 015 — Confirm dispensing as one stock and invoice transaction](#adr-015--confirm-dispensing-as-one-stock-and-invoice-transaction)
- [ADR 016 — Enforce explicit single-clinic staff abilities](#adr-016--enforce-explicit-single-clinic-staff-abilities)
- [ADR 017 — Submit a read-only order to the local lab queue](#adr-017--submit-a-read-only-order-to-the-local-lab-queue)
- [ADR 018 — Keep appointments distinct from attendance](#adr-018--keep-appointments-distinct-from-attendance)
- [ADR 019 — Append clinical changes after signing](#adr-019--append-clinical-changes-after-signing)
- [ADR 020 — Apply invoice and stock exceptions without deleting receipts](#adr-020--apply-invoice-and-stock-exceptions-without-deleting-receipts)
- [ADR 021 — Preserve patient provenance and keep attachments private](#adr-021--preserve-patient-provenance-and-keep-attachments-private)
- [ADR 022 — Carry fitting instructions from quote to lab](#adr-022--carry-fitting-instructions-from-quote-to-lab)
- [ADR 023 — Derive visit progress and record actual handover](#adr-023--derive-visit-progress-and-record-actual-handover)
- [ADR 024 — Print issued records without a separate file store](#adr-024--print-issued-records-without-a-separate-file-store)
- [ADR 025 — Surface the actual clinic workflow in navigation](#adr-025--surface-the-actual-clinic-workflow-in-navigation)
- [ADR 026 — Track manual lab fulfillment separately from the order snapshot](#adr-026--track-manual-lab-fulfillment-separately-from-the-order-snapshot)
- [ADR 027 — Unlock recovery only after the frame is back](#adr-027--unlock-recovery-only-after-the-frame-is-back)
- [ADR 028 — Delegate routine administration without granting administrator provisioning](#adr-028--delegate-routine-administration-without-granting-administrator-provisioning)
- [ADR 029 — Replace visit records without migrating ledger entries](#adr-029--replace-visit-records-without-migrating-ledger-entries)
- [ADR 030 — Provision the first admin on the host and import staff without credentials](#adr-030--provision-the-first-admin-on-the-host-and-import-staff-without-credentials)
- [ADR 031 — Separate click-to-install Mac onboarding from LAN service configuration](#adr-031--separate-click-to-install-mac-onboarding-from-lan-service-configuration)
- [ADR 032 — Deliver staff setup links without email infrastructure](#adr-032--deliver-staff-setup-links-without-email-infrastructure)
- [ADR 033 — Record physical stock and reservations together](#adr-033--record-physical-stock-and-reservations-together)
- [ADR 034 — Quote from issued optics and keep the reviewed price](#adr-034--quote-from-issued-optics-and-keep-the-reviewed-price)
- [ADR 035 — Keep the overview a routing surface](#adr-035--keep-the-overview-a-routing-surface)
- [ADR 036 — Pilot Tauri as the host operator console](#adr-036--pilot-tauri-as-the-host-operator-console)
- [ADR 037 — Package both apps through a versioned clinic payload](#adr-037--package-both-apps-through-a-versioned-clinic-payload)
- [ADR 038 — Separate shared web UI from server wiring](#adr-038--separate-shared-web-ui-from-server-wiring)
- [ADR 039 — Reconcile physical cash without editing invoices](#adr-039--reconcile-physical-cash-without-editing-invoices)
- [ADR 040 — Recover active staff accounts without an email service](#adr-040--recover-active-staff-accounts-without-an-email-service)
- [ADR 041 — Key records by UUID and show per-clinic numbers](#adr-041--key-records-by-uuid-and-show-per-clinic-numbers)
- [ADR 042 — Store the clinic identity and timezone in the database](#adr-042--store-the-clinic-identity-and-timezone-in-the-database)
- [ADR 043 — Keep clinic records ready to sync](#adr-043--keep-clinic-records-ready-to-sync)

## Introduction

These are the accepted decisions behind Easy HMS Musha. Each records what was decided, why, and what follows from it. A later decision may supersede part of an earlier one, and says so.

Easy HMS Musha began as a Laravel for Go port of the consultation workflow from the upstream Easy HMS project. That project is expected to become Easy HMS Dunhu, the remote-sync edition, where several clinics share resources and stay linked. Easy HMS Musha is the local-only edition. Its architecture decisions and visit domain informed the design.

**Desktop delivery:** use Tauri for the macOS console and its opt-in signed updater, rather than downloading and replacing our own executable. Clinic data lives outside the app bundle. The console backs up the default SQLite database before running migrations on a new build, but separate full backups remain necessary. Updates are served over HTTPS from a distribution channel, not from the source repository. See the [desktop console](../hosting/desktop-console.md) guide.

## ADR 001 — One LAN server owns SQLite

**Decision:** Run one Laravel Go app on the LAN host. Use a local SQLite file and Laravel migrations as the only schema history. Browsers use Inertia; they don't hold a second writable copy. Integration tests use Laravel's SQLite in-memory databases.

**Why:** The first deployment has one clinic and no requirement to write while disconnected from the host. Keeping D1, desktop IPC, or sync adapters would add complexity without solving a current problem.

**Consequences:** No internet connection is required for the app itself, but staff cannot write when the host is unavailable. The Laravel SQLite driver enables foreign keys, WAL for file databases, and immediate transactions. Keep transactions short. Before real data, set up LAN HTTPS, private persistent storage, and a tested backup and restore process that covers SQLite and future attachments.

## ADR 002 — Visits coordinate; clinical features own their records

**Decision:** Use feature-local routes and Inertia pages. Visits owns stages and transition rules; optometry owns exam state. Allow an explicit `complete-consultation` action, not arbitrary stage updates. Only a clinician may use the initial workspace and transition, and the exam must already be finalized.

**Why:** An exam and a visit have independent lifecycles. Named actions make prerequisites, authorization, and failure cases testable without putting them in the UI or a generic CRUD layer.

**Consequences:** Inertia displays server-projected availability but never authorizes changes. Subsequent workflow actions should call the owning feature for prerequisites, not infer them from the visit stage. ADR 004 extends the first slice to browser-based intake and exam editing.

## ADR 003 — Commit workflow state and its audit record together

**Decision:** Check the submitted visit version, update the stage and version, and insert the transition event in one SQLite transaction. The event records the action, stages, original version, actor, and timestamp. Its unique visit/version key permits one transition per version. Replaying the same accepted action for that version by the same actor succeeds without another write; other stale requests are rejected.

**Why:** A retry must not duplicate an event, and a state change must not commit without its audit record. Request middleware alone cannot enforce those conditions.

**Consequences:** The transition table doubles as a replay check and a focused audit history for this slice, not a general-access audit log. Future external side effects, such as contacting a lab, must not run inside this transaction. Use durable delivery and a separately defined retry contract when that integration is added.

## ADR 004 — Staff intake and clinical editing are separate permissions

**Decision:** Provision clinicians at the host console, then use Laravel's throttled browser sign-in. Signed-in staff may register and check in patients and view the operational queue. Only clinicians may view the exam workspace, save exam revisions, or complete a consultation. A check-in transaction opens a visit and its exam draft together, reusing an active visit on retry. Draft updates use the exam's version; finalized notes cannot be overwritten.

**Why:** Clinic staff should not need clinical permissions to perform intake. Explicit draft and final states reduce unintended finalization, and a patient cannot end up with two active consultations from a duplicated check-in.

**Consequences:** The recent-patient list and visit queue are intentionally bounded; full search and scheduling are not part of this slice. The exam has a drafting clinician/finalizer and a finalization time, but not a full draft revision history. No public registration, real-data demo, or clinical amendment UI is included.

## ADR 005 — Adapt upstream's visual language, not its components

**Decision:** Use the upstream Easy HMS project's teal palette, clinic navigation, cards, progress stages, and patient context rail as references. Keep a responsive, single-column layout on narrow screens. Use native inputs and buttons, associated labels and errors, visible keyboard focus, sign-in autocomplete, and a live status region per [Chrome Modern Web Guidance](https://developer.chrome.com/docs/modern-web-guidance). Use local assets and system fonts so the workflow does not depend on an internet connection.

**Why:** The core workflow should remain familiar to upstream users without bringing over its component library, client data adapters, or sections for unavailable features. High-contrast action colors and an explicit next step make the smaller screen easier to use.

**Sign-in:** Keep the upstream split-screen layout on desktop, but use a local, original SVG instead of Lottie or a WASM renderer. The decorative artwork scales independently of the form and is hidden on mobile. Direct staff to their clinic administrator rather than linking to unsupported self-registration and password-reset screens.

## ADR 006 — TanStack Table controls the directory; SQLite owns the row set

**Decision:** Use TanStack Table v8 with stable patient UUIDs as row keys, controlled sorting/pagination, and manual server modes. Allow-list sort/filter parameters on the server and return the matching row count. Search is an authenticated, CSRF-protected POST so patient names do not enter URL history.

**Why:** Sorting or filtering only the current page is misleading. Keeping all three operations server-side lets the same options work when the directory grows. Native table semantics and a smaller set of mobile columns preserve access to the row action without turning each row into a separate card.

**Combined search:** Present an expandable form with name keywords, exact patient number, exact birth date, visit status, and an inclusive last-visit date range. Nonempty filters are intersected, and applying them resets to the first page. The table lists the applied filters separately from the draft form. Escape returns focus to the search trigger; expansion is instant when reduced motion is requested.

**Reuse:** `ui/data-table.tsx` renders a typed TanStack table with sortable headers, pagination, and loading, empty, and error states. It accepts a configured table instance rather than owning data fetching or deciding between client and server pagination. Features define columns, filters, row actions, and responsive visibility; column metadata carries presentation hints into the shared markup.

## ADR 007 — Patient registration gets a dedicated onboarding page

Keep intake on one page with required identity, optional contact details, and advisory same-name matches. Rank candidates with the same date of birth first; never block registration based solely on demographics. The authenticated match endpoint uses POST and returns identity fields only. Directory navigation can restore filters and pagination through Inertia's encrypted history without putting names in URLs.

**Register patient** opens the new record without a visit. **Register and check in** writes the patient, visit, and exam draft in one database transaction, reusing the visits feature's check-in logic. Clinicians land in the visit workspace and other staff land in the queue.

## ADR 008 — Insurance and referrals are optional intake records

Onboarding has separate Insurance and Referrals sections. A blank section produces no row; a partially filled section is validated and can be skipped explicitly. Registration, supplied coverage, a new visit, and its referral link are committed together when staff choose check-in. The patient profile can add more coverage or referrals later without reopening onboarding.

Coverage is **recorded, not verified**; this does not perform eligibility checks or claims. Referral reasons only enter clinician-facing profile responses. Insurance member IDs, policyholder names, and referral reasons are not flashed to the session after validation. Referral file uploads are deferred until private storage, access controls, and backup/restore can be implemented together.

## ADR 009 — The patient record is a dashboard, not a visit

Show identity, contact, existing intake records, and up to three upcoming bookings, past bookings, and recent visits. Use separate paginated SQLite queries for appointments and visits; both reuse the shared TanStack table. Status and inclusive date ranges combine server-side, and appointment lists also filter by upcoming or previous dates. URLs carry only record IDs, status, dates, and pagination options—not names or clinical text. Only clinicians get links to the clinical visit workspace; the history response carries check-in metadata, never exam contents.

Appointments are reservations, not proof of attendance. A walk-in is still a visit, and booking or cancelling does not write to the consultation queue. Store booking times as minute-precision clinic-local wall times, display them without browser timezone conversion, and use the clinic's stored timezone for date boundaries ([ADR 042](#adr-042--store-the-clinic-identity-and-timezone-in-the-database)). This is a patient-level booking list, not a provider calendar: resource conflicts, attendance reconciliation, rescheduling, and reminders are out of scope.

Identity and contact changes use a version check to prevent stale overwrites. The same SQLite transaction records the actor, revision, time, and fields changed; the audit does not duplicate old phone numbers, email addresses, or other demographic values. The dashboard displays the five most recent edits. A no-op creates no revision or audit row.

Use the shared `Empty` component for genuinely empty cards and table results, not for loading or failures. Give an empty state a title and, when helpful, context or a next action. For example, an active patient with no upcoming bookings can schedule directly from the card; an empty history does not need a second link to an empty list.

## ADR 010 — Structured examination capture without a rigid wizard

Use upstream’s optometry examination domain and workflow plan as the starting point. The visit workspace groups history, vision/refraction, and assessment/plan without forcing clinicians to complete them in order. History and clinical decisions retain narrative fields. Measurements are typed rows keyed by exam, reading kind, and eye. Unaided acuity, previous correction, autorefractor readings, and subjective refraction remain separate; optical power is stored as integer hundredths of a diopter. Empty inputs mean not recorded, zero is a valid measurement, and an explicit “Not measured” decision cannot coexist with measured values for that eye and kind.

The clinician reviews a summary before finalizing. One version-guarded SQLite transaction saves details and readings together and prevents stale or post-finalization edits. Original free-text history and findings remain unchanged and visible as original notes. An entirely empty record cannot be finalized, but this slice does not enforce visit-type-specific checklists or imply that an unrecorded test was normal. A recall date is advice, not an appointment. Reception cannot see exam content, and exam inputs are excluded from flashed session input.

Binocular vision, ocular health, prescription issuance, and clinical amendments are separate follow-on slices. Do not auto-copy an old reading into the current exam or equate refraction results with an issued prescription.

The draft opens with History expanded and the other clinical sections collapsed. Clinicians can open multiple sections for comparison; the workflow does not prescribe an order or a required test. Section summaries and the live progress count report sections with entries, not whether the examination is complete or normal. Explicit “Not measured” and “Not examined” decisions count as entries. Collapsing sections and switching to review do not discard edits. If validation fails, the editor opens the relevant section and focuses the invalid field.

## ADR 011 — Record eye health and show prior measurements as reference

Binocular findings capture test-specific results as text so clinicians can retain method and notation. Ocular health has one row per eye with anterior segment, optic nerve, retina, and optional intraocular pressure in mmHg with method and clinic-local measurement time. Blank does not mean normal; “Not examined” is explicit and incompatible with findings for that eye. No visit type requires a particular test in this slice. Both sections share the draft, review, and atomic finalization workflow.

On the clinician-only visit view, the comparison panel shows recorded subjective refraction and pressure from the most recent earlier visit with a finalized exam for the same patient, plus a link to that visit. Do not show notes in the comparison payload or copy any prior value into the current draft. Prescriptions and amendments remain separate workflows.

## ADR 012 — The visit queue shares directory controls

Visits and Patients use the same expandable filter panel, TanStack table, and private page loader. Each feature owns filter fields, column definitions, and its query. Visits filters intersect patient name, exact visit number, status, and inclusive clinic-local check-in dates. SQLite filters, sorts, and counts before paginating; the visit number breaks sort ties. Narrow screens keep the visit number and check-in time with the patient name.

Visit queue requests are authenticated, CSRF-protected POSTs so patient names stay out of URLs. Return only queue metadata; reception can open patient records, while opening a clinical visit still requires clinician authorization.

Use one shared three-dot row-action control for both tables. The native popover handles keyboard traversal and Escape; each feature supplies only its own authorized actions. The patient name still opens the record directly.

## ADR 013 — Issue prescriptions as separate clinical records

One spectacle prescription is linked to a finalized exam. The unsaved draft reads only subjective refraction, never autorefractor or previous correction. Missing values remain blank. Clinicians can save or adjust a draft, review it, then issue it as an immutable record with issuer and timestamp. Issuance never changes the exam. Version checks protect both the header and per-eye values in one transaction. Prescription replacement, amendments, prism, and customer-facing documents are outside this slice.

Examination, Prescription, and Dispensing & billing share visit identity and navigation. Examination and prescription destinations are clinician-only; the latter becomes available after exam finalization. The exam card contains its completion action and collapsed clinical follow-up, while patient identity and consultation status stay in the visit header. Optical values appear in one semantic OD/OS chart for review, issued records, and history. On replacement, changed cells display the previous value beside the current one; the chart never edits the original issue.

The combined dispensing and billing workspace lives at `/visits/{visit}/dispensing-billing` and has separate Order & stock and Invoice & payments sections. Legacy `/dispensing` and `/invoice` visits redirect there, with the latter opening the invoice section via `?section=invoice`. Quote, payment, refund, and lab mutations retain their original endpoints and authorization rules. The read model is loaded in one transaction so displayed charges and stock state describe the same visit snapshot.

## ADR 014 — Consultation billing starts with a cash ledger

One visit invoice records its currency, consultation line item, total, and paid amount in integer minor units. Staff choose a supported two-decimal currency explicitly. Cash payments are append-only, attributed, and written in the same transaction as the balance change. A payment submission key makes replays safe, and a conditional update prevents overpayment. Reception can bill without access to exam content. Dispensing can add invoice line types later; refunds, adjustments, claims, and lab submission are not implemented here.

## ADR 015 — Confirm dispensing as one stock and invoice transaction

Staff can quote one frame and one configured lens package per visit after an issued prescription and an invoice exist. The order references the immutable prescription and shows only its optical values, not the exam or prescription notes. Catalog prices must match the invoice currency; the draft captures the selected names and prices for review. The host administrator adds catalog items using `go run . dispensing:add-catalog-item` with prices in minor units.

Drafts do not hold stock or change balances. Confirming the saved version atomically reserves one frame, locks the order, and adds a uniquely linked dispensing line to the invoice. The reservation leaves physical stock on hand and reduces availability; the invoice adds to the balance without recording payment. Replays do not duplicate stock holds or charges. Reservation release, stock reconciliation, lab submission, and fulfilment are not part of this slice.

## ADR 016 — Enforce explicit single-clinic staff abilities

Use the [staff access policy](staff-access-policy.md) as the permission matrix. Only active known roles can sign in and pass the shared staff ability. Named clinical and write abilities run through Laravel authorization; UI capabilities use the same clinical abilities. Account lifecycle changes are host-console operations. Advancing the stored session generation revokes all existing sessions without password rotation; invalid sessions are cleared through Laravel and Inertia on the next request.

## ADR 017 — Submit a read-only order to the local lab queue

The submission POST uses a named staff ability. In one SQLite transaction it checks that the dispensing order is confirmed, the matching invoice includes its dispensing charge and is fully paid, and the linked prescription is issued for the visit. It saves one immutable lab snapshot per dispensing order: product names, prices, source IDs, optical values per eye, and submitter and timestamp. A retry returns the existing order without changing inventory or billing. The shared table renders a paginated queue without patient names or clinical notes.

This is a local LAN queue, not electronic transmission to an external lab. Fitting measurements, receipt, quality check, patient notification, and handover are future work.

The Lab queue shares the Patients page layout, table, and expandable filter panel. The authenticated POST query combines lab order and visit numbers, frame and lens labels from the submitted snapshot, and inclusive clinic-local submission dates before sorting and paginating. The queue exposes only submitted order metadata and has no creation control; orders enter it from the visit’s dispensing workflow.

## ADR 018 — Keep appointments distinct from attendance

Supersedes the booking limitations in ADR 009. A scheduled booking may check in on its clinic-local date, open or reuse an active visit, and link to that visit in the same transaction. Neither side can be linked to a second booking or visit, and replaying the same check-in opens the linked visit rather than creating another. Record no-shows only after the scheduled minute. Rescheduling closes the old booking as rescheduled and creates a successor; it does not edit the original time. Transition rows retain an actor and timestamp.

A finalized exam with a recall date exposes only that date and its source ID to scheduling staff. An explicit booking converts the recall once. Subsequent reschedules trace back to that booking; cancellation does not silently re-open a completed conversion. For a new booking after cancellation, schedule a separate appointment. Reminders, capacity and provider calendars remain out of scope.

## ADR 019 — Append clinical changes after signing

Finalized exams are immutable. Signed amendments retain the affected section, correction, reason, clinician and time; they are narrative addenda, not silent rewrites of structured measurements or the prescription prefill source. Outgoing referrals are immutable records tied to finalized exams and store the intended recipient, urgency, reason and a patient/issuer snapshot. Clinicians can download the resulting plain-text letter; it is not sent automatically.

Supersedes the one-prescription limit in ADR 013. The initial prescription continues to use its original draft-and-issue flow. A replacement starts from the current issue and must change a value or instructions. Reissue copies all previous values on the server. Both issue a new immutable record with a reason, and each record may have only one immediate successor. The page shows before/after values and the full issue history. A dispensing draft with a superseded prescription must be re-saved and reviewed; confirmed dispensing and existing lab snapshots keep their original prescription IDs and optics.

## ADR 020 — Apply invoice and stock exceptions without deleting receipts

Supersedes the exception limitations in ADR 014 and ADR 015. Only active admins may record manual debit/credit, cash refund, and void events. The server authorizes these writes and exposes the same ability to the invoice page. Events retain the actor, reason and idempotency key. Corrections adjust the total and refunds reduce net cash without editing original invoice lines or receipts. Void keeps the original invoice, marks it nonpayable, and requires zero net cash and no active confirmed dispensing order. Refund recorded cash before a credit that would put the balance below zero. Refunds record cash actually returned; the app does not move money.

Before lab submission, cancelling confirmed dispensing returns its reservation and records a linked dispensing credit in one transaction. A stale or repeated cancellation cannot release stock twice. Confirmed product charges cannot be credited through general corrections; use order cancellation. The invoice and reservation are locked against these exception operations after lab submission pending a lab cancellation/reversal workflow. A voided invoice or cancelled order is retained; replacement invoices and new dispensing orders on that same visit are not supported by this slice.

## ADR 021 — Preserve patient provenance and keep attachments private

Insurance and incoming referrals are corrected by appending a successor, not overwriting the entry. Referral correction reasons, attachments and their metadata are clinician-only. Attachments are limited to PDF, JPEG or PNG detected by content, up to 8 MiB per file. Store them as SQLite BLOBs so a consistent SQLite backup includes both metadata and bytes. Only a clinician can download a file under the matching patient and referral; it is never a public asset and is served as a non-cacheable attachment. MIME detection is not malware scanning: open documents only on approved endpoints and protect backups as clinical data.

Archiving hides a patient from the active directory and blocks new patient-level writes; it requires no open visit or scheduled booking. Restore is explicit, audited, and available only for non-merged records. Clinicians may merge two active records after reviewing their identity details, matching birth dates, and confirming a reason. The transaction rejects concurrent demographic changes and competing open visits, moves dependent record IDs without rewriting them, and logs every moved ID. Contact and demographic data from the retained patient remain authoritative. The archived source keeps its original identity and demographic history and cannot be restored independently. Use SQLite's backup API (or back up with the server stopped); verify on a separate host by running `PRAGMA integrity_check`, `PRAGMA foreign_key_check`, and downloading a known synthetic file.

## ADR 022 — Carry fitting instructions from quote to lab

Optional monocular measurements and prism power/base direction belong to the dispensing quote, not the issued prescription. Preserve entered decimal precision and distinguish blank from zero. Tint and coating are separate finishing instructions, not additional line items. Confirming a quote locks these values; lab submission copies them into the immutable order snapshot. Existing orders have no recorded fitting details and are not backfilled.

## ADR 023 — Derive visit progress and record actual handover

Derive the shared visit and queue status from consultation state, dispensing, invoice balance, lab submission and handover. A consultation with no eyewear order remains complete at the consultation step. Staff record collection or delivery only after a submitted order and completed consultation with a settled invoice. Recording handover consumes the reserved frame and persists method, actor and timestamp in one transaction; retries do not deduct stock again. This is a terminal handover record, not a receipt, quality-control or notification workflow, and it does not contact outside services.

## ADR 024 — Print issued records without a separate file store

Use clinician-only, non-cacheable print layouts for specific issued records. The prescription renders the saved issue and marks superseded issues for reference only. The referral renders its saved patient and issuer snapshot and retains the text download. Browser printing can save a PDF without placing generated files on the server.

## ADR 025 — Surface the actual clinic workflow in navigation

Group real destinations under Patient care and Operations, with patient registration separate as a quick action. The clinic-wide Appointments page pairs a reusable month calendar with a paginated day list. Calendar counts include scheduled and checked-in bookings; the day list keeps other outcomes visible. Dates use the clinic's local calendar ([ADR 042](#adr-042--store-the-clinic-identity-and-timezone-in-the-database)) and are not converted to a browser timezone. Booking changes still use the patient-scoped workflow. Provider availability, resource conflicts, and team administration are not implied by this navigation.

## ADR 026 — Track manual lab fulfillment separately from the order snapshot

Adding an order to the queue does not send anything. Staff record manual transmission, receipt, QC, notification and dispatch as attributed events. A failed QC requires a reason and loops through remake and receipt without duplicating the original order or stock reservation. An expected revision prevents stale transitions. Only passed QC permits collection or dispatch; dispatched eyewear must be recorded as delivered, not collected. The app does not contact labs, patients or carriers. Existing handed-over orders remain complete; other existing orders start at awaiting manual send rather than inferring an event history.

The printable work order carries the lab order number, product labels, optics and fitting instructions; it omits patient identity and prices. Use the lab order number to match lab correspondence. Treat printed or exported copies as sensitive.

## ADR 027 — Unlock recovery only after the frame is back

Before handover, an admin can record that the lab or courier job has stopped and the reserved frame is physically available. This blocks handover and resubmission and unlocks invoicing, but does not refund cash or release stock. Record cash actually returned, then cancel the dispensing order. Only when the invoice can absorb the credit does that cancellation atomically reverse the charge and release the frame. Preserve the lab snapshot and all events. A frame that cannot be returned requires a different stock-disposition workflow; do not use this path. Same-visit replacements require separate lifecycle support.

## ADR 028 — Delegate routine administration without granting administrator provisioning

Active admins can provision staff and clinicians, disable or enable them, and revoke their sessions. State changes use the same generation counter as host commands. Creating or managing administrators remains host-only to prevent browser accounts from granting administrative authority. The catalog page can list and add products and set initial frame quantities; it cannot overwrite quantities after stock is in use.

## ADR 029 — Replace visit records without migrating ledger entries

A visit can have historical invoices and orders but at most one active invoice and one active dispensing order. Partial unique indexes enforce that boundary. A replacement points to its predecessor, starts with no cash payments or stock reservation, and uses its own ledger and lab snapshot. Replace an order on the current invoice if it remains valid; if an admin voids the invoice, retire any unconfirmed quote before creating a replacement. Confirmed quotes must still be cancelled before a void. Historic invoice and lab snapshots stay addressable by their IDs. Mutations target the displayed record and reject stale replacements even if their version numbers match. Lab transmission remains manual.

## ADR 030 — Provision the first admin on the host and import staff without credentials

Package the Go binary and matching frontend assets for the target host. Fresh installation stages a protected directory, generates a unique app key, migrates SQLite, then uses the host-only admin command before publishing the directory. No network setup endpoint or default account is provided. Start loopback-only until the operator configures LAN HTTPS. Browser admins can import at most 100 UTF-8 CSV rows atomically; duplicates, invalid rows, and administrator roles are rejected. Imported users have no usable password and remain disabled until explicitly activated with a confirmed initial password. The generic enable operation cannot bypass activation.

## ADR 031 — Separate click-to-install Mac onboarding from LAN service configuration

The native installer installs only the signed app payload. The first launch under the operator's Mac account initializes private state in Application Support and starts a loopback-only server; the installer does not run the clinic as root. The launcher gives the setup page a per-process random token in a URL fragment. The browser removes it from its address and submits it only in the request body. Setup also checks the socket peer, host, and empty user database; it saves the clinic name and first admin in one transaction and signs the admin in through Laravel. Once configured, setup is closed. This does not expose a LAN bootstrap endpoint or configure other devices.

## ADR 032 — Deliver staff setup links without email infrastructure

An admin can generate setup links together for the just-imported batch or individually for a pending account. The clinic stores only each token digest and its 48-hour expiry; regenerating replaces the old token. Links are shown in an admin-only no-store response and are shared manually. The fragment is removed before Inertia initializes and the token is consumed atomically when the staff member chooses a password. HTTP works only on the clinic host's loopback address; other devices require clinic HTTPS. Manual activation is still available and invalidates any pending link.

## ADR 033 — Record physical stock and reservations together

Keep the frame row as the guarded balance used by dispensing. Append each opening balance, physical count, adjustment, reservation, release and handover in the same SQLite transaction as its balance change and workflow. Upgrade existing frames with a single opening balance instead of inventing historical movements. A physical count includes reserved frames and is guarded by the stock version shown to the admin; it cannot reduce stock below reservations. Low-stock alerts use unreserved units and default to flagging unavailable frames only.

## ADR 034 — Quote from issued optics and keep the reviewed price

An existing lens package can use its fixed price or an ordered set of optical bands. Match the largest absolute sphere and cylinder across the issued eyes, using inclusive limits and the first band ordered by sphere then cylinder. When bands exist but none covers the prescription, do not silently fall back to the fixed price. Charge optional tint once per package. Compute and store the lens total and included tint when saving; confirmation bills the saved total, and the lab snapshots the confirmed total. Later pricing edits affect new or explicitly re-saved drafts only.

## ADR 035 — Keep the overview a routing surface

Show the active schedule in clinic-local time, visit stages that need a staff action, unpaid balances, and unresolved lab exceptions. Reuse the existing schedule, queues, invoice and lab workspaces rather than adding duplicate editing controls. Only administrators receive low-stock statistics and the catalog link. The Visits queue remains the initial landing page after sign-in.

## ADR 036 — Pilot Tauri as the host operator console

Keep the clinic UI in the browser and use the native window only for local process supervision, connection checks, backups and explicit signed updates. Preserve the existing macOS state path and exclusive lock. Bind the Go sidecar to loopback, use a private stdin pipe to request graceful shutdown, and do not bring the server online if a pre-migration backup fails. Gate stable macOS downloads on migration and signed update rehearsals. Do not expose patient data or app-admin privileges in the launcher.

## ADR 037 — Package both apps through a versioned clinic payload

Keep distribution and version tooling outside the clinic feature and desktop runtime trees. Build a target-specific Go server and its matching web assets together in an isolated staging directory, and label that payload with its clinic version and target. The stable CLI archives and Tauri resource bundle consume this layout without duplicating the asset list or depending on a development build. Each wrapper still owns its own packaging and signing.

## ADR 038 — Separate shared web UI from server wiring

Put cross-feature React components and styles in `apps/web/ui`. Keep Inertia feature pages beside their Go handlers and keep the embedded HTML shell with Laravel wiring in `apps/web/platform`. Shared Inertia pages use `ui/` component names so the Go template and Vite resolver target the same built chunks. This is a source boundary, not a second web runtime or a change to clinic URLs.

## ADR 039 — Reconcile physical cash without editing invoices

Use visit payments and explicit refund events as the cash ledger, including transactions on subsequently voided invoices. Bound each report by local midnight and the next local midnight and never total across currencies. A dated drawer count records the float, counts, totals, actor, and discrepancy note. It is append-only and checked against the current ledger and latest count inside the write transaction. Late cash activity calls for a recount rather than revising prior records.

## ADR 040 — Recover active staff accounts without an email service

An administrator may generate a one-time, 30-minute reset link only for an active staff or clinician account. Its digest and expiry are stored; the fragment is removed before Inertia initializes. Reissuing, changing access, and using a link invalidate it. Resetting updates the password and revokes existing sessions in the same write, then returns to normal sign-in. Only the host command can reset an administrator password. Browser recovery never activates or re-enables an account.

## ADR 041 — Key records by UUID and show per-clinic numbers

**Decision:** Give every clinic table a UUIDv7 primary key, generated by the app, and use UUID foreign keys. Records that staff refer to by number also get a separate `number`: an integer that increases by one per clinic and is unique within its table. These are patients, visits, invoices, prescriptions, outgoing referrals, dispensing orders, and lab orders. Pages, printouts, and search show and accept the number, as in "Patient #142". URLs and forms use the UUID. Framework tables such as sessions, cache, and jobs keep their own keys.

**Why:** Easy HMS Dunhu will gather records from several clinics into one hub. Auto-increment keys collide there: patient 3 at one clinic is not patient 3 at another. Changing keys after clinics hold real records would mean rewriting every foreign key, URL, and printed reference. UUIDv7 keys sort by creation time, so indexes stay compact. Numbers stay short enough to read aloud at the front desk.

**Consequences:** No release has shipped, so the existing migrations were rewritten rather than converted. Databases made by pre-release builds must be recreated. A number is unique only within one clinic. The hub must show it with the clinic, for example "Avondale · Patient #142", and must never use it as a key. Numbers are assigned inside the write transaction, so they have no gaps unless a write fails. Staff type numbers, never UUIDs: the merge form takes the retained patient number and redirects to the UUID URL. Lists that show "latest first" sort by the UUIDv7 key, which Go generates in increasing order within one process. Unnumbered records, such as insurance entries and referral documents, are shown by date or name instead. The `clinic_installation` table keeps an integer key, because it holds a single settings row rather than clinic records.

## ADR 042 — Store the clinic identity and timezone in the database

**Decision:** At first setup, record a UUID for the clinic and its IANA timezone, such as `Africa/Harare`, beside the clinic name. All clinic-local times use the stored timezone, not the host's. That covers appointment wall times, cash-drawer days, "today", and queue filters. The setup page suggests the host's timezone. Restores keep the identity, because it lives in the database.

**Why:** The timezone came from the host operating system. Moving the database to a host with another setting would silently shift appointments and cash days. A hub also needs to know which clinic a record came from, and what its local times mean.

**Consequences:** SQL no longer converts with `'localtime'`. Code converts with the stored timezone instead. A restored backup on a new host keeps the clinic's identity. A copy made for testing must not join the same hub as the original. Installers ask for the timezone with the first administrator, and `clinic:timezone` corrects it on the host. An unset timezone falls back to the host's.

## ADR 043 — Keep clinic records ready to sync

**Decision:** New code follows these rules, so a later hub can replay a clinic's history:

- Never hard-delete patients, clinical records, money, stock, or catalog items. Archive, void, cancel, retire, or supersede them, and record who did it and when.
- Record changes that matter to the business as append-only events, with the actor, a UTC time, and a submission key when a retried request could repeat them.
- Store instants in UTC. Store calendar dates as dates. Store local wall times only beside the clinic timezone.
- Treat an exam, a prescription, or an order as one unit with its child rows. A child row's ID may change when its parent is saved again.
- Never change a stored attachment. Replace it with a new one.

**Why:** These rules cost little in a single clinic, and they decide whether sync can be added later without a data conversion.

**Consequences:** Lens price bands are retired instead of deleted. Code review checks new tables against these rules. Sync itself is out of scope for Easy HMS Musha.
