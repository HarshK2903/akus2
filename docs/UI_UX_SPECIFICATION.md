# UI UX SPECIFICATION

**As built, checkpoint 0082.** On 26 December 2026 the owner rejected the earlier interface and asked for a complete redesign with full liberty. The points below replace the matching visual choices in the original text that follows. The page list, access rules, required states, widths and accessibility target are unchanged.

| Original | As built |
|---|---|
| Navy header, light sidebar | White top bar, navy sidebar. The sidebar lists every page a person can open, in named groups with waiting counts. |
| Horizontal NPTEL tabs | Removed. Each page has its own menu entry. Tabs appear only inside one record, such as a course or a staff member. |
| Home, NPTEL, Technical Talks and so on as top-level entries | Home and My tasks first, then My NPTEL courses, Department office, Special cases, Department records, Institution or Administration, by role. Technical Talks and External Events stay placeholders, listed on the Help page under Coming later. |
| Page descriptions only | A course shows its stages (seven at checkpoint 0082, six since one approval is enough), who acts at each, and one next step. Applications and imports are numbered steps. |
| Browser confirmation boxes | In-page dialogs that name the consequence. |
| Header search | Ctrl K finds pages, courses and people. |
| Help and rules | How AKUS works shows the whole process, a guide for each role, common questions, the terms and every page. |

**Opened records and staff, checkpoint 0086.** On 30 December 2026 the owner said the pages behind the lists were very bad and that staff should be arranged by department.

| Place | As built |
|---|---|
| Any opened record | One head: picture, title, status, person, key facts and progress. Then the person's own words, what AKUS already checked, and the decision or its result beside them. History comes last. |
| On a phone | A **Decide** button at the top goes to the decision. Progress is one row of dots with the current step in words. |
| A decision | Each answer says what it does. The button carries the chosen answer. The page says that one decision is enough and who is informed. |
| Certificate | Both documents first, then six points with the certificate and the record side by side. A difference in writing is pointed out. |
| Staff directory | Departments first, with their HoD and DRC Head or “Not appointed”. A department shows HoD, DRC Head, then faculty by title. Search covers the whole college. |
| Lists of people | Role appointments, teaching, Google accounts and the Principal's lists have the departments beside them. Forms list people under their department. |

Colors, type and spacing are defined in `apps/web/src/styles/tokens.css`. Inter is served by AKUS.

## Original specification

Professional calm academic institutional application, not generic AI/vibe-coded demo, excessive gradients, giant single-page forms, oversized cards or decorative metrics. Light surfaces, deep navy header, subtle varied contextual palettes. Reference screenshot bundled if available; use as structural inspiration, not pixel-perfect requirement. Shared 64px desktop header: top-left hamburger, AKUS brand, AY selector right, notification bell and account menu. Left sliding collapsible sidebar 260–280px with name/designation/department/avatar or initials and role-aware navigation: Home, NPTEL, Technical Talks, External Events, Notifications, Settings, Help & Support; reviewer/department/admin workspaces clearly separate from personal. Close sidebar to expand content. On mobile drawer overlay traps focus/restores focus, no background keyboard focus. Breadcrumbs, page title, horizontal NPTEL route navigation Overview | Explore | Applications | Compliance | History. Major clicks navigate to distinct addressable pages with browser history and deep links, do not consolidate into giant dashboard. Short confirmations/preferences may use dialogs; complex workflows dedicated pages.

Tokens: header #162C47, canvas #F7F9FC, white surface #FFFFFF, sidebar #EDF2F8, subtle #F3F6FA, selected #D8E5F7, action #1D4ED8 hover #1E40AF, strong #111827, body #243247, secondary #536176, border #DCE3EC, focus #2563EB. Approved #065F46 on #ECFDF5; pending #92400E on #FFFBEB; rejected #991B1B on #FEF2F2; info #1E40AF on #EFF6FF; disabled accessible muted on #F1F4F8. Blue apps, green compliance, lavender activity, amber deadlines, slate history. Status not color alone. Inter or licensed/system sans; H1 28–32, section 20–24, subsection 16–18, body 14–16, table metadata 12–14, captions 12–13px. Base spacing 4px; desktop padding 24–32, mobile 16, content gaps 16–24, rows 44–48, controls ~40 and touch 44, cards 8–12 radius, buttons 6–8. Restrained borders/shadows, not cards everywhere. Functional transitions 150–250ms reduced-motion respected.

Buttons: loading prevents duplicate clicks, no success until server commit, disabled reason, destructive confirmation. Tables search/filter/sort/paginate, row details, keyboard, accessible headings/overflow. Forms labels/errors/required/drafts/unsaved warning/focus. Timelines show historical actor role/department/timestamp/reason. Notifications unread/list/detail/deep link. All pages meaningful loading, empty, error, success, disabled, unauthorized, missing, stale, offline/provider unavailable, expired and concurrent-conflict states. Empty data should stay empty (“No applications for 2026–2027. Explore eligible NPTEL courses…”). 1440/1024/768/390 responsive; no hidden essential mobile actions. WCAG 2.2 AA target: landmarks, heading hierarchy, keyboard focus, contrast, dialog/drawer focus, screen reader announcements, field errors, semantic tables, reduced motion, meaningful controls, zoom/reflow. Real data only.

