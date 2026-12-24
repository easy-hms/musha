# Dunhu readiness

- [Introduction](#introduction)
- [How to use this plan](#how-to-use-this-plan)
- [The editions](#the-editions)
- [A. Decisions to make in Musha now](#a-decisions-to-make-in-musha-now)
- [B. Decisions to make before building the hub](#b-decisions-to-make-before-building-the-hub)
- [C. Dunhu, later](#c-dunhu-later)

## Introduction

Easy HMS Dunhu will link several clinics through a hub. Each clinic will run Easy HMS Musha and sync with the hub when it can. This plan lists what Musha must get right **before its first release**, so that sync can be added later without converting clinic data. It also lists the decisions to make before the hub is built.

> [!NOTE]
> Easy HMS Musha stays local-only. Nothing in this plan sends data off the clinic host.

## How to use this plan

Items use the same statuses as [production hardening](production-hardening.md): **Open**, **In progress**, **Needs decision**, and **Done**. Each item has a **Done when** check that someone else can verify. Link the pull request next to an item when you start it.

## The editions

| Edition | Meaning | Scope |
| --- | --- | --- |
| **Easy HMS Musha** | The homestead | One clinic, on its own host, with no internet connection required. This repository, [`easy-hms/musha`](https://github.com/easy-hms/musha), which is to be public under AGPL-3.0. |
| **Easy HMS Dunhu** | The district | Several clinics linked through a hub, sharing resources. Each clinic keeps working while offline. The hub will live in the private `easy-hms/dunhu` repository. |

A Dunhu clinic is a Musha clinic that has joined a hub. Both editions share one clinic app and one UI. The hub is a separate service, built on the same Laravel for Go base, with Postgres and one tenant per organization. It is to be hosted in Zimbabwe.

## A. Decisions to make in Musha now

These are cheap before real clinic data exists, and expensive afterwards.

| ID | Status | Work | Done when |
| --- | --- | --- | --- |
| DUN-01 | Done | Key every clinic table by UUIDv7, and add per-clinic display numbers. See [ADR 041](../architecture/decisions.md#adr-041--key-records-by-uuid-and-show-per-clinic-numbers). | No clinic migration uses `table.ID()`. Pages, printouts, and search use display numbers, and URLs use UUIDs. `npm run verify` and `npm run test:e2e` pass. |
| DUN-02 | Done | Store the clinic UUID and IANA timezone at setup, and use the stored timezone for every local time. See [ADR 042](../architecture/decisions.md#adr-042--store-the-clinic-identity-and-timezone-in-the-database). | No SQL uses `'localtime'`, and no handler reads "today" from `time.Now()` or `time.Local`. A test with the host timezone different from the clinic's books, lists, and reconciles on the clinic's day. |
| DUN-03 | Open | Apply the sync rules in [ADR 043](../architecture/decisions.md#adr-043--keep-clinic-records-ready-to-sync) to existing code. Lens price bands are hard-deleted today. | No handler hard-deletes a patient, clinical, money, stock, or catalog row. Retired price bands keep their history. |

## B. Decisions to make before building the hub

| ID | Status | Decision | Notes |
| --- | --- | --- | --- |
| DUN-10 | Done | **Licensing.** Musha stays AGPL-3.0. Only the maintainers write the code, and outside pull requests are not accepted, so the maintainers keep the whole copyright. They may build the hub under other terms. | If outside code is ever accepted, add a contributor license agreement first. Developers paid to work on Easy HMS must assign their copyright in writing. |
| DUN-11 | Needs decision | **Data protection.** Each clinic is the data controller for its patients. The hub operator becomes a data processor. | Have a Zimbabwean data protection lawyer confirm each party's obligations to POTRAZ under the Cyber and Data Protection Act. The hub should ship with a data processing agreement, a description of its security measures, and patient privacy notice wording. |
| DUN-12 | Needs decision | **Hosting.** In Zimbabwe, which avoids the Act's restrictions on sending personal data abroad. | Choose a provider that can show encryption at rest, backups, and access logging. |
| DUN-13 | Done | **Repositories.** Both editions live in the `easy-hms` GitHub organization. Musha is the public `easy-hms/musha` monorepo, and the hub will be the private `easy-hms/dunhu` repository. Musha's server stays in `apps/web`; it does not split into a separate API app. | The private repository keeps the hub's licence open, as DUN-10 allows. |
| DUN-14 | Needs decision | **Sync contract.** Share the snapshot and outbox formats between Musha and the hub. | Recommended: a versioned, documented format in Musha's `docs/`, which each repository implements itself. A shared Go package would need its own module path and its own licence. |

## C. Dunhu, later

These items wait until the decisions in section B are made. They belong to the hub, not to Musha.

- **Enrollment:** a clinic joins a hub with a one-time code, after confirming its data protection registration, and receives its own credential.
- **Snapshot and outbox:** the clinic uploads a full snapshot when it joins. It then pushes an outbox of events written in the same transaction as each change, with idempotency keys.
- **First release:** encrypted off-site backup and a read-only dashboard for the organization's owners.
- **Then:** patient lookup across clinics with consent, a shared catalog and pricing, and staff accounts across the organization.
