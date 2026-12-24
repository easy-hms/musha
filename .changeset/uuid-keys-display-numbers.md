---
"@easy-hms-musha/web": minor
---

Key every clinic record by a UUIDv7 and show per-clinic numbers. Patients, visits, invoices, prescriptions, outgoing referrals, dispensing orders, and lab orders now carry a number such as "Patient #142". Pages, printouts, letters, and search show and accept the number, and URLs use the UUID. The merge form takes the retained patient number. Development databases created before this change need `migrate:fresh`.
