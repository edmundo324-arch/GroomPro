# Poodle Me In performance and reliability review

December 7, 2026. Local release checkout compared with commit a35f91f. The audit covered 1,353 tracked files. Inventory, duplicate checks and compiler diagnostics covered the repository. Manual review and runtime testing focused on frequently used operations, offline integrity and data access. Generated bundles and dependencies were excluded from the source duplicate check.

## Measured changes

Warm local medians over seven runs using identical inputs and the same database and computer. The measurements below are for the named operation only.

| Operation | Before | After | Time reduction | Verification |
| --- | ---: | ---: | ---: | --- |
| Calendar customer and pet state for 500 tickets | 723.03 ms | 586.34 ms | 19% | 11 queries fell to 10. Both versions produced the same SHA-256 digest. |
| 500 offline pet lookups in 4,000 pets | 247.60 ms | 23.70 ms | 90% | Every lookup returned its expected pet. |
| Verify table and column access at startup | 90.42 ms | 55.98 ms | 38% | 59 database calls fell to 10. Required columns and enum checks retained. |
| Appointment report breakdown for 1,500 rows spanning the fall clock change | 237.56 ms | 25.61 ms | 89% | The report output digest matched. |

Reproduce the current read measurements against a local test database with `node scripts/benchmark-read-paths.cjs TEST_TENANT_ID`. The benchmark prints query counts, medians and digests. It does not edit records.

## What changed

- Calendar loads both ticket settings together, restricts the prior-visit query to dates that can affect the displayed appointments, retrieves only the grooming detail needed for classification, and indexes repeated lookups in memory. Existing customer identities and tenant boundaries still govern the comparisons.
- Offline reads retrieve a consistent snapshot of records and their pending edits. A refresh installs its records and retires included receipts in one IndexedDB transaction. A second window adding a pending edit or changing the receipts makes the stale refresh yield. Explicit access denials remove restricted cached lookups even when a refresh cannot otherwise finish.
- Reports share the shop-time calculation and reuse each customer's visit list. Schema bootstrap checks groups of tables in one database call. The feature catalog endpoint dropped two unused database reads while retaining its existing entitlement checks.
- Whiteboard pauses its clock while hidden, keeps rows mounted through clock ticks and avoids repeated slot searches. Calendar and Whiteboard each have one owner for focus refresh. Integration refresh responds to reconnect and skips work while offline.
- Two superseded POS rules competed with tenant-selected pet colors. Service rows now use the shared alternating colors and honor each tenant's family-color setting. The in-app testing guide covers switching it on and off. Scan found no byte-identical nontrivial implementation files or exact duplicate CSS rules in the same container in the 27 stylesheets checked. Similar names and unused compiler diagnostics alone were insufficient grounds to delete a feature.
- Paired, searchable comments identify major entry points, processes and dependencies across the client, APIs, offline worker, scheduler, payment handling and data layer. AGENTS.md now records those conventions, recovery requirements and performance checks.

## Production-build walkthrough on a private database copy

Two before/after rounds used separately restored copies of the same database on this PC. API times are warmed medians of three requests. Startup, concurrent requests from three employee sessions, cash payment and close are individual timings per round. Each checkout was verified against the stored ticket status. The response sizes matched across versions. Localhost timings exclude internet latency and browser painting.

| Operation | Before 1, ms | After 1, ms | Before 2, ms | After 2, ms | Response bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Listening through health check | 8855 | 14773 | 7517 | 7181 | — |
| Initial page | 52 | 80 | 50 | 48 | 10677 |
| Calendar week | 297 | 310 | 228 | 210 | 399559 |
| Customer search | 92 | 78 | 65 | 72 | 5898 |
| Pet search | 62 | 64 | 58 | 67 | 1139 |
| Ticket open | 116 | 87 | 89 | 97 | 13829 |
| Checkout totals | 68 | 67 | 66 | 52 | 4883 |
| Whiteboard | 97 | 111 | 112 | 75 | 88462 |
| Device snapshot | 3965 | 3384 | 3074 | 2882 | 13107077 |
| Reports | 620 | 505 | 570 | 378 | 155379 |
| Concurrent calendar sessions | 391 | 334 | 361 | 390 | — |
| Ticket PAYMENT | 175 | 134 | 149 | 157 | — |
| Ticket CLOSE | 170 | 202 | 168 | 150 | — |

Reports and device snapshot preparation took less time in both rounds. Pet search took 2–9 ms longer. Its search implementation was unchanged. Several other timings changed direction between rounds, so no overall application speed percentage is justified. The snapshot still transfers 13.1 MB of uncompressed data for this fixture. Reducing that payload requires testing incremental downloads against permission changes, deleted records and the offline reporting window. The first-load JavaScript remained 546 kB. An installed app must still be able to open its prepared features during an outage.

## Validation

The full automated suite passed 1,461 tests. Targeted tests for calendar history, feature access and the testing guide passed following the final edits. Chrome checks covered phone header controls at 320 and 390 pixels, service line colors, calendar and ticket display, catalog refresh, two-window POS synchronization, offline edits across reload, interrupted acknowledgements, identity switching and revoked access. The phone header test now checks the approved control order and shared row by geometry. The production build generated all 175 pages. Existing CSS compatibility warnings remain in business tools and the employee editor.

## Recovery and release scope

The private restore point is in `Documents/Codex/GroomPro-Restore-Points/20261207-before-performance-audit`. It includes verified Git history, a working-source archive with local configuration, a transactional SQL dump and checksums. The dump was restored to an isolated database and all 58 table counts were checked. To recover, extract the archive to a separate folder and import the dump into a new database before switching the local preview. Keep the archive and its configuration private. This backup covers this computer's preview, not the hosted database.

No production data was modified. No external payment, message or payroll transaction was sent. Actual device hardware, production load, live provider latency and production memory/CPU were outside this test. Local timings vary with machine load. Deploying or exercising live integrations requires a separate release decision.
