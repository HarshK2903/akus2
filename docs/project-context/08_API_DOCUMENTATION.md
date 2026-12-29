# HTTP contracts

The production browser and API share an origin. Paths below include the full prefix. `apps/api/src/server.ts` mounts the route modules. Its public `GET /openapi.json` enumerates registered operations but describes only generic success/error parameters. The field validators and SQL returns in the linked handlers are authoritative. The schema dictionary defines returned PostgreSQL rows. [Database dictionary](07_DATABASE.md)

**Identity and scope.** `auth.ts:identity` hashes the opaque session cookie, checks expiry, revocation, provisioning and current employment, then reads effective appointments, current department and action-specific review permissions. A write also checks the browser Origin and the session’s X-CSRF-Token. Obtain the CSRF field through the authenticated session read. Self-review, scope, current stage, effective dates and version are checked again by the relevant handler or SQL function. Successful login redirects to /app/home; React determines the landing for an Admin-only account.

**Wire format.** The `api()` wrapper returns `{data: …}`. An array returned by a wrapped GET becomes `{data: […],pagination:{page,pageSize,total}}`. Both parameters are one-based positive integers, defaulting to 1 and 50; pageSize is capped at 200. Missing detail can be null for optional resources. Wrapped writes take a UUID Idempotency-Key. Claim, domain action, audit and replay result share a transaction. Reusing a key with changed input or authority returns 409. Use the row’s latest expectedVersion where required. Multipart/direct routes implement their own validation and duplicate handling. Fastify supplies HEAD for registered GETs. Reads/updates normally return 200, selected creations 201 and logout 204. Raw downloads use attachment responses.

**Example bodies.** These are illustrative wire values. An authenticated GET of an empty department register at page 1 can return `{"data":[],"pagination":{"page":1,"pageSize":50,"total":0}}`. For POST /api/v1/applications/{id}/decisions the body is `{"decision":"APPROVE","reason":"Relevant to the assigned subject","expectedVersion":2}`. The response wraps the resulting application row. A stale operation can return `{"error":{"code":"HTTP_409","message":"Refresh the application.","requestId":"example-request","fieldErrors":{}}}`. Zod field validation returns 422 with field errors. Missing session 401, authority or CSRF denial 403, missing record 404, conflicts 409, upload limits/type 413/415, rate limit 429, upstream and infrastructure failures 502/503. The server suppresses private SQL and stack details.

**Integration boundaries.** Google start and callback are outside the API prefix. Provider import and refresh validate supported official URLs, use bounded network operations and version the retrieved metadata. Certificate links support a human issuer check. The PDF is served only after authorization. Import templates for departments, roster, teaching and appointments are browser-generated CSV downloads in `administration-actions.tsx`. A failed import’s row-error CSV comes from the API. The Principal report export returns JSON containing CSV text.

**Public delivery.** GET /health/live returns `{"status":"live"}`. GET /health/ready checks the full migration ledger and returns ready or HTTP 503. GET /index.html, /akus-mark.png, /favicon.ico and exact /assets build filenames supply the client. Public and workspace document paths support GET/HEAD with a suitable Accept header. Missing assets and unregistered API routes yield 404. See `server.ts` for allowlisting and response headers.

## Endpoint catalog

Each group links to the implementation. Input notation follows the local Zod helpers: uuid, ISO date, positive version and trimmed reason. Named SQL rows refer to [the physical schema](07_DATABASE.md). “List” uses the wrapper’s pagination unless the handler directly serves a file. The source link for each route identifies conditional guards, selected columns and domain checks.

