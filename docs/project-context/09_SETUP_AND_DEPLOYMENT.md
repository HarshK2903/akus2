# Native setup and deployment

**Existing installation.** The approved host has a compiled Fastify user service, a ClamAV user service and a signature timer. The operator mounts the workspace volume and uses its user manager. Use the [Admin and operator guide](../ADMIN_GUIDE.md) for the exact service controls, guarded bundle activation, rollback and recovery. Keep the existing Google binding, database and institutional records. Service files under .local/host are host artifacts, separate from Git.

**Separate development checkout.** Install Node 24.x, compatible npm, Bash, native PostgreSQL server/client tools including pg_config, initdb, pg_ctl, psql, pg_dump and pg_restore, and btree_gist. Chromium/Playwright and the scanner tools are needed for the corresponding acceptance phases. The installation record used Node 24.22.1, PostgreSQL 17.2 on the operational provider and a matching-major native restore environment. The runner checks prerequisites. Use the locked root dependency tree. No CI workflow file is tracked in this checkout; npm scripts and the native runner are the recorded release pipeline.

```bash
npm ci
npm run lint
npm run typecheck
npm run build
npm run test:native -- --check
```

With a **dedicated development database** configured privately, inspect `npm run db:check` and `npm run db:status`. For a new approved development target, apply pending migrations with `npm run db:migrate` and recheck status. For hot development run `npm run dev` and `npm run dev:web` in separate shells. Vite serves 127.0.0.1:5173 and proxies /api, /auth/google and /health to localhost:3000. Use a consistent browser-facing OIDC origin. `npm start` runs TS directly; `npm run start:built` runs the emitted API and serves apps/web/dist. Run the full build outside the active installation during acceptance. Use the established host activation steps to switch verified artifacts.

## Runtime configuration

Supply values via a private environment or restricted .env. These are names and purposes only. Decouple operational credentials and disposable test roles. [Configuration template](../../.env.example) · [Runtime pool](../../apps/api/src/database.ts)

| Names | Consumer and meaning |
|---|---|
| DATABASE_URL, DATABASE_SCHEMA, DATABASE_POOL_MAX | Direct PostgreSQL connection, qualified AKUS schema/search path and pool cap. External targets validate TLS. The checked-in runner compares the ordered ledger with migration SHA-256s. |
| APP_HOST, APP_PORT, APP_BASE_URL | Listener and browser-facing origin. Defaults are loopback, 3000 and http://localhost:3000. Origin controls Google redirect and CSRF checks. Use the approved HTTPS origin for LAN operation. |
| GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI | Server-only OIDC web client. Register the exact redirect for the browser origin. The service performs discovery, PKCE, nonce, state and verified hosted-domain checks. |
| COOKIE_SECURE, SESSION_TTL_HOURS | Secure-cookie policy and session lifetime. HTTPS implies secure cookies. Default TTL is eight hours, maximum 168. Use the existing institutional account for genuine acceptance. |
| EVIDENCE_STORAGE_PATH, CLAMDSCAN_CONFIG, MAX_CERTIFICATE_UPLOAD_MB | Private storage, native scanner config and multipart/PDF budget. Uploads fail closed if the scanner or disk is unavailable. |
| MAX_IMPORT_UPLOAD_MB | Import file budget, also subject to multipart/archive and row limits. Use plain single-sheet XLSX or CSV. |
| PROVIDER_TIMEOUT_MS, PROVIDER_MAX_RETRIES | Bounded official metadata fetch. Source defaults to 10,000 ms and one retry, caps retries at two. |
| SCHEDULER_ENABLED, SCHEDULER_INTERVAL_SECONDS | In-process reconciliation tick, started immediately when enabled. Default 60 seconds. Tests can disable it. |
| LOG_LEVEL, BACKUP_PATH | Structured safe service log level and protected backup root. |
| TEST_DATABASE_URL | Explicit isolated DB for recovery/selected acceptance scripts. The restore drill creates a fresh database. |
| PGSSLROOTCERT, native libpq variables | Used by native pg tools/host wrappers where applicable. The acceptance runner resets inherited PG settings before creating its cluster. |
| NODE_ENV, APP_NAME, APP_TIMEZONE, WEB_DEV_PORT, GOOGLE_ALLOWED_DOMAIN, SESSION_SECRET | Names in the template. Do not infer a feature switch from the template. For example the Vite port is specified in vite.config.ts, institutional date in SQL, the authorized Google domain in auth.ts, and session creation uses random opaque tokens. |
| E2E_BASE_URL, AKUS_E2E_*_STATE, AKUS_TEST_DIR, AKUS_E2E_*_CASE(S), AKUS_CORE_GREP | Browser host, isolated role/context artifacts and selected fixtures. scripts/test-native.sh supplies these for the assembled run. The account-holder run uses a different acceptance context. See testing guide. |

## Operations and recovery

- Normal local start: `systemctl --user start akus-clamd.service akus.service`. Status: `systemctl --user is-active akus.service akus-clamd.service akus-freshclam.timer`. Restart/stop the app via the same user manager. Check /health/live then /health/ready. A ready response includes a matching DB ledger. If units are missing after login, verify the workspace mount and linked unit files, then reload the user manager before starting.
- On this host source `.local/host/tools.sh` for native tools. `npm run backup` creates a consistent schema dump, evidence copies and manifest. `npm run restore:drill -- "$AKUS_SNAPSHOT"` targets a separate approved server. The host has a private wrapper for the PostgreSQL 17 drill. Keep the matching evidence directory and private service configuration for recovery.
- A 503 at startup can indicate unavailable PostgreSQL, schema mismatch or absent Google client settings, depending on the endpoint. Check the status endpoint or safe journal for that component. For import conflicts reopen the recorded preview and revalidate; for scanner outage restore signatures/socket availability before retrying.
- Replacing a build, applying forward migrations and cutting over to restored data are distinct procedures. Follow the same-lockfile bundle swap or dependency/schema maintenance-window procedure in ADMIN_GUIDE. The baseline provider-wide archive needs a vendor extension; the tested AKUS-only restore has a separate scope. [Operations runbook](../OPERATIONS_RUNBOOK.md)
