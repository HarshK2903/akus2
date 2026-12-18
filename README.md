# Automated Knowledge Upgrade System

AKUS manages CMRIT faculty NPTEL participation, departmental approvals and quotas, certificate evidence, annual completion and teaching-subject Silver obligations. The TypeScript application uses React, Fastify and one PostgreSQL schema. Institutional records are entered by an authorized Admin.

**The live Admin portal is available for institutional setup.** The authorized System Administrator signed in through institutional Google and the live database confirmed the binding and effective appointment. Open [Administration](http://localhost:3000/admin/overview) or the [setup checklist](http://localhost:3000/admin/setup/checklist) on the approved machine. Wider rollout awaits the official roster, allocations, appointments, quotas and account-holder acceptance. Start with the [operator commands](docs/OPERATIONS_RUNBOOK.md#first-institutional-startup), [installation checkpoint](docs/CURRENT_STATE.md) and [release decision](docs/RELEASE_CHECKLIST.md).

[Admin and operator guide](docs/ADMIN_GUIDE.md)

## Native development

Use Node 24, npm and PostgreSQL with its client utilities and the btree_gist extension. A running ClamAV daemon and clamdscan are required for private PDF uploads. Read the operational instructions before connecting to a hosted database. [Operations runbook](docs/OPERATIONS_RUNBOOK.md)

The tracked root lockfile pins both workspaces. Use `npm ci`, then `npm run build` to typecheck the workspace, emit the API and build the React frontend. With private configuration and a migrated database, `npm run start:built` serves both on the configured origin. Run `npm run verify` for the complete native release suite with Chromium, PostgreSQL, ClamAV and live provider access. It creates and removes disposable data.

```sh
npm run resume:status
npm test
npm run test:integration
npm run db:check
npm run db:status
npm run build
npm start
```

The database commands use private DATABASE_URL configuration. Starting the service requires an initialized database. For first-time migration, bootstrap, OAuth setup, backup and recovery, follow the runbook.

## Source and continuity

- apps/api/src contains the HTTP service, Google OIDC, evidence storage, authorized institutional workflows and scheduler.
- apps/web/src contains the institutional and personal workspaces.
- database/migrations contains numbered transaction-safe SQL upgrades. packages/policy contains shared normalization, URL and export rules.
- tests contains native policy, isolated PostgreSQL, concurrent-client and browser checks. The test fixtures are limited to disposable databases.
- .agent and docs/checkpoints retain the task registry, release status and exact next action. The authoritative requirements are in [the master specification](docs/MASTER_SPECIFICATION.md).
