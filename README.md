# Automated Knowledge Upgrade System

AKUS manages CMRIT faculty NPTEL participation, departmental approvals and quotas, certificate evidence, annual completion and teaching-subject Silver obligations. The TypeScript application uses React, Fastify and one PostgreSQL schema. Institutional records are entered by an authorized Admin.

**Release status — NO-GO.** The workspace contains application source and tested PostgreSQL workflows. Consult the current checkpoint for the exact build, integration and acceptance results. [Current state](docs/CURRENT_STATE.md) · [Test results](docs/TEST_RESULTS.md) · [Outstanding work](docs/KNOWN_ISSUES.md)

## Native development

Use Node 24, npm and PostgreSQL with its client utilities and the btree_gist extension. A running ClamAV daemon and clamdscan are required for private PDF uploads. Read the operational instructions before connecting to a hosted database. [Operations runbook](docs/OPERATIONS_RUNBOOK.md)

The workspace currently has no resolved npm lockfile. On the dependency-enabled development host, run npm install once, review the resolved packages, run the build and retain the resulting package-lock.json. Subsequent installations use npm ci. A partial cached installation can exercise individual components. The full application needs the dependencies of both workspaces.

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
