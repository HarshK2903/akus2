# Codex → Claude Code migration audit

**Ready for Claude Code onboarding in this checkout.** The reference revision is main at `88b1527b5bab67531273b4319ad683f13c0da281`. Root [CLAUDE.md](../../CLAUDE.md) and the twenty guides in the [context index](19_CONTEXT_INDEX.md) constitute the handoff. The operational baseline remains checkpoint 0078.

## Coverage checklist

- [x] Recovered the in-progress handoff and preserved the existing implementation, operator and predecessor records.
- [x] Reconciled the December master, AGENTS.md, prompts, task/state registries, four reachable Git commits and 78 numbered checkpoints. The local origin/main reference matched main. Git reported a clean working tree before the migration.
- [x] Indexed the local project sessions, matched overlapping archive copies and identified metadata-only launches.
- [x] Completed the source, architecture, database, API, operational, history, decision, testing and maintenance guides.
- [x] Cross-checked the catalogs and references, reviewed the handoff for sensitive values and checked the documentation-only diff.

## Sources and cross-checks

| Scope | Material inspected and result |
|---|---|
| Current checkout | The baseline contained 235 tracked paths. Coverage included apps/api, apps/web, packages/policy, 14 native scripts, 31 files under tests, all 28 migrations, the root configuration and lockfile, three .agent files, 20 original top-level docs, 78 numbered checkpoints and their README. The two tracked images are the UI reference and browser mark. The [source guide](03_CODEBASE_GUIDE.md) maps each tracked app, package and script path. |
| Policy and predecessor work | The 633-line December master has 34 sections. The [requirements guide](14_USER_REQUIREMENTS.md) and [decision register](05_ARCHITECTURAL_DECISIONS.md) reconcile it with the older 19-file PROJECT_KNOWLEDGE, adjacent prompts, earlier build and recovery notes and phase documents. November’s FastAPI runtime, topic quotas and independent-review proposals belong to earlier designs. |
| Sessions and memory | One Markdown export contains 83,016 lines and 23 user turns. Its indexed ranges start at each user heading and continue through EOF. The 44 local matching rollouts include the primary thread, supplemental deployment work, predecessor activity, automated reviews and short launches. Four November archive copies matched byte prefixes of the same original rollout. The local Codex memory store yielded no stage-one memory entries. See the [session filenames, scopes, digest and archive comparisons](16_SESSION_INDEX.md). |
| API | Fastify registered 160 method/path pairs in the in-memory OpenAPI check with scheduling disabled. The [catalog](08_API_DOCUMENTATION.md) covers 156 protected methods, two Google routes and two health reads, plus the OpenAPI document and static delivery. The registration check did not require a listener or database connection. |
| Database | All 28 source migration digests matched the retained AKUS backup manifest. A schema-only archive comparison matched the [dictionary](07_DATABASE.md) to 52 tables and 366 column declarations, 15 views, 54 functions, 167 added constraints, 14 explicit indexes and 34 triggers. Inline checks are reproduced with their table declarations. |
| Test evidence | Indexed result markers in 91 top-level .local and .local/host logs and inspected the relevant final logs, seven Playwright last-run manifests and route inventories. The [test guide](13_TESTING.md) preserves the 31-case full-browser evidence, later Admin 6 + 2 and 48/48 routes, scanner controls, concurrency, restore and page-fixture limits. It indexes EC-001–EC-085. The [tracker](11_FEATURE_TRACKER.md) covers T00–T16. The [debt register](12_TECHNICAL_DEBT.md) dates the dependency-security evidence. |
| Documentation integrity | All twenty numbered guides have substantive content. The context index links to each, CLAUDE.md imports AGENTS.md, and local links and handler line references resolve. The setup guide covers every variable in .env.example. Pattern checks and review found no exposed credentials in the handoff. |

## Contradictions and limits

- Initial prompts describe a project awaiting implementation. Source, commits and checkpoints establish the later implementation and local handover. Earlier 22/25-migration and 153/155-method counts belong to earlier revisions.
- Several passing generic role inventories lacked fixtures for dynamic detail pages. The strict final Admin and dedicated Principal inventories reached all their expected routes. The test guide lists the other omissions by role.
- The November compilation and decision records survive. A complete original forty-part design conversation was not located. Four reachable Git snapshots cannot date every change. Some engineering alternatives have no recorded rationale. The request paths behind two historical deployment 404s were not retained.
- Genuine Admin sign-in and an operational service were recorded at handover. Real role-holder UAT, issuer-backed cases and narrow policy exceptions still need institutional evidence. The full-release NO-GO and local Admin GO concern different acceptance scopes. The later observed service state is dated in [current state](17_CURRENT_STATE.md).
- A fresh clone lacks private transcripts, host logs, screenshots, backup archives and installation settings. The guides preserve their provenance and findings. Historical tests and npm audit results were not renewed as part of the documentation migration.

## Delivery boundary

The diff consists of CLAUDE.md and docs/project-context/*.md. These paths are marked intent-to-add so Git can display them despite the existing docs ignore rule. No file content was staged for commit. No commit or push was made. Application source, dependencies, configuration, the database, services and the implementation checkpoint journal were untouched. Another clone will need a copy of the twenty-one files or a later owner-authorized commit.
