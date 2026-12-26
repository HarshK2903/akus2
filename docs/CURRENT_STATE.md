# Current state

Checkpoint 0081 · Whole-system workflow and usability correction verified in isolation, not deployed

Ran 25 scenarios across Faculty, DRC Head, HoD, acting HoD, Principal and Admin on release 0080: 67 of 307 checks failed. Corrected review routing, reviewer tasks and notices, acting HoD access, retained Faculty role, enrollment chronology, duplicate teaching, obligation reassessment, imports and error wording.

Rebuilt the screens around role home pages, progress steps, named records and clear confirmations. Page records load together, links prefetch, and a changed record never opens with its earlier value.

Added migration 030_complete_workflows.sql. No quota, deadline, credit or eligibility rule changed.

Next action — With owner approval: back up and test-restore the live database, install and build release 0081, apply migration 030, set DATABASE_POOL_MAX=10 in the private environment, restart AKUS and check readiness. The Admin adds and activates the academic year starting 1 July 2026 and the HoD sets the quota. Commit without docs/codex-history only when asked.
