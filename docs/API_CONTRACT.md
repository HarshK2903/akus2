# API CONTRACT

Use `/api/v1`, typed validation and OpenAPI. Every endpoint checks authentication, authorization, department/ownership, state, version and transaction. Success `{data:{id,status,version}}`; lists `{data:[],pagination:{page,pageSize,total}}`; safe errors `{error:{code,message,requestId,fieldErrors:{}}}`. HTTP 200 read/update, 201 created, 202 accepted durable work, 204 no body, 400 malformed, 401 login, 403 forbidden, 404 unavailable, 409 duplicate/capacity/state/version conflict, 413 size, 415 type, 422 domain validation, 429 abuse, 502 provider, 503 unavailable. No stack traces/SQL in browser. Idempotency key bound to actor/operation/scope/fingerprint/result, exact retries return same result, changed payload conflict; expectedVersion detects stale mutation. Server supplies actor identity/role, not request body. Use multipart for upload.

Endpoint inventory (prefix /api/v1 except Google routes). Implement each action, add equivalent names where documented:
```
GET /auth/google/start, /auth/google/callback (outside /api/v1)
GET /auth/session, /me, /me/permissions, /me/academic-years
POST /auth/logout
GET|POST /departments, /academic-years, /staff, /subjects, /teaching-assignments, /delegations
GET|PATCH /departments/:id, /staff/:id, /subjects/:id
GET /academic-years/:id, /teaching-assignments/:id
POST /academic-years/:id/activate
GET|POST /staff/:id/employment, /staff/:id/appointments
GET /staff/:id/department-history
POST /staff/:id/transfers, /appointments/:id/revoke, /delegations/:id/revoke
POST /teaching-assignments/:id/correct, /teaching-assignments/:id/end
GET|POST /imports
GET /imports/:id, /imports/:id/preview, /imports/:id/results, /imports/:id/errors/export
POST /imports/:id/validate, /imports/:id/commit
GET /courses, /courses/:id, /courses/:id/offerings, /offerings/:id, /offerings/:id/metadata-history, /offerings/:id/eligibility
POST /courses/import-url, /offerings/:id/refresh
GET|PATCH /departments/:id/quota-policy, /offering-quotas/:id
GET /departments/:id/offering-quotas, /offering-quotas/:id/reservations, /offering-quotas/:id/history
POST /offering-quotas/:id/reconcile
GET /applications, /applications/:id, /applications/:id/timeline, /applications/:id/quota, /applications/:id/evidence
POST /applications/drafts, /applications/:id/submit, /applications/:id/decisions, /applications/:id/withdraw
PATCH /applications/:id/draft
GET /applications/:id/participation, /applications/:id/deadline
POST /applications/:id/enrollment-evidence, /applications/:id/exam-evidence, /applications/:id/participation-update
POST /applications/:id/certificates
GET /certificates, /certificates/:id, /certificates/:id/evidence, /certificates/:id/history
POST /certificates/:id/verify, /certificates/:id/reject, /certificates/:id/correct
GET|POST /certificates/:id/subject-mappings
GET /extensions, /extensions/:id, /applications/:id/deadline-history
POST /applications/:id/extensions, /extensions/:id/decision
GET /me/compliance/annual, /me/compliance/annual/:academicYearId, /me/compliance/subjects, /me/compliance/subjects/:id
GET /departments/:id/compliance/annual, /departments/:id/compliance/subjects
GET /institution/compliance/annual, /institution/compliance/subjects
GET|POST /profile-change-requests, /prior-outcome-reviews
GET /profile-change-requests/:id
POST /profile-change-requests/:id/decision, /prior-outcome-reviews/:id/decision
GET /reports/applications, /reports/quotas, /reports/annual-compliance, /reports/subject-compliance, /reports/risks, /reports/audit
POST /reports/exports
GET /notifications, /audit, /audit/resources/:type/:id
POST /notifications/:id/read, /notifications/read-all
GET /admin/operations/status, /admin/operations/work-items
GET /health/live, /health/ready (outside /api/v1)
```
Import URL body `{courseUrl:"https://onlinecourses.swayam2.ac.in/e-learning/preview/example"}` → canonical/offer IDs, metadata, missing warnings, eligibility and applicable capacity. Quota PATCH `{newLimit:3,reason:"Revised departmental capacity",expectedVersion:4}`. Application decision `{decision:"APPROVE",reason:"Relevant to teaching responsibilities",expectedVersion:2}`; server decides valid stage/role and transition. Certificate verification body records real reviewer checklist and subject mappings. Reports use scoped filters, academic year, pagination, no broad export bypass. Health endpoints reveal no secrets/private records.

List reads accept one-based page and pageSize parameters. The default page size is 50 and the maximum is 200. The returned pagination object gives the page, size and total visible rows; an out-of-range page returns an empty data array. Scoped queries run before the page is selected. The shared browser client follows subsequent pages when a screen needs the full dataset for its search and sort controls. Registered record-creation endpoints use HTTP 201.
