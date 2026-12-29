# Architecture and transaction boundaries

One native Node 24 process serves a React SPA and Fastify HTTP API. The backend uses a bounded node-postgres pool and one AKUS schema. PostgreSQL implements most consistency-critical transitions in versioned SQL. The browser supplies a requested action, record version and session CSRF value. The server derives the actor and applicable authority for the transaction. Direct SQL keeps the locks, temporal predicates and historical writes inspectable. This matches the master’s five-concurrent-user target and the operator’s native-host requirements. [Master §§2,7,25,29](../MASTER_SPECIFICATION.md) · [Decision record](05_ARCHITECTURAL_DECISIONS.md)

```mermaid
flowchart LR
 B[React Router workspace] -->|same origin JSON or multipart| API[Fastify buildApp]
 B -->|institutional login| O[Google OIDC]
 O -->|callback| API
 API -->|provider metadata| N[NPTEL and SWAYAM]
 API -->|pg pool| DB[(PostgreSQL AKUS schema)]
 API -->|private PDFs| F[Private evidence directory]
 API -->|native scanner| C[ClamAV]
 J[Native scheduler in API process] -->|claim and reconcile| DB
 J -->|refresh due metadata| N
 DB -->|scoped read models| API
 R[Native backup and restore utilities] --> DB
 R --> F
```

**Assembly.** The root npm workspace includes apps/api, apps/web and packages/policy. Web entry.tsx mounts the query client and router. app/App.tsx selects the public pages or the signed-in shell. app/routes.tsx lists every address, and app/sitemap.ts is the one source for the menu, breadcrumbs, quick find and the page list in Help. lib/workspace.ts and components/action.tsx own reads and mutations. Screens live in features, shared parts in components and the design in styles. Fastify’s buildApp registers cookies, rate limiting for named routes, multipart limits, request IDs, headers, errors, auth, domain modules and built assets. Vite’s local proxy reproduces same-origin access in development. The installed user service runs the compiled API with its private configuration. [Module guide](03_CODEBASE_GUIDE.md)

```mermaid
sequenceDiagram
 participant F as Faculty browser
 participant A as Fastify
 participant P as PostgreSQL
 F->>A: Submit draft with expectedVersion and idempotency key
 A->>P: Begin serializable transaction and resolve current actor
 A->>P: Claim staff + operation + key
 A->>P: submit_application validates eligibility and locks capacity
 P->>P: Hold origin seat, set stage, create review task and history
 A->>P: Store replay result and commit
 A-->>F: Updated application
 F->>A: Refetch authorized detail, quota and timeline
```

Concurrent attempts for the final seat serialize against the quota record. An application, a certificate, an extension and each special case have one first-successful decision by the DRC Head or the HoD (migration 031). The trigger inform_other_reviewer on audit_events tells the other one and closes their open notice. A repeated HTTP mutation can replay its stored result only for matching payload and authority. Record-version checks handle stale browser state. The shared transaction utility releases the client before bounded retry for serialization failures. See routes.ts, database.ts and migrations 003, 004, 010, 014 and 016 onward. [Schema and routine index](07_DATABASE.md)

**External work.** A provider fetch occurs outside a critical write lock, followed by a version-checked write. A file intake validates metadata, stages private bytes, runs the scanner, then registers the file in the database. Cleanup checks commit outcome before discarding a possibly referenced file. Certificate authenticity, holder, grade and relevance are reviewer decisions. In-app notifications are persisted and delivered through database-backed work. Server-side date and authority checks apply even if the scheduler was offline. Reporting reads current views or retained snapshots as permitted. A consistent logical backup uses an exported PostgreSQL snapshot with matching file sizes and hashes. [Runbook](../OPERATIONS_RUNBOOK.md)

**Scaling considerations (engineering assessment).** The current design favors transactional consistency and a single local operator. A wrapped list may materialize all matching SQL rows before JS pagination; the client can fetch all pages for local sort/search. Reporting joins and snapshots, provider response times and private PDF/backup disk capacity are the first paths to measure as data grows. Running multiple API workers also means multiple schedulers and coordination for private bytes. Revisit only with measured demand and a deployment/recovery design that preserves current behavior. [Known limitations](12_TECHNICAL_DEBT.md)
## Locked toolchain

The following versions come from the root lockfile at the handoff revision. The manifests declare compatible ranges. Imports and usage are indexed in [03](03_CODEBASE_GUIDE.md).

| Workspace / purpose | Direct dependencies at this revision |
|---|---|
| API | `@fastify/cookie@11.1.5`, `@fastify/multipart@9.4.0`, `@fastify/rate-limit@10.3.0`, `@fastify/static@11.0.0`, `csv-parse@7.0.3`, `fastify@5.12.8`, `openid-client@6.9.1`, `pg@8.23.1`, `yauzl@3.4.0`, `zod@4.6.7`, `xlsx@0.20.3`, `@types/yauzl@2.10.3` |
| Web | `@tanstack/react-query@5.108.4`, `lucide-react@0.544.0`, `react@19.3.1`, `react-dom@19.3.1`, `react-hook-form@7.92.0`, `react-router@7.18.7`, `tailwindcss@3.4.19` |
| Build, types and tests | `@axe-core/playwright@4.14.1`, `@playwright/test@1.65.2`, `@testing-library/react@16.3.3`, `@types/node@24.19.4`, `@types/pg@8.23.1`, `@types/react@19.3.3`, `@types/react-dom@19.3.0`, `axe-core@4.14.1`, `eslint@9.39.5`, `eslint-plugin-react-hooks@7.1.1`, `jsdom@26.1.0`, `typescript@5.9.3`, `typescript-eslint@8.74.0`, `vite@7.3.8`, `vitest@4.1.12` |

The API uses openid-client for the Google authorization flow, pg for explicit PostgreSQL transactions and Zod for input boundaries. CSV uses csv-parse. XLSX uses the pinned SheetJS distribution and yauzl to inspect the archive before parsing it. React Router owns the page URL, TanStack Query caches reads and invalidates them after writes, and React Hook Form manages form state. Vite emits the static bundle served by the same Fastify process as the API. These are observed roles in the code. The record does not contain a formal comparison for every library.
