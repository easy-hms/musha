---
"@easy-hms-musha/web": minor
---

Store each clinic's identity and timezone. Setup and the first-administrator command now ask for the clinic timezone, and `clinic:timezone` corrects it on the host. Appointment days, queues, lab lists, cash counts, and displayed times follow the stored timezone instead of the host's. Development databases created before this change need `migrate:fresh`.
