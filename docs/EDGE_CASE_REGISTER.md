# EDGE CASE REGISTER

The last column identifies exercised assertions or the outstanding verification. SQL results apply to the isolated PostgreSQL cluster. Signed-in acceptance is tracked separately in TEST_MATRIX.md.

| ID | Trigger | Required result | Verification evidence or open check |
|---|---|---|---|
| EC-001 | New semester offering ID for certified same course | Exact normalized title blocks repeat | Title normalization unit checks. Repeat across semester IDs still needs a dedicated journey. |
| EC-002 | Provider slow/unavailable | Timeout/retry, existing data preserved, no complex infrastructure | Dedicated acceptance assertion pending. |
| EC-003 | Approved failure/expiry | Consumed seat retained; unsatisfied if no alternative | academic_workflow.sql checks expired seat retention. |
| EC-004 | Certificate upload | PDF+official verification link/QR, genuine reviewer checks | private-file.test.ts covers file intake failure. Genuine PDF, link and reviewer acceptance pending. |
| EC-005 | Mid-year transfer | Origin quota, destination review, origin limited read | academic_workflow.sql and historical_reports.sql cover origin accounting and year attribution. Signed-in scope pending. |
| EC-006 | Null exam | Not announced, deadline unchanged | Dedicated acceptance assertion pending. |
| EC-007 | First certificate approval | Completed, no second approval | academic_workflow.sql rejects a second certificate decision. |
| EC-008 | Pending app | Seat held | academic_workflow.sql checks held seat and review stage. |
| EC-009 | Exam/upload in buffer | Original AY, one clock | calendar.sql covers buffer calculation. Genuine historical-year upload pending. |
| EC-010 | Lower quota below occupancy | No eviction, block new, reconcile | academic_workflow.sql checks reduction below occupancy. |
| EC-011 | Joined after old year | Hide ineligible year | Dedicated acceptance assertion pending. |
| EC-012 | HoD leave | Time-boxed delegate, no own case | academic_workflow.sql checks delegated scope and self-decision refusal. |
| EC-013 | Temporary no authority | Pending, held seats, Admin warning | Dedicated acceptance assertion pending. |
| EC-014 | DRC becomes Acting HoD | Reassign pending, preserve role history | reviewer_cases.sql exercises DRC recommendation followed by Acting HoD approval. |
| EC-015 | Exempt roles | No new mandatory NPTEL duties | academic_workflow.sql checks the eligibility denominator. |
| EC-016 | Last-seat race | Exactly one succeeds | Two-client race runner exists. Listener creation fails with EPERM on this host. |
| EC-017 | Repeated submit | One application/reservation | Dedicated acceptance assertion pending. |
| EC-018 | Previous failed attempt | New eligible attempt after verified outcome | Dedicated acceptance assertion pending. |
| EC-019 | Simultaneous course import | One offering record, separate valid apps | Dedicated acceptance assertion pending. |
| EC-020 | Same cert for two AYs | Block double annual credit | credit_boundaries.sql checks duplicate annual credit. |
| EC-021 | One of two 4-week courses | 50%, incomplete | credit_boundaries.sql checks the 50 percent intermediate result. |
| EC-022 | 4-week then 12-week | Satisfy 12-week pathway | credit_boundaries.sql checks alternative duration pathways. |
| EC-023 | Timely upload reviewed late | Allow verification | credit_boundaries.sql checks timely replacement evidence after expiry. |
| EC-024 | Provider certificate delay | Timely extension if needed | Dedicated acceptance assertion pending. |
| EC-025 | Late extension | Block | academic_workflow.sql rejects a late extension. |
| EC-026 | Concurrent extension decisions | One final decision | Sequential duplicate refusal passed in academic_workflow.sql. Two-client run pending. |
| EC-027 | Wrong AY selected when extending | Bind actual application/obligation | Dedicated acceptance assertion pending. |
| EC-028 | AY ends during pending approval | Preserve origin, revalidate eligibility | reviewer_cases.sql checks expired final approval. Rollover journey pending. |
| EC-029 | Next AY absent | Alert, block ambiguous new actions | scheduler.sql checks missing-year warning and authorized activation. |
| EC-030 | Teaching subject changes | Retain prior obligation | credit_boundaries.sql checks ending or correcting teaching allocations. |
| EC-031 | Repeated teaching | No reset | academic_workflow.sql checks repeated teaching keeps its clock. |
| EC-032 | One cert covers multiple subjects | Explicit relevant mappings allowed | credit_boundaries.sql checks multiple explicitly mapped subjects. |
| EC-033 | Annual and Silver eligible | Both credit types | academic_workflow.sql checks dual credit. |
| EC-034 | Valid cert below 75 | Annual possible, not Silver | credit_boundaries.sql exercises 74.99 and 75 percent. |
| EC-035 | Valid URL but ineligible course | Import not eligibility | Dedicated acceptance assertion pending. |
| EC-036 | Another person's cert | Block and review evidence | Dedicated acceptance assertion pending. |
| EC-037 | Score sharing not fulfilled | Record issue, no fake confirmation | Dedicated acceptance assertion pending. |
| EC-038 | Provider metadata changes | Version, reassess material changes | Dedicated acceptance assertion pending. |
| EC-039 | Transfer pending approval | Destination reviews | academic_workflow.sql checks transfer accounting. Destination review through HTTP pending. |
| EC-040 | Separation during course | Chronology-specific closure/quota | academic_workflow.sql and reviewer_cases.sql exercise separation chronology. |
| EC-041 | Rejoin | Same identity, new employment | academic_workflow.sql checks a distinct rejoin period. |
| EC-042 | Official email changes | Preserve identity/history | Dedicated acceptance assertion pending. |
| EC-043 | Admin+HoD | No academic escalation | Dedicated acceptance assertion pending. |
| EC-044 | Stale page | Conflict/refresh | profile_corrections.sql rejects an obsolete official value. Browser stale-submit pending. |
| EC-045 | Server offline deadline | Reconcile on startup and request | scheduler.sql exercises restartable reconciliation after a real SQL failure. |
| EC-046 | Manual certificate reversal | Recalculate, retain quota | academic_workflow.sql checks credit reversal with retained quota. |
| EC-047 | Wrong uploaded cert | Authorized correction with versions | credit_boundaries.sql checks versioned correction files. |
| EC-048 | Change approved course URL | Block substitution | Dedicated acceptance assertion pending. |
| EC-049 | Historical report after buffer | As-of and latest modes | historical_reports.sql checks prior snapshots and current attribution. |
| EC-050 | Promote mid-AY | Retain existing, no new exempt-role duties | Dedicated acceptance assertion pending. |
| EC-051 | Institutional email absent roster | Deny provisioning | Dedicated acceptance assertion pending. |
| EC-052 | Separated session | Revoke/deny | academic_workflow.sql checks separated access. Live session acceptance pending. |
| EC-053 | Repeated CSV | Idempotent | Isolated re-import Playwright case discovered. Requires an authorized Admin session. |
| EC-054 | Invalid import rows | Preview, no uncontrolled partial commit | Dedicated acceptance assertion pending. |
| EC-055 | Conflicting appointments | Reject | academic_workflow.sql checks overlapping HoD appointments. |
| EC-056 | Delete referenced department | Archive | calendar.sql checks protection of a referenced department. |
| EC-057 | Delete referenced subject | Retain history | Dedicated acceptance assertion pending. |
| EC-058 | Malicious PDF | Reject/quarantine | Invalid file content test passed. Native malware scanner acceptance pending. |
| EC-059 | Arbitrary URL | Reject unsafe fetch | policy.test.ts checks supported provider and verification addresses. |
| EC-060 | Notification failure | Preserve decision, retry delivery | Dedicated acceptance assertion pending. |
| EC-061 | Transaction fails | Roll back all related writes | scheduler.sql exercises SQL rollback. profile_corrections.sql checks atomic conflicts. |
| EC-062 | Change URL record/year ID | Scoped authorization | reviewer_cases.sql checks scope-specific read. Direct signed-in HTTP cases pending. |
| EC-063 | Storage full | Reject incomplete write, alert | private-file.test.ts verifies a failed real write removes the partial file. Admin alert delivery pending. |
| EC-064 | Machine failure | Tested backup/restore | Cold PostgreSQL restore passed. Logical restore with genuine evidence pending. |
| EC-065 | Historical employment correction | Version and reassess | Dedicated acceptance assertion pending. |
| EC-066 | Expired delegate | Deny | academic_workflow.sql checks revoked delegation. calendar.sql checks expired appointment. Delegate-expiry boundary pending. |
| EC-067 | Default quota changes | Established offering limits preserved unless explicit revision | Dedicated acceptance assertion pending. |
| EC-068 | Distinct courses same title | Controlled identity ambiguity | Dedicated acceptance assertion pending. |
| EC-069 | Unapproved course cert | No ordinary recognition | Dedicated acceptance assertion pending. |
| EC-070 | Principal unauthorized approval | Deny | Principal denial Playwright case discovered. Genuine-account execution pending. |
| EC-071 | Joining near year end | Full target | calendar.sql exercises a June 30 joiner. |
| EC-072 | Two 8-week courses | No annual, eligible Silver possible | credit_boundaries.sql checks 8-week duration exclusion. Exact two-course journey pending. |
| EC-073 | Cert covers five subjects | Five authorized mappings | credit_boundaries.sql checks multiple mappings. Five-subject acceptance pending. |
| EC-074 | Multi-credit cert invalidated | Recalculate all dependencies | academic_workflow.sql and credit_boundaries.sql check invalidation and alternative qualifying credits. |
| EC-075 | Provider delay discovered after expiry | No late extension | academic_workflow.sql checks late extension refusal. |
| EC-076 | Pending extension at expiry | No auto extension | Dedicated acceptance assertion pending. |
| EC-077 | Promoted before own certificate review | Preserve, non-self reviewer | Dedicated acceptance assertion pending. |
| EC-078 | Promoted after missed deadline | Deficiency retained | Dedicated acceptance assertion pending. |
| EC-079 | Transfer pending | Destination review | academic_workflow.sql checks origin seat and transfer history. Signed-in destination review pending. |
| EC-080 | Destination rejects | Release origin pool | Dedicated acceptance assertion pending. |
| EC-081 | Multiple transfers | No duplicate seats | Dedicated acceptance assertion pending. |
| EC-082 | HoD returns to Faculty mid-AY | Full obligation if not already established | Dedicated acceptance assertion pending. |
| EC-083 | Reviewer corrects after expiry | Preserve history, no bypass | credit_boundaries.sql checks timely replacement, late and foreign files, and retained original evidence. |
| EC-084 | One mapping invalid | Remove only affected credit | credit_boundaries.sql checks selective mapping invalidation. |
| EC-085 | New subject already relevant certificate | Review existing evidence, no forced repeat | Dedicated acceptance assertion pending. |

Additional chronology tests: exam before separation verified after; same-day separation/commencement unknown order; enrolled pre-commencement separation; post-start separation; withdrawal post-start; application rejection post-start; rejoin; retroactive teaching correction; corrected prior failure to valid certificate after newer attempt (integrity review, suspend newer recognition, retain audit and quota until decision); no silent deletion. UI messages should explain repeat, no seats, already verified, unannounced exam, expired/no extension, reassigned department, expired authority and provider unavailable with valid remediation.
