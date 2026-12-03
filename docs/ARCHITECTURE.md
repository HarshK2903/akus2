# ARCHITECTURE

React → typed HTTP client → Fastify authentication/authorization → application services → domain policy/repositories → PostgreSQL transaction coordinator. Integrations: Google OIDC, NPTEL/SWAYAM, official certificate links. Infrastructure: private evidence, lightweight durable scheduler, notifications, backup/recovery, structured logging. Domains: institutional core (staff, employment, department, AY, teaching, roles), auth (external identities, sessions), course registry (canonical/offering/version), quota (policy/pool/reservation/revisions), applications (draft/review/decisions), participation (external enrollment/exam/outcome), certificates (PDF/link/version/review), deadlines/extensions, compliance (annual/subject/credits), reports/audit, imports/corrections and infrastructure. Route handlers authenticate/validate/establish context/invoke service; service coordinates business rules/transaction/audit; repository parameterized persistence in caller transaction; no giant handlers, circular domain dependencies or uncontrolled cross-domain writes. PostgreSQL sufficient for sessions, jobs, locks, idempotency, outbox, notifications; small connection pool.

Recommended repository:
```
AGENTS.md README.md package.json package-lock.json tsconfig.base.json eslint.config.js .env.example .gitignore .node-version
apps/web/src/{app/{router,providers,layouts,guards},features/{auth,home,faculty,nptel,drc,hod,principal,admin,compliance,certificates,extensions,notifications,settings,technical-talks,external-events},components/{ui,navigation,forms,tables,charts,feedback,evidence},lib/{api,dates,validation,permissions},hooks,styles,main.tsx}
apps/api/src/{app.ts,server.ts,config,plugins,middleware,modules/{auth,identity,employment,departments,academic-years,teaching,authority,imports,courses,quotas,applications,participation,certificates,deadlines,extensions,compliance,reports,notifications,corrections,audit},infrastructure/{database,evidence-storage,google,swayam,scheduler,logging,security},shared}
packages/{contracts,domain-types,configuration}
database/{migrations,reference-data,queries,test-fixtures}
scripts/{setup,database,bootstrap-admin,backup,restore,resume}
tests/{unit,integration,concurrency,security,contracts,e2e}
docs/ .agent/
```
Module files as appropriate: routes, schemas, service, repository, policy, types, errors, tests. Avoid empty structure for its own sake. Shared typed contracts, clear naming, exact lockfile, strict lint/typecheck.