Implement distinct pages below; use reusable components and appropriate route naming without arbitrary consolidation. Every listed action works or is disabled with real reason. All routes server-authorized. Public `/login` (branding, institutional Google sign-in only), `/auth/processing`, `/access-denied`, `/not-provisioned`, `/service-unavailable`, `/404`.

Shared `/app/`: `home`, `tasks`, `notifications`, `notifications/:id`, `search`, `settings`, `settings/profile`, `settings/skills`, `settings/preferences`, `settings/requests`, `settings/requests/new`, `settings/requests/:id`, `help`, `help/policies`.

Faculty `/app/nptel/`:
```
overview
explore
explore/import
courses/:id
offerings/:id
applications
applications/drafts
applications/new
applications/:id/eligibility
applications/:id/evidence-entry
applications/:id/review-submit
applications/:id
applications/:id/timeline
applications/:id/quota
applications/:id/evidence
active-courses
active-courses/:id
active-courses/:id/enrollment
active-courses/:id/exam
active-courses/:id/certificate-upload
certificates
certificates/:id
certificates/:id/history
extensions
extensions/new/:applicationId
extensions/:id
compliance
compliance/annual
compliance/annual/:yearId
compliance/subjects
compliance/subjects/:id
prior-attempts
prior-attempts/:id
history
history/:yearId
```
Overview: selected AY, annual progress, subject Silver, active courses, pending approvals, examinations, certificate deadlines, extension status, notifications, links. Explore search/duration/status/category filters, import, existing course list, course detail title/provider/instructor/duration/description/enrollment/exam/quota/repeat/subjects/apply. Application table: course, offering, duration, submitted date, AY, status/stage/detail, search/status/year/duration/pending grouping. Detail separate timeline, quota, evidence. Active course deadlines/countdowns. Certificate upload/status/history. Compliance progress and subject details, prior attempts and historical years. Settings show official profile and separate editable fields/request flow.

DRC `/drc/`:
```
overview
applications
applications/:id
decisions
faculty
faculty/:id
faculty/:id/applications
faculty/:id/subjects
courses
courses/:id
certificates
certificates/:id
certificates/:id/correction
extensions
extensions/:id
compliance/annual
compliance/subjects
reports
history
```
Departmental dashboard, incoming ordinary applications, review with teaching records/course eligibility/reason, decisions, faculty participation, certificates, extensions, compliance and historical reports; personal faculty workspace distinct.

HoD `/hod/`:
```
overview
applications
applications/:id
direct-applications
decisions
quotas
quotas/default
quotas/:id
quotas/:id/edit
quotas/:id/reservations
quotas/:id/history
faculty
faculty/:id
faculty/:id/applications
faculty/:id/compliance
courses
courses/:id
certificates
certificates/:id
certificates/:id/correction
extensions
extensions/:id
prior-outcomes
prior-outcomes/:id
integrity
integrity/:id
separation-cases
separation-cases/:id
compliance/annual
compliance/subjects
profile-requests
profile-requests/:id
reports
history
```
Review, the DRC Head's own applications, departmental default quota, offering limit utilization/revisions/seat ledger, faculty drilldown, course monitoring, single certificate review/correction, extension decisions, prior outcome verification, rare integrity/separation cases, department report and corrections. Existing personal obligations only if retained from eligible role.

Principal `/principal/`:
```
overview
departments
departments/:id
faculty/:id
applications
applications/:id
quotas
quotas/:id
certificates
compliance/annual
compliance/subjects
risks
provisioning
reports
reports/history
audit
```
Real eligible faculty counts, annual/Silver rates, pending applications, expiry, quota utilization, certificate queue, risks; compare department and drill down; no blanket write.

Admin `/admin/`:
```
overview
setup/checklist
staff
staff/new
staff/:id
staff/:id/edit
staff/:id/employment
staff/:id/departments
staff/:id/transfer
staff/:id/appointments
staff/:id/teaching
staff/:id/provisioning
staff/:id/audit
departments
departments/new
departments/:id
departments/:id/edit
academic-years
academic-years/new
academic-years/:id
academic-years/:id/configuration
subjects
subjects/new
subjects/:id
teaching-assignments
teaching-assignments/new
teaching-assignments/:id
appointments
appointments/new
appointments/:id
delegations
delegations/new
imports
imports/new
imports/:id/preview
imports/:id/results
profile-requests
profile-requests/:id
identity-links
identity-links/:id
providers
providers/offerings/:id/history
notifications
operations
operations/jobs
operations/reconciliation
audit
settings
```
Detailed institutional control centre including imports preview/commit/errors, full faculty history, authority changes, data provenance, configuration, operational status. No unrestricted academic decisions.

Future `/app/technical-talks` and `/app/external-events`: reserved future module landing pages only, clearly labeled. No fake workflows; only intentional product placeholders.
