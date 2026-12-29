# EDGE CASE REGISTER

The verification column identifies exercised assertions or the outstanding verification. SQL results apply to the isolated PostgreSQL cluster. REQUIREMENTS_TRACEABILITY.md lists the source, migrations, API and UI for each implementation area. Signed-in acceptance is tracked separately in TEST_MATRIX.md.

| ID | Trigger | Required result | Verification evidence or open check | Implementation area |
|---|---|---|---|---|
| EC-001 | New semester offering ID for certified same course | Exact normalized title blocks repeat | academic_workflow.sql submitted a later offering ID for an already certified canonical course and verified rejection. | T07 |
| EC-002 | Provider slow/unavailable | Timeout/retry, existing data preserved, no complex infrastructure | native-http.ts used a real provider with a 1 ms upstream budget, retained the last version and verified delayed retry and one scheduler completion. | T07 |
| EC-003 | Approved failure/expiry | Consumed seat retained; unsatisfied if no alternative | academic_workflow.sql checks expired seat retention. | T08 |
| EC-004 | Certificate upload | PDF+official verification link/QR, genuine reviewer checks | Native certificate browser uploaded scanned synthetic PDFs and reviewed the checklist. Genuine issuer and holder confirmation remains external. | T10 |
| EC-005 | Mid-year transfer | Origin quota, destination review, origin limited read | transfer-rollover.spec.ts exercised the destination decision and release of the original reservation. historical_reports.sql checks attribution. | T08 |
| EC-006 | Null exam | Not announced, deadline unchanged | native-http.ts observed an absent scheduled exam with a valid independent deadline. policy.test.ts checks the unavailable-date wording. | T09 |
| EC-007 | First certificate approval | Completed, no second approval | Signed-in certificate browser and concurrent PostgreSQL reviewers produced one verification. academic_workflow.sql rejects a second decision. | T10 |
| EC-008 | Pending app | Seat held | academic_workflow.sql checks held seat and review stage. | T08 |
| EC-009 | Exam/upload in buffer | Original AY, one clock | certificates.spec.ts verified a buffered prior-year submission and unchanged progress in every other year. | T09 |
| EC-010 | Lower quota below occupancy | No eviction, block new, reconcile | native-http.ts reduced capacity below occupancy, preserved reservations and verified rollback of another claim. | T07 |
| EC-011 | Joined after old year | Hide ineligible year | native-http.ts verified the historical year preceding the employee’s joining date was absent from the authorized list. | T06 |
| EC-012 | HoD leave | Time-boxed delegate, no own case | academic_workflow.sql checks delegated scope and self-decision refusal. | T08 |
| EC-013 | Temporary no authority | Pending, held seats, Admin warning | reviewer_cases.sql removed the incumbent during an actual pending application. The seat and review task remained, Admin received one warning and the replacement received the case. | T08 |
| EC-014 | DRC becomes Acting HoD | Reassign pending, preserve role history | authority-deadlines.spec.ts: the DRC Head approved, then rejected the same case as Acting HoD. Both roles stayed in the history. | T08 |
| EC-015 | Exempt roles | No new mandatory NPTEL duties | academic_workflow.sql checks the eligibility denominator. | T11 |
| EC-016 | Last-seat race | Exactly one succeeds | The owner host exercised two PostgreSQL processes and recorded one held seat and one open review task. | T07 |
| EC-017 | Repeated submit | One application/reservation | native-http.ts sent two concurrent submissions with the same key and verified one hold and one transition. | T08 |
| EC-018 | Previous failed attempt | New eligible attempt after verified outcome | academic_workflow.sql blocked a repeat with an unresolved outcome and allowed a distinct attempt after the failed outcome was verified. | T07 |
| EC-019 | Simultaneous course import | One offering record, separate valid apps | Live provider concurrency reused one offering in native-http.ts. Separate applicant/seat contention is covered by the native SQL race. | T07 |
| EC-020 | Same cert for two AYs | Block double annual credit | credit_boundaries.sql rejected duplicate annual credit. The buffer browser case verified unchanged progress in other years. | T11 |
| EC-021 | One of two 4-week courses | 50%, incomplete | certificates.spec.ts observed 0%, 50%, then 100% for two distinct four-week courses. | T11 |
| EC-022 | 4-week then 12-week | Satisfy 12-week pathway | credit_boundaries.sql checks alternative duration pathways. | T11 |
| EC-023 | Timely upload reviewed late | Allow verification | credit_boundaries.sql checks timely replacement evidence after expiry. | T09 |
| EC-024 | Provider certificate delay | Timely extension if needed | authority-deadlines.spec.ts requested and obtained a timely extension. transfer-rollover.spec.ts requested a prior-year extension citing delayed certificate issuance. | T09 |
| EC-025 | Late extension | Block | authority-deadlines.spec.ts verified late request refusal and the timely decision through the signed-in UI. | T09 |
| EC-026 | Concurrent extension decisions | One final decision | The native host recorded one successful reviewer and one deadline change under two-client contention. | T09 |
| EC-027 | Wrong AY selected when extending | Bind actual application/obligation | transfer-rollover.spec.ts selected the new year during a request and verified the extension belongs to the old application, deadline and year. | T09 |
| EC-028 | AY ends during pending approval | Preserve origin, revalidate eligibility | reviewer_cases.sql denied final approval after expiry. In the signed-in rollover test, the HoD approved the pending case after year activation. Its original year and reservation ID persisted. | T08 |
| EC-029 | Next AY absent | Alert, block ambiguous new actions | scheduler.sql checks missing-year warning and authorized activation. | T13 |
| EC-030 | Teaching subject changes | Retain prior obligation | credit_boundaries.sql checks ending or correcting teaching allocations. | T11 |
| EC-031 | Repeated teaching | No reset | academic_workflow.sql checks repeated teaching keeps its clock. silver_clock.sql checks a break and later reassignment. | T11 |
| EC-032 | One cert covers multiple subjects | Explicit relevant mappings allowed | Certificate browser mapped one approval to two subjects. credit_boundaries.sql mapped one to five. | T11 |
| EC-033 | Annual and Silver eligible | Both credit types | Certificate browser observed annual completion and two satisfied subject obligations on one approval. | T11 |
| EC-034 | Valid cert below 75 | Annual possible, not Silver | credit_boundaries.sql exercises 74.99 and 75 percent. | T11 |
| EC-035 | Valid URL but ineligible course | Import not eligibility | native-http.ts imported an official non-NPTEL SWAYAM preview and verified its ineligibility. A humanities NPTEL course was eligible, and a stored ineligible one was reassessed on refresh. | T07 |
| EC-036 | Another person's cert | Block and review evidence | certificates.spec.ts submitted an unconfirmed holder check and observed HTTP 422 and pending evidence. credit_boundaries.sql denied another applicant’s file. A human must verify real holder identity. | T10 |
| EC-037 | Score sharing not fulfilled | Record issue, no fake confirmation | credit_boundaries.sql asserted that the actual ISSUE assessment persists in the decision audit. | T09 |
| EC-038 | Provider metadata changes | Version, reassess material changes | native-http.ts observed a material provider change producing a new version, a stable retrieval producing none and a failed upstream refresh preserving the history. | T07 |
| EC-039 | Transfer pending approval | Destination reviews | transfer-rollover.spec.ts passed the destination HoD's decision without a DRC Head there. The submission history stayed. | T08 |
| EC-040 | Separation during course | Chronology-specific closure/quota | academic_workflow.sql and reviewer_cases.sql exercise separation chronology. | T03 |
| EC-041 | Rejoin | Same identity, new employment | academic_workflow.sql checks a distinct rejoin period. | T03 |
| EC-042 | Official email changes | Preserve identity/history | native-http.ts changed the official email, verified revocation of the old session and continued the same permanent staff and application identities. | T04 |
| EC-043 | Admin+HoD | No academic escalation | academic_workflow.sql denied an Admin-only decision and recorded HoD authority for a dual-appointed reviewer. | T08 |
| EC-044 | Stale page | Conflict/refresh | application.spec.ts: the HoD's page was open while the DRC Head approved. The HoD's second approval got a conflict and refresh message, and only one approval was recorded. | T14 |
| EC-045 | Server offline deadline | Reconcile on startup and request | scheduler.sql exercises restartable reconciliation after a real SQL failure. | T13 |
| EC-046 | Manual certificate reversal | Recalculate, retain quota | certificates.spec.ts reversed verified recognition, cleared annual and subject credits and retained the consumed originating seat. | T10 |
| EC-047 | Wrong uploaded cert | Authorized correction with versions | certificates.spec.ts uploaded a replacement, corrected the score, downloaded both versions and verified selective recognition. Faculty replaced a pending and a rejected certificate before the deadline; afterwards only the DRC could. | T10 |
| EC-048 | Change approved course URL | Block substitution | native-http.ts attempted to replace an approved offering during participation update, received 422 and verified the original ID remained. | T08 |
| EC-049 | Historical report after buffer | As-of and latest modes | historical_reports.sql checks prior snapshots and current attribution. | T12 |
| EC-050 | Promote mid-AY | Retain existing, no new exempt-role duties | employment_corrections.sql verified retained previous duties and absence of a new exempt-year duty following promotion. | T11 |
| EC-051 | Institutional email absent roster | Deny provisioning | native-http.ts exercised the roster lookup used by the OIDC callback. An unrostered institutional address had no eligible match. Issuer authentication requires a real account. | T04 |
| EC-052 | Separated session | Revoke/deny | transfer-rollover.spec.ts verified separation invalidated the existing signed-in session and denied access to its earlier application. | T04 |
| EC-053 | Repeated CSV | Idempotent | oversight-import.spec.ts passed repeated Admin imports. native-http.ts exercised concurrent CSV and XLSX preview and explicit commit. | T05 |
| EC-054 | Invalid import rows | Preview, no uncontrolled partial commit | native-http.ts previewed a valid and duplicate row, checked the row-number error export, rejected commit and confirmed no partial write. Stale department edits also triggered rollback and revalidation. | T05 |
| EC-055 | Conflicting appointments | Reject | academic_workflow.sql checks overlapping HoD appointments. | T03 |
| EC-056 | Delete referenced department | Archive | calendar.sql checks protection of a referenced department. | T03 |
| EC-057 | Delete referenced subject | Retain history | native-http.ts archived an assigned subject and read the original personal obligation afterward. | T03 |
| EC-058 | Malicious PDF | Reject/quarantine | ClamAV 1.5.4 loaded signed daily 28202, main 63 and bytecode 339. The production intake accepted a clean PDF, rejected the publisher’s benign clam.pdf as Clamav.Test.File-6 and removed it. The designated installation must verify its own updater and socket. | T10 |
| EC-059 | Arbitrary URL | Reject unsafe fetch | policy.test.ts checks supported provider and verification addresses. | T07 |
| EC-060 | Notification failure | Preserve decision, retry delivery | employment_corrections.sql forced a real inbox-receipt write failure, verified the primary correction persisted and observed exactly one receipt after retry. | T13 |
| EC-061 | Transaction fails | Roll back all related writes | native-http.ts verified a rejected submission left the application, idempotency claim and reservation consistent. scheduler.sql exercises rollback and retry. | T14 |
| EC-062 | Change URL record/year ID | Scoped authorization | native-http.ts verified five-role and cross-department access. compiled-service.mjs verified unsigned method denial. | T14 |
| EC-063 | Storage full | Reject incomplete write, alert | private-file.test.ts exhausted an isolated file write and checked cleanup. native-http.ts exercised a denied write through HTTP, Admin notification and absence of a partial submission. | T13 |
| EC-064 | Machine failure | Tested backup/restore | Native logical backup and independent restore verified the ledger and private fixture bytes. Institutional recovery drill remains open. | T13 |
| EC-065 | Historical employment correction | Version and reassess | employment_corrections.sql verified eligibility, original obligation IDs and re-evaluation after corrected employment dates. institution.spec.ts saved a sourced date correction in Chromium. | T03 |
| EC-066 | Expired delegate | Deny | academic_workflow.sql exercised a delegation ending on the current date. The former delegate lost authority and the incumbent resumed it. | T04 |
| EC-067 | Default quota changes | Established offering limits preserved unless explicit revision | native-http.ts increased the default quota and verified the established offering retained its original seat limit. | T07 |
| EC-068 | Distinct courses same title | Controlled identity ambiguity | credit_boundaries.sql and native-http.ts exercised authorized canonical identity correction, historical participation, stale version refusal and Faculty denial. | T07 |
| EC-069 | Unapproved course cert | No ordinary recognition | credit_boundaries.sql asserted P0422 and zero recognition when approving evidence for a pending application. | T10 |
| EC-070 | Principal unauthorized approval | Deny | oversight-import.spec.ts passed Principal read drilldown and denied the attempted official-record mutation. native-http.ts also attempted academic approval as Principal on both the ordinary and direct routes and received HTTP 403. | T12 |
| EC-071 | Joining near year end | Full target | calendar.sql exercises a June 30 joiner. | T03 |
| EC-072 | Two 8-week courses | No annual, eligible Silver possible | credit_boundaries.sql exercised two eight-week courses, zero annual progress and Silver recognition. | T11 |
| EC-073 | Cert covers five subjects | Five authorized mappings | credit_boundaries.sql counted five approved mappings and four remaining after one was invalidated. | T11 |
| EC-074 | Multi-credit cert invalidated | Recalculate all dependencies | academic_workflow.sql and credit_boundaries.sql check invalidation and alternative qualifying credits. | T11 |
| EC-075 | Provider delay discovered after expiry | No late extension | academic_workflow.sql checks late extension refusal. | T09 |
| EC-076 | Pending extension at expiry | No auto extension | academic_workflow.sql expired an undecided extension, retained the original deadline and verified the reservation stayed consumed. | T09 |
| EC-077 | Promoted before own certificate review | Preserve, non-self reviewer | employment_corrections.sql refused a newly appointed HoD’s attempt to verify their own pre-promotion evidence. The departmental certificate journey independently verifies a non-self reviewer. | T08 |
| EC-078 | Promoted after missed deadline | Deficiency retained | employment_corrections.sql retained the historical zero-percent annual obligation and overdue unsatisfied Silver subject after promotion. | T11 |
| EC-079 | Transfer pending | Destination review | transfer-rollover.spec.ts passed the signed-in destination review and kept the earlier history. | T08 |
| EC-080 | Destination rejects | Release origin pool | transfer-rollover.spec.ts verified the rejected case released the same reservation and origin quota. | T08 |
| EC-081 | Multiple transfers | No duplicate seats | native-http.ts tracked the same application across two transfers, counted two department snapshots and verified one originating reservation. transfer-rollover.spec.ts then exercised the destination decision. | T08 |
| EC-082 | HoD returns to Faculty mid-AY | Full obligation if not already established | employment_corrections.sql ended the HoD appointment, appointed Faculty and reconciled twice. Exactly one full current-year obligation and the earlier duty remained. | T11 |
| EC-083 | Reviewer corrects after expiry | Preserve history, no bypass | credit_boundaries.sql checks timely replacement, late and foreign files, and retained original evidence. | T10 |
| EC-084 | One mapping invalid | Remove only affected credit | credit_boundaries.sql checks selective mapping invalidation. | T11 |
| EC-085 | New subject already relevant certificate | Review existing evidence, no forced repeat | credit_boundaries.sql added a teaching allocation and recognized an older relevant certificate through authorized mapping. | T11 |

