# Security policy

Easy HMS Local stores patient records, so we treat security reports as a priority.

## Reporting a vulnerability

Please do not open a public issue, pull request, or discussion about a vulnerability.

Report it privately through [GitHub's private vulnerability reporting](https://github.com/2wce/easy-hms-local/security/advisories/new). Include:

- the affected version, platform, and component, such as the web app, the desktop console, or the installers
- the steps to reproduce it, using synthetic data only
- what an attacker could do with it

Never include real patient data in a report.

We aim to acknowledge reports within three working days. We will keep you updated while we fix the issue, and credit you in the advisory unless you would rather we didn't.

## Supported versions

Only the latest release receives security fixes. Clinics should upgrade to it.

## Scope

Easy HMS Local is designed to run on a trusted clinic network, behind HTTPS, on a host only trusted administrators can reach. Reports are most useful when they break one of those protections, for example:

- a staff role reaching data or actions the [staff access policy](docs/architecture/staff-access-policy.md) denies it
- anything that exposes patient data outside the clinic host
- a way to tamper with a release download or its signature checks

A finding that needs shell or administrator access on the clinic host is usually out of scope, because those users are already trusted.
