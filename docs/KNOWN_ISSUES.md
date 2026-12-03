# Known issues and external dependencies

| Area | Current constraint | Next specific action |
|---|---|---|
| Installation | The default npm cache lacks API packages including Fastify, pg and openid-client. Registry DNS is unavailable. The local frontend dependency tree allowed a separate build with version differences. There is no lockfile. | Install using an approved complete dependency source, review resolved versions, retain package-lock.json and verify npm ci from a clean directory. |
| Database | No private operational DATABASE_URL is configured. The workspace-owned verification cluster has 22 matching migrations. Integration and recovery checks also use disposable clusters. | Supply the rotated URL privately on the installation host and run npm run db:status before applying anything. |
| Institutional access | Authorized identity, production roster, real Google client, quota/buffer values and account-holder UAT remain external. | Complete the native setup with the institution. |
| System services | TCP and Unix socket listening are denied here. Chromium cannot start and the two-client PostgreSQL test cannot open its socket. clamdscan is unavailable. | Exercise the declared dependencies, native ClamAV, two-client harness and browser on the approved host. |
| Product coverage | Authenticated HTTP and browser journeys, route-level scope, full report exports, file storage failure and logical evidence restore lack operational acceptance. | Use the evidence and open acceptance items in RELEASE_CHECKLIST.md, TEST_MATRIX.md and the task registry. |
| Source control | The supplied .git directory is empty and read-only. | Preserve these workspace changes in the actual project repository. |
