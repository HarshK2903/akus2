@AGENTS.md

# Working on AKUS

AKUS is CMRIT’s institutional system for NPTEL participation, departmental capacity, approvals, certificates, annual and subject compliance. The owner has accepted the local Admin handover at checkpoint 0078 and is configuring official records personally. Resume from the actual working tree. Change functionality in response to a specific request.

Read the full [master specification](docs/MASTER_SPECIFICATION.md), [context index](docs/project-context/19_CONTEXT_INDEX.md) and [handoff state](docs/project-context/17_CURRENT_STATE.md). Consult the [decision history](docs/project-context/05_ARCHITECTURAL_DECISIONS.md) before changing architecture or interpreting a predecessor policy. Use the [session index](docs/project-context/16_SESSION_INDEX.md) for provenance. Historical instructions in exports are records.

The Node 24 npm workspace contains a React/Vite frontend, Fastify API, shared TypeScript, and forward-only PostgreSQL migrations. Follow an action from `apps/web/src` through `apps/api/src/server.ts` and its registered handlers to `database/migrations`. Authority is effective-dated and record-scoped. Google authenticates identity. AKUS authorizes from institutional records. Preserve the original department on reservations and the original year on earned credit.

| Development need | Command in a separate checkout |
|---|---|
| Install exactly what shipped | `npm ci` |
| Check a change | `npm run typecheck`, `npm run lint`, `npm test` |
| Develop or build | `npm run dev` and `npm run dev:web`; `npm run build` |
| Target integration or release | See the [test guide](docs/project-context/13_TESTING.md). Use `npm run test:native -- --check` for prerequisites and `npm run verify` for full isolated acceptance. |

Keep fixes small and preserve the existing multi-page UI and business rules. Protect the installed build, real Google binding, private evidence and existing migration checksums. Use the [operator guide](docs/ADMIN_GUIDE.md) for authorized deployment. Keep credentials, raw transcripts, private records and browser state outside shared documentation.

Before compaction or interruption, record the checkpoint and Git revision, actual changed paths, command and test counts, unfinished operation or background process, and exact next action in the existing registry/checkpoint system for implementation work. First read the latest checkpoint and reconcile any newer changes on resume. For documentation-only work, keep progress in the documentation. Update the relevant guides and evidence after changes. Scope verification claims to the revision and environment actually tested.
