# What Easy HMS Musha does

- [Introduction](#introduction)
- [Patients and appointments](#patients-and-appointments)
- [Eye exams and prescriptions](#eye-exams-and-prescriptions)
- [Billing and cash](#billing-and-cash)
- [Dispensing, stock, and the lab](#dispensing-stock-and-the-lab)
- [Staff and access](#staff-and-access)
- [Hosting](#hosting)
- [Not yet included](#not-yet-included)

## Introduction

Easy HMS Musha follows a patient through an optometry visit: booking, check-in, the eye exam, the prescription, billing, and the glasses from quote to handover. Every feature below is a tested rule in the [product delivery](../project/product-delivery.md) matrix. The IDs in brackets link each feature to its rule.

![The clinic overview, showing today's appointments, visits needing action, and the week ahead](../images/overview.png)

## Patients and appointments

- **Register patients** with optional contact details, insurance, and incoming referrals. Possible duplicates are flagged, but never block registration. [CARE-01, CARE-02, CARE-03]
- **Attach referral documents.** Only clinicians can see referral reasons or download the files. [CARE-03]
- **Archive, restore, and merge** duplicate records, with a reason and the full history kept. [REC-01]
- **Book appointments** in clinic-local time, from a month calendar and a day list. Check patients in from their booking, mark no-shows, and reschedule without losing the original booking. [SCHED-01, SCHED-02, SCHED-03]
- **Book recalls** from an exam's recall date. [SCHED-05]

![The appointments calendar with the day's bookings](../images/appointments.png)

## Eye exams and prescriptions

- **Record the exam** in sections, in any order: history, vision and refraction, binocular vision, eye health, and the plan. Drafts save as you go, and a blank field never means "normal". [EXAM-01, EXAM-03]
- **Compare with the last visit's** refraction and eye pressure, without copying old values in. [EXAM-01]
- **Finalize, then amend.** A finalized exam is read-only. Corrections are signed amendments shown alongside it. [EXAM-02]
- **Issue prescriptions** prefilled from the subjective refraction. Replace or reissue them later, keeping every earlier issue. [RX-01, RX-02]
- **Print** prescriptions and outgoing referral letters, or save them as PDFs. [DOC-01]

![A visit workspace, with the exam sections and the visit's progress](../images/visit-workspace.png)

## Billing and cash

- **Invoice each visit** and record partial and final cash payments. Overpayments are refused, and retried payments are never counted twice. [BILL-01, BILL-03]
- **Correct, refund, and void** invoices. Only administrators can, and every entry stays in the history. [BILL-02]
- **Reconcile the cash drawer** for each clinic day and currency. [CASH-01, CASH-02]

## Dispensing, stock, and the lab

- **Quote glasses** from the issued prescription: a frame, a lens package, fitting measurements, tint, and coatings. Lens prices can depend on the prescription. [DISP-01, DISP-04]
- **Reserve stock** when the quote is confirmed, and release it on cancellation. [DISP-02]
- **Manage the catalog and stock**, with physical counts, adjustments, and low-stock alerts. [DISP-03, STOCK-01, STOCK-02]
- **Track lab orders** from submission through manual sending, receipt, quality checks, remakes, and collection or delivery. Printed work orders leave out the patient's identity. [LAB-01, LAB-02]
- **Recover from cancelled lab jobs**, and replace a voided invoice on the same visit. [LAB-03, LAB-04]

## Staff and access

- **Three roles:** staff for reception and operations, clinicians for clinical work, and administrators for invoice exceptions and staff accounts. See the [staff access policy](../architecture/staff-access-policy.md). [AUTH-01, AUTH-03]
- **Add staff without email.** Import a CSV of staff, then share one-time setup links. [AUTH-04]
- **Reset passwords** with one-time links, also without email. [AUTH-06, AUTH-07]

## Hosting

- **Runs on one computer** in the clinic, with all records in a local SQLite database. It needs no internet connection.
- **HTTPS for staff devices** is built in, through the bundled Caddy. See [clinic network deployment](../hosting/lan-deployment.md).
- **Installers** for Windows and Linux, and Easy HMS Musha Console for macOS. See [installation](installation.md).

## Not yet included

- scheduled automatic backups, and starting the clinic automatically after a reboot
- in-place upgrades for Windows and Linux installations (see [upgrading](../hosting/upgrading.md))
- provider availability, room booking, and appointment reminders [SCHED-08]
- sending orders to labs electronically, insurance claims, and syncing between clinics