### academic

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| GET /api/v1/me | — | Session actor with CSRF, roles and review permissions | [L22](../../apps/api/src/academic.ts#L22) |
| GET /api/v1/auth/session | — | Same actor as /me | [L22](../../apps/api/src/academic.ts#L22) |
| GET /api/v1/me/permissions | — | Effective role codes | [L25](../../apps/api/src/academic.ts#L25) |
| GET /api/v1/me/academic-years | — | Authorized academic years | [L26](../../apps/api/src/academic.ts#L26) |
| POST /api/v1/offerings/:id/identity | {expectedCanonicalId:uuid,reference:reason.max(160),reason} | Corrected canonical offering identity | [L28](../../apps/api/src/academic.ts#L28) |
| GET /api/v1/courses | query search | Offerings, normalized title, category and schedule | [L32](../../apps/api/src/academic.ts#L32) |
| GET /api/v1/offerings/:id | Path parameters | Offering and provider metadata | [L33](../../apps/api/src/academic.ts#L33) |
| GET /api/v1/applications | query year, scope | Visible applications, origin, stage and version | [L34](../../apps/api/src/academic.ts#L34) |
| GET /api/v1/applications/:id | Path parameters | Visible application or historical snapshot | [L38](../../apps/api/src/academic.ts#L38) |
| GET /api/v1/applications/:id/timeline | Path parameters | Audited timeline or transfer snapshot | [L39](../../apps/api/src/academic.ts#L39) |
| POST /api/v1/applications/drafts | {offeringId:uuid,academicYearId:uuid,purpose:reason,shareScores:z.boolean(),emerging:z.boolean().default(false)} | Saved draft application | [L44](../../apps/api/src/academic.ts#L44) |
| POST /api/v1/applications/:id/submit | {expectedVersion:version} | Submitted application with origin seat held | [L52](../../apps/api/src/academic.ts#L52) |
| POST /api/v1/applications/:id/decisions | {decision:z.enum(['APPROVE','REJECT']),reason,expectedVersion:version} | Application after one decision by the DRC Head or HoD. The other is informed | [L53](../../apps/api/src/academic.ts#L53) |
| POST /api/v1/applications/:id/extensions | {requestedDate:date,reason,expectedVersion:version} | New extension request | [L54](../../apps/api/src/academic.ts#L54) |
| POST /api/v1/extensions/:id/decision | {decision:z.enum(['APPROVE','REJECT']),authorizedDate:date.nullable(),reason,expectedVersion:version} | Extension decision and deadline change | [L55](../../apps/api/src/academic.ts#L55) |
| GET /api/v1/certificates | query year, scope | Visible certificate list | [L56](../../apps/api/src/academic.ts#L56) |
| GET /api/v1/certificates/:id | Path parameters | Certificate detail | [L33](../../apps/api/src/academic.ts#L33) |
| GET /api/v1/extensions | query year, scope | Visible extension requests | [L56](../../apps/api/src/academic.ts#L56) |
| GET /api/v1/extensions/:id | Path parameters | Extension detail | [L33](../../apps/api/src/academic.ts#L33) |
| GET /api/v1/me/compliance/annual | — | Annual progress by original year | [L61](../../apps/api/src/academic.ts#L61) |
| GET /api/v1/me/compliance/subjects | — | Subject progress and due dates | [L62](../../apps/api/src/academic.ts#L62) |
| GET /api/v1/notifications | — | Delivered notifications | [L63](../../apps/api/src/academic.ts#L63) |
| POST /api/v1/notifications/:id/read | Path parameters | Read notification | [L64](../../apps/api/src/academic.ts#L64) |
| GET /api/v1/departments/:id/offering-quotas | Path parameters | Department offering occupancy and availability | [L65](../../apps/api/src/academic.ts#L65) |
| PATCH /api/v1/departments/:id/quota-policy | {academicYearId:uuid,newLimit:z.number().int().nonnegative(),expectedVersion:z.number().int().nonnegative(),reason} | Updated departmental quota policy | [L69](../../apps/api/src/academic.ts#L69) |
| GET /api/v1/departments/:id/quota-policy | query year | Policy row or null | [L78](../../apps/api/src/academic.ts#L78) |

### admin-operations

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| GET /api/v1/audit/resources/:type/:id | Path parameters | Resource audit events | [L6](../../apps/api/src/admin-operations.ts#L6) |
| GET /api/v1/staff/:id/teaching | Path parameters | Staff allocations with subjects and dates | [L11](../../apps/api/src/admin-operations.ts#L11) |
| GET /api/v1/admin/setup | — | Institutional setup counts and current year | [L15](../../apps/api/src/admin-operations.ts#L15) |
| POST /api/v1/admin/operations/reconcile | {reason} | Reconciliation outcome | [L36](../../apps/api/src/admin-operations.ts#L36) |

### auth

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| GET /auth/google/start | — | 302 to Google authorization | [L45](../../apps/api/src/auth.ts#L45) |
| GET /auth/google/callback | Google authorization response, browser state cookie | 302 to home, roster denial or access denial | [L51](../../apps/api/src/auth.ts#L51) |
| POST /api/v1/auth/logout | — | 204; revoked session, clear cookie | [L79](../../apps/api/src/auth.ts#L79) |

### correction-files

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| GET /api/v1/certificates/:id/correction-files | Path parameters | Correction file history | [L23](../../apps/api/src/correction-files.ts#L23) |
| GET /api/v1/certificates/:id/correction-files/:file | Path parameters | Private correction PDF | [L28](../../apps/api/src/correction-files.ts#L28) |
| POST /api/v1/certificates/:id/correction-files | multipart pdf + reason | Staged correction file_id | [L38](../../apps/api/src/correction-files.ts#L38) |

### evidence

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| POST /api/v1/applications/:id/certificates | multipart pdf + metadata { verificationUrl, holder, title, score, classification, actualExam, issuedOn, replaces?, reason? } | Certificate submission record, or a new version when replaces is given | [L85](../../apps/api/src/evidence.ts#L85) |
| GET /api/v1/certificates/:id/evidence | Query {version:z.coerce.number().int().positive().optional()} | Private evidence PDF | [L70](../../apps/api/src/evidence.ts#L70) |
| GET /api/v1/certificates/:id/history | Path parameters | Certificate decisions and versions | [L81](../../apps/api/src/evidence.ts#L81) |
| GET /api/v1/certificates/:id/timeline | Path parameters | Named, dated events of one certificate | [L19](../../apps/api/src/review.ts#L19) |
| POST /api/v1/certificates/:id/verify | {expectedVersion:version,reason,checks:checklist.optional(),mappings:z.array(z.strictObject({obligation_id:uuid,reason})).default([])} | Verification result with credits reassessed | [L84](../../apps/api/src/evidence.ts#L84) |
| POST /api/v1/certificates/:id/reject | {expectedVersion:version,reason,checks:checklist.optional(),mappings:z.array(z.strictObject({obligation_id:uuid,reason})).default([])} | Rejection and reassessed recognition | [L84](../../apps/api/src/evidence.ts#L84) |

### imports

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| GET /api/v1/imports | — | Import batches | [L124](../../apps/api/src/imports.ts#L124) |
| POST /api/v1/imports | multipart file; query kind = departments, roster, teaching or appointments | Existing or newly validated batch | [L155](../../apps/api/src/imports.ts#L155) |
| GET /api/v1/imports/:id/errors/export | Path parameters | Attachment import-errors.csv (file row and error) | [L143](../../apps/api/src/imports.ts#L143) |
| GET /api/v1/imports/:id | Path parameters | Batch + stored rows and history | [L153](../../apps/api/src/imports.ts#L153) |
| GET /api/v1/imports/:id/preview | Path parameters | Batch preview, row errors and obligation impact | [L153](../../apps/api/src/imports.ts#L153) |
| GET /api/v1/imports/:id/results | Path parameters | Batch results and history | [L153](../../apps/api/src/imports.ts#L153) |
| POST /api/v1/imports/:id/validate | {expectedVersion:version} | Revalidated batch | [L155](../../apps/api/src/imports.ts#L155) |
| POST /api/v1/imports/:id/commit | {expectedVersion:version} | Committed batch or recorded conflict | [L162](../../apps/api/src/imports.ts#L162) |

### institution

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| GET /api/v1/departments | — | Departments | [L19](../../apps/api/src/institution.ts#L19) |
| GET /api/v1/departments/:id | Path parameters | Department | [L23](../../apps/api/src/institution.ts#L23) |
| GET /api/v1/subjects | — | Canonical subjects | [L19](../../apps/api/src/institution.ts#L19) |
| GET /api/v1/subjects/:id | Path parameters | Subject | [L23](../../apps/api/src/institution.ts#L23) |
| GET /api/v1/academic-years | — | Academic years | [L19](../../apps/api/src/institution.ts#L19) |
| GET /api/v1/academic-years/:id | Path parameters | Academic year | [L23](../../apps/api/src/institution.ts#L23) |
| GET /api/v1/staff | — | Staff records | [L57](../../apps/api/src/institution.ts#L57) |
| GET /api/v1/staff/:id | Path parameters | Staff identity and version | [L23](../../apps/api/src/institution.ts#L23) |
| GET /api/v1/teaching-assignments | — | Joined teaching allocations | [L19](../../apps/api/src/institution.ts#L19) |
| GET /api/v1/teaching-assignments/:id | Path parameters | Allocation detail | [L23](../../apps/api/src/institution.ts#L23) |
| GET /api/v1/appointments | — | Appointment list | [L19](../../apps/api/src/institution.ts#L19) |
| GET /api/v1/appointments/:id | Path parameters | Appointment detail | [L23](../../apps/api/src/institution.ts#L23) |
| GET /api/v1/delegations | — | Delegation list | [L19](../../apps/api/src/institution.ts#L19) |
| GET /api/v1/delegations/:id | Path parameters | Delegation detail | [L23](../../apps/api/src/institution.ts#L23) |
| POST /api/v1/departments | {code:reason.max(40),name:reason.max(200)} | Created department | [L25](../../apps/api/src/institution.ts#L25) |
| PATCH /api/v1/departments/:id | {name:reason,archived:z.boolean(),expectedVersion:version,reason} | Updated department | [L31](../../apps/api/src/institution.ts#L31) |
| POST /api/v1/subjects | {code:reason.max(40),name:reason.max(200)} | Created subject | [L25](../../apps/api/src/institution.ts#L25) |
| PATCH /api/v1/subjects/:id | {name:reason,archived:z.boolean(),expectedVersion:version,reason} | Updated subject | [L31](../../apps/api/src/institution.ts#L31) |
| POST /api/v1/academic-years | {startDate:date,bufferMonths:z.number().int().nonnegative(),reason} | Created academic year | [L39](../../apps/api/src/institution.ts#L39) |
| PATCH /api/v1/academic-years/:id/configuration | {bufferMonths:z.number().int().nonnegative(),expectedVersion:version,reason} | Updated planned buffer | [L44](../../apps/api/src/institution.ts#L44) |
| POST /api/v1/academic-years/:id/activate | {expectedVersion:version,reason} | Authorized academic year | [L51](../../apps/api/src/institution.ts#L51) |
| POST /api/v1/staff | rosterEntry; employeeId, name, email, designation, departmentId, joiningDate, source, role | Provisioned staff | [L56](../../apps/api/src/institution.ts#L56) |
| GET /api/v1/staff/:id/employment | Path parameters | Employment periods including active flag | [L57](../../apps/api/src/institution.ts#L57) |
| POST /api/v1/teaching-assignments | {staffId:uuid,subjectId:uuid,academicYearId:uuid,startDate:date,source:reason} | Created teaching allocation | [L58](../../apps/api/src/institution.ts#L58) |
| POST /api/v1/teaching-assignments/:id/correct | {expectedVersion:version,subjectId:uuid.optional(),startDate:date.optional(),endDate:date.nullable(),source:reason} | Corrected teaching allocation | [L67](../../apps/api/src/institution.ts#L67) |
| POST /api/v1/teaching-assignments/:id/end | {expectedVersion:version,subjectId:uuid.optional(),startDate:date.optional(),endDate:date.nullable(),source:reason} | Closed teaching allocation | [L67](../../apps/api/src/institution.ts#L67) |
| PATCH /api/v1/staff/:id | {expectedVersion:version,name:reason,employeeId:reason.max(80).optional(),designation:reason,officialEmail:z.email().endsWith('@cmrit.ac.in'),reason} | Corrected official staff record | [L73](../../apps/api/src/institution.ts#L73) |
| POST /api/v1/staff/:id/transfers | {departmentId:uuid,effectiveDate:date,source:reason,expectedVersion:version} | Transferred staff record | [L81](../../apps/api/src/institution.ts#L81) |

### lifecycle

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| PATCH /api/v1/employment-periods/:id | {expectedVersion:version,joiningDate:date,separationDate:date.nullable(),source:reason} | Corrected employment period | [L6](../../apps/api/src/lifecycle.ts#L6) |
| POST /api/v1/staff/:id/appointments | {role:z.enum(['ADMIN','PRINCIPAL','HOD','DRC_HEAD','FACULTY']),departmentId:uuid.nullable(),startDate:date,endDate:date.nullable(),source:reason} | Official appointment | [L11](../../apps/api/src/lifecycle.ts#L11) |
| POST /api/v1/delegations | {appointmentId:uuid,delegateId:uuid,startDate:date,endDate:date,actions:z.array(z.enum(['APPLICATION','CERTIFICATE','EXTENSION','QUOTA','CORRECTION','SEPARATION'])).min(1),reason} | Acting delegation | [L15](../../apps/api/src/lifecycle.ts#L15) |
| POST /api/v1/appointments/:id/revoke | {reason} | Ended appointment | [L20](../../apps/api/src/lifecycle.ts#L20) |
| POST /api/v1/delegations/:id/revoke | {reason} | Revoked delegation | [L20](../../apps/api/src/lifecycle.ts#L20) |
| POST /api/v1/staff/:id/separation | {effectiveDate:date,expectedVersion:version,reason} | Separated staff record | [L30](../../apps/api/src/lifecycle.ts#L30) |
| POST /api/v1/staff/:id/employment | {joiningDate:date,source:reason,departmentId:uuid} | New employment period | [L31](../../apps/api/src/lifecycle.ts#L31) |
| GET /api/v1/staff/:id/department-history | Path parameters | Department assignments and dates | [L41](../../apps/api/src/lifecycle.ts#L41) |
| GET /api/v1/staff/:id/appointments | Path parameters | Staff appointment history | [L42](../../apps/api/src/lifecycle.ts#L42) |
| PATCH /api/v1/applications/:id/draft | {purpose:reason,shareScores:z.boolean(),emerging:z.boolean(),expectedVersion:version} | Revised draft | [L43](../../apps/api/src/lifecycle.ts#L43) |
| POST /api/v1/applications/:id/withdraw | {reason,expectedVersion:version} | Withdrawal result | [L47](../../apps/api/src/lifecycle.ts#L47) |
| GET /api/v1/applications/:id/participation | Path parameters | Participation or null | [L48](../../apps/api/src/lifecycle.ts#L48) |
| GET /api/v1/applications/:id/deadline | Path parameters | Deadline or null | [L48](../../apps/api/src/lifecycle.ts#L48) |
| GET /api/v1/applications/:id/quota | Path parameters | Origin reservation or null | [L48](../../apps/api/src/lifecycle.ts#L48) |
| POST /api/v1/applications/:id/participation-update | {enrolledOn:date.nullable(),examRegistered:z.boolean(),actualExam:date.nullable(),expectedVersion:version,reason} | Updated participation | [L51](../../apps/api/src/lifecycle.ts#L51) |
| GET /api/v1/withdrawal-reviews | — | Withdrawals, for the DRC Head and HoD, each with its last `decision` | [L59](../../apps/api/src/lifecycle.ts#L59) |
| POST /api/v1/withdrawal-reviews/:id/decision | {release:z.boolean(),commencement:date,expectedVersion:version,reason} | Seat decision. It can be sent again to change it | [L60](../../apps/api/src/lifecycle.ts#L60) |
| PATCH /api/v1/offering-quotas/:id | {newLimit:z.number().int().nonnegative(),expectedVersion:version,reason} | Updated offering quota | [L64](../../apps/api/src/lifecycle.ts#L64) |

### notify

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| PATCH /api/v1/me/preferences | {compactTables:z.boolean(),defaultNptel:z.boolean(),expectedVersion:z.number().int().nonnegative()} | Preferences and version | [L5](../../apps/api/src/notify.ts#L5) |
| GET /api/v1/search | query q | Results with title, category and workspace path | [L14](../../apps/api/src/notify.ts#L14) |

### operations

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| GET /api/v1/admin/operations/status | — | Scheduler, migration and recovery status | [L27](../../apps/api/src/operations.ts#L27) |
| GET /api/v1/admin/operations/work-items | — | Work-item status and attempts | [L31](../../apps/api/src/operations.ts#L31) |
| GET /api/v1/audit | — | Institutional audit events | [L32](../../apps/api/src/operations.ts#L32) |
| GET /api/v1/reports/annual-compliance | Query {year:uuid,department:uuid.optional(),asOf:z.iso.datetime({offset:true}).optional()} | Department metrics and snapshot time | [L34](../../apps/api/src/operations.ts#L34) |
| POST /api/v1/reports/exports | {year:uuid,department:uuid.optional(),asOf:z.iso.datetime({offset:true}).optional()} | {csv: string}; department, year, time and scope are CSV columns | [L34](../../apps/api/src/operations.ts#L34) |
| GET /api/v1/me/profile-details | — | Skills, interests, preferences and version | [L52](../../apps/api/src/operations.ts#L52) |
| PATCH /api/v1/me/profile-details | {interests:z.string().max(2000),skills:z.string().max(2000),expectedVersion:z.number().int().nonnegative()} | Updated profile details | [L53](../../apps/api/src/operations.ts#L53) |
| POST /api/v1/profile-change-requests | {field:z.enum(['name','employee_id','designation','official_email','department','employment','teaching']),newValue:reason,reason,effectiveDate:z.iso.date().optional(),source:reason.optional()} | New official change request | [L61](../../apps/api/src/operations.ts#L61) |
| GET /api/v1/profile-change-requests | — | Own requests, the department's for the DRC Head and HoD, all for Admin | [L72](../../apps/api/src/operations.ts#L72) |
| GET /api/v1/profile-change-requests/:id | Path parameters | Request detail | [L73](../../apps/api/src/operations.ts#L73) |
| GET /api/v1/profile-change-requests/:id/official-changes | Path parameters | Sourced official change history | [L77](../../apps/api/src/operations.ts#L77) |
| POST /api/v1/profile-change-requests/:id/decision | {approve:z.boolean(),reason,expectedVersion:version,appliedEventId:uuid.optional()} | Decided request | [L81](../../apps/api/src/operations.ts#L81) |

### oversight

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| GET /api/v1/oversight/departments | query year | Department metrics | [L12](../../apps/api/src/oversight.ts#L12) |
| GET /api/v1/oversight/faculty | query year, optional department for Principal | Scoped faculty directory | [L17](../../apps/api/src/oversight.ts#L17) |
| GET /api/v1/oversight/faculty/:id | query year, optional department for Principal | Faculty detail with annual, subjects, applications | [L23](../../apps/api/src/oversight.ts#L23) |
| GET /api/v1/reports/quotas | query year, optional department for Principal | Quota report rows | [L36](../../apps/api/src/oversight.ts#L36) |
| GET /api/v1/reports/applications | query year, optional department for Principal | Application report rows | [L40](../../apps/api/src/oversight.ts#L40) |
| GET /api/v1/reports/subject-compliance | query year, optional department for Principal | Subject compliance rows | [L44](../../apps/api/src/oversight.ts#L44) |
| GET /api/v1/reports/risks | query year, optional department for Principal | Risk report rows | [L46](../../apps/api/src/oversight.ts#L46) |
| GET /api/v1/oversight/provisioning | query year | Provisioning report rows | [L51](../../apps/api/src/oversight.ts#L51) |
| GET /api/v1/reports/audit | query limit, optional department for Principal | Scoped audit rows | [L52](../../apps/api/src/oversight.ts#L52) |

### participation-documents

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| POST /api/v1/applications/:id/enrollment-evidence | multipart pdf + metadata { kind, actualDate, expectedVersion, note } | Enrollment document record | [L15](../../apps/api/src/participation-documents.ts#L15) |
| POST /api/v1/applications/:id/exam-evidence | multipart pdf + metadata { kind, actualDate, expectedVersion, note } | Exam document record | [L15](../../apps/api/src/participation-documents.ts#L15) |
| GET /api/v1/applications/:id/participation-documents | Path parameters | Application participation documents | [L45](../../apps/api/src/participation-documents.ts#L45) |
| GET /api/v1/participation-evidence/:id/download | Path parameters | Private participation PDF | [L46](../../apps/api/src/participation-documents.ts#L46) |

### provider

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| POST /api/v1/courses/import-url | {courseUrl:z.url().max(2048)} | Retrieved or existing offering | [L56](../../apps/api/src/provider.ts#L56) |
| POST /api/v1/offerings/:id/refresh | {expectedVersion:z.number().int().positive()} | Updated metadata/identity review outcome | [L76](../../apps/api/src/provider.ts#L76) |

### read-models

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| GET /api/v1/courses/:id | Path parameters | Canonical course | [L14](../../apps/api/src/read-models.ts#L14) |
| GET /api/v1/courses/:id/offerings | Path parameters | Provider offerings | [L15](../../apps/api/src/read-models.ts#L15) |
| GET /api/v1/offerings/:id/metadata-history | Path parameters | Metadata versions | [L16](../../apps/api/src/read-models.ts#L16) |
| GET /api/v1/offerings/:id/eligibility | query year | Eligibility, occupancy, prior attempt and obligation | [L17](../../apps/api/src/read-models.ts#L17) |
| GET /api/v1/me/compliance/annual/:id | Path parameters | Staff annual obligation | [L44](../../apps/api/src/read-models.ts#L44) |
| GET /api/v1/me/compliance/subjects/:id | Path parameters | Staff subject obligation | [L45](../../apps/api/src/read-models.ts#L45) |
| GET /api/v1/departments/:id/compliance/annual | query year | Department annual rows | [L45](../../apps/api/src/read-models.ts#L45) |
| GET /api/v1/departments/:id/compliance/subjects | query year | Department subject rows | [L46](../../apps/api/src/read-models.ts#L46) |
| GET /api/v1/institution/compliance/annual | query year | Institutional annual rows | [L45](../../apps/api/src/read-models.ts#L45) |
| GET /api/v1/institution/compliance/subjects | query year | Institutional subject rows | [L46](../../apps/api/src/read-models.ts#L46) |
| GET /api/v1/me/summary | — | Unread notices and open task counts for the shell | [L61](../../apps/api/src/read-models.ts#L61) |
| GET /api/v1/me/tasks | — | Actor’s review tasks | [L60](../../apps/api/src/read-models.ts#L60) |
| GET /api/v1/applications/:id/teaching-context | Path parameters | Applicant subject context | [L62](../../apps/api/src/read-models.ts#L62) |
| GET /api/v1/applications/:id/evidence | Path parameters | Application evidence summary | [L65](../../apps/api/src/read-models.ts#L65) |
| GET /api/v1/applications/:id/deadline-history | Path parameters | Deadline history | [L66](../../apps/api/src/read-models.ts#L66) |
| GET /api/v1/offering-quotas/:id | Path parameters | Offering quota detail | [L67](../../apps/api/src/read-models.ts#L67) |
| GET /api/v1/offering-quotas/:id/history | Path parameters | Quota history | [L69](../../apps/api/src/read-models.ts#L69) |
| GET /api/v1/offering-quotas/:id/reservations | Path parameters | Reservation history | [L69](../../apps/api/src/read-models.ts#L69) |
| POST /api/v1/offering-quotas/:id/reconcile | {expectedVersion:version,reason} | Reconciled quota | [L74](../../apps/api/src/read-models.ts#L74) |
| GET /api/v1/department-decisions | query year | Departmental application decisions | [L85](../../apps/api/src/read-models.ts#L85) |
| POST /api/v1/notifications/read-all | — | Count read | [L89](../../apps/api/src/read-models.ts#L89) |
| GET /api/v1/notifications/:id | Path parameters | Recipient notification | [L90](../../apps/api/src/read-models.ts#L90) |
| GET /api/v1/admin/identity-links | — | Roster and Google binding state | [L91](../../apps/api/src/read-models.ts#L91) |
| GET /api/v1/admin/identity-links/:id | Path parameters | Scoped individual binding details | [L92](../../apps/api/src/read-models.ts#L92) |
| POST /api/v1/admin/identity-links/:id/reset | {reason:z.string().trim().min(1),expectedVersion:z.number().int().positive()} | Staff ID and new version after binding reset | [L99](../../apps/api/src/read-models.ts#L99) |

### review

| Method and route | Input | Success payload | Handler |
|---|---|---|---|
| GET /api/v1/certificates/:id/subject-mappings | Path parameters | Reviewed subject mapping rows | [L15](../../apps/api/src/review.ts#L15) |
| POST /api/v1/certificates/:id/subject-mappings | {obligationId:uuid,active:z.boolean(),reason,expectedVersion:version} | Revised mapping | [L20](../../apps/api/src/review.ts#L20) |
| POST /api/v1/certificates/:id/correct | {fileId:uuid.optional(),holder:reason,title:reason,score:z.number().min(0).max(100).multipleOf(0.01),classification:z.enum(['PASS','ELITE','ELITE_SILVER','ELITE_GOLD']),verificationUrl:z.url(),actualExam:date,issuedOn:date,reason,expectedVersion:version, checks:z.strictObject({authenticity:z.literal(true),name:z.literal(true),course:z.literal(true),score:z.literal(true),classification:z.literal(true),timeliness:z.literal(true),scoreSharing:z.enum(['CONFIRMED','ISSUE','UNAVAILABLE'])}),mappings:z.array(z.strictObject({obligation_id:uuid,reason}))} | Versioned certificate correction | [L24](../../apps/api/src/review.ts#L24) |
| GET /api/v1/prior-outcome-reviews | — | Own claims, and the department's for the DRC Head and HoD | [L39](../../apps/api/src/review.ts#L39) |
| POST /api/v1/prior-outcome-reviews | {canonicalId:uuid,applicationId:uuid.nullable(),claim:reason,source:reason} | New prior outcome claim | [L40](../../apps/api/src/review.ts#L40) |
| POST /api/v1/prior-outcome-reviews/:id/decision | {outcome:z.enum(['VERIFIED_FAILURE','VERIFIED_UNCERTIFIED','VERIFIED_CERTIFICATE','REJECTED']),reason,expectedVersion:version,officialVerificationUrl:z.url().optional()} | Decided prior outcome | [L47](../../apps/api/src/review.ts#L47) |
| GET /api/v1/integrity-reviews | — | Repeated courses, for the DRC Head and HoD | [L65](../../apps/api/src/review.ts#L65) |
| POST /api/v1/integrity-reviews/:id/decision | {uphold:z.boolean(),reason,expectedVersion:version} | Resolved integrity review | [L66](../../apps/api/src/review.ts#L66) |
| GET /api/v1/separation-cases | — | Seats of people who left, for the DRC Head and HoD | [L70](../../apps/api/src/review.ts#L70) |
| POST /api/v1/separation-cases/:id/decision | {release:z.boolean(),reason,expectedVersion:version} | Resolved separation case | [L71](../../apps/api/src/review.ts#L71) |
## Health, access and field details

| Method and route | Input | Success or failure body |
|---|---|---|
| GET /health/live | None | 200 with status live |
| GET /health/ready | None | 200 with status ready, or 503 with status migration-required or database-unavailable |

The two health checks and the institutional Google redirects are public. GET /openapi.json exposes the registered contract inventory. All 158 /api/v1 methods require an active institutional session. A signed-in Faculty user cannot acquire Admin access by choosing an Admin URL.

- **Administration.** The institution registrar's department, subject, academic-year, staff, teaching, appointment and delegation lists/details check requireAdmin. Current Admin authority is required for import preview/validate/commit and setup operations. Selected employment and identity changes enforce independent actor restrictions. The initial Admin bootstrap is a guarded CLI operation.
- **Participant and department.** Personal reads use actor.id. Applications, evidence, corrections and departmental tasks use record ownership or authorized scope, historical access where applicable and review_permissions/case_access. Stage transitions and quota updates verify the applicable role or delegation at the decision date. An appointment title alone cannot authorize every decision. The applicant cannot approve their own case.
- **Oversight.** Principal can scope reports using a department UUID; a HoD/DRC report uses the current appointed department. The faculty-detail payload includes id, employee_id, name, designation, department, department_id, annual, subjects and applications. Historical roster membership does not expose activities outside allowed scope. Exports use the original year, optional department and optional ISO asOf. A successful export serializes as `{"data":{"csv":"…"}}`.
- **Files.** Certificate upload takes one multipart pdf and one metadata JSON field. classification is PASS, ELITE, ELITE_SILVER or ELITE_GOLD. The owner replaces an unverified certificate before the deadline by adding replaces, the certificate version being replaced, and a reason. The correction file list reports deadlinePassed and marks each file timely or late. A verify request requires checks with authenticity, name, course, score, classification and timeliness booleans plus scoreSharing (CONFIRMED, ISSUE or UNAVAILABLE). Each explicit subject mapping requires an obligation_id and reason. The service also enforces the institutional conditions on these values. Participation evidence similarly takes pdf and metadata, with kind ENROLLMENT, EXAM_REGISTRATION, ACTUAL_EXAM or RESCHEDULE, actualDate, expectedVersion and note. The correction upload instead takes pdf and reason. A private download returns binary PDF after a fresh authorization check.
- **Example identity response fields.** GET /api/v1/me returns data with id, name, employee_id, designation, official_email, csrf, employment_id, department_id, department, review_permissions and roles. Treat csrf and all session material as secret. The department list sample above represents only an authorized empty list.
- **Wording.** `messages.ts` turns known database constraint and rule failures into the sentence shown to the user. A write that breaks a rule names the field or record to correct. Unexpected failures keep the generic message and a request ID.
- **Import previews.** Preview and commit send the whole file to `apply_import_rows` in one database call. Each row reports its own outcome and problem.