### Cases added at checkpoint 0081

Retained scenarios are in `.local/release-0081/scenarios`.

| Case | Expected outcome | Evidence |
|---|---|---|
| Only DRC Head is acting as HoD while an application waits for the DRC | Moves to the HoD, audited, both people told | complete_workflows.sql checks the move and its history. Retained scenario 09 checks the notices. |
| Faculty clears the enrollment date and then withdraws | Refused. The enrolled withdrawal goes to the HoD | complete_workflows.sql checks the refusal. Retained scenario 05 checks the withdrawal. |
| DRC Head transfers, rejoins or loses the office | Remains Faculty with a working role | complete_workflows.sql checks the retained role. Retained scenarios 08 and 10 check transfer and return. |
| Mistaken same-day Faculty appointment is revoked | Its obligation is removed, established duties stay | complete_workflows.sql |
| Same person, subject, department and year allocated twice | Second allocation refused | academic_workflow.sql |
| Import file with new, unchanged and invalid rows | Each row reports its own outcome, no faulty row is stored | complete_workflows.sql, admin-imports.spec.ts |
| Save button pressed twice | One request | screens.spec.tsx |
| Changed record reopened immediately | Never shows the earlier value | screens.spec.tsx |

Additional chronology tests: exam before separation verified after; same-day separation/commencement unknown order; enrolled pre-commencement separation; post-start separation; withdrawal post-start; application rejection post-start; rejoin; retroactive teaching correction; corrected prior failure to valid certificate after newer attempt (integrity review, suspend newer recognition, retain audit and quota until decision); no silent deletion. UI messages should explain repeat, no seats, already verified, unannounced exam, expired/no extension, reassigned department, expired authority and provider unavailable with valid remediation.
