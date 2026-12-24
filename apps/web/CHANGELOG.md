# @easy-hms-musha/web

## 0.2.0

### Minor Changes

- 8f9e0d5: Show seven days of appointment counts on Clinic overview, with a link to each day's schedule.
- 8f9e0d5: Add daily cash reconciliation and private staff password recovery links without an email server.
- 8bf4e3f: Add Windows and Linux installers alongside the macOS packages, with stable download links that track the latest GitHub release.

  - Make the clinic sidebar more compact, with a collapsible desktop rail and a mobile navigation drawer.
  - Serve local development over HTTPS through Caddy, including Vite hot reload.

- 81c1ae0: Store each clinic's identity and timezone. Setup and the first-administrator command now ask for the clinic timezone, and `clinic:timezone` corrects it on the host. Appointment days, queues, lab lists, cash counts, and displayed times follow the stored timezone instead of the host's. Development databases created before this change need `migrate:fresh`.
- ebce184: Lara LAN is now called Easy HMS Musha. Downloads, the macOS console, and installation folders use the new name. In an existing `.env`, rename `LARA_LAN_TRUST_LOOPBACK_PROXY` to `EASY_HMS_MUSHA_TRUST_LOOPBACK_PROXY`. A clinic without a name now shows "Easy HMS Musha" in the navigation.
- 8bf4e3f: Add frame stock counts and movement history, configurable optical pricing with tint surcharges, and a clinic overview that links to today's work.
- 51c8bc3: Key every clinic record by a UUIDv7 and show per-clinic numbers. Patients, visits, invoices, prescriptions, outgoing referrals, dispensing orders, and lab orders now carry a number such as "Patient #142". Pages, printouts, letters, and search show and accept the number, and URLs use the UUID. The merge form takes the retained patient number. Development databases created before this change need `migrate:fresh`.

### Patch Changes

- 8bf4e3f: Use consistent keyboard-friendly row and account menus and registration tabs without losing in-progress form values.
- 8bf4e3f: Standardize typography, spacing, and controls across clinic directories and forms. Bundle Instrument Sans locally so the interface looks consistent without an internet connection.
