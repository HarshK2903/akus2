# Start here

For a new contributor, read the [root Claude instructions](../../CLAUDE.md), the complete [master specification](../MASTER_SPECIFICATION.md), then 01, 17 and the relevant implementation guide below. The December master resolves institutional policy. The current source and migrations describe the shipped implementation. Logs establish which behaviors were actually exercised. Dates in the historical guides matter.

| Guide | Use it to answer |
|---|---|
| [01 Project overview](01_PROJECT_OVERVIEW.md) | Who uses AKUS and which institutional problem does it solve? |
| [02 Architecture](02_ARCHITECTURE.md) | How do browser, Fastify, PostgreSQL, OIDC, provider fetches and the scanner interact? |
| [03 Codebase guide](03_CODEBASE_GUIDE.md) | Which file owns a route, a page, a policy, a transaction or an operator command? |
| [04 Development history](04_DEVELOPMENT_HISTORY.md) | How do the four available Git commits relate to the longer checkpoint chronology? |
| [05 Architectural decisions](05_ARCHITECTURAL_DECISIONS.md) | What was decided, why, what was rejected and what requires renewed approval? |
| [06 Bugs and fixes](06_BUGS_AND_FIXES.md) | Has this failure happened before? Where is its regression evidence? |
| [07 Database](07_DATABASE.md) | Which tables, columns, constraints, views, functions, triggers and migration establish a rule? |
| [08 API documentation](08_API_DOCUMENTATION.md) | Which request, response, source handler and permissions apply? |
| [09 Setup and deployment](09_SETUP_AND_DEPLOYMENT.md) | How does a separate development checkout differ from operating the installed host? |
| [10 Coding conventions](10_CODING_CONVENTIONS.md) | How should a change fit the code and the owner's workflow? |
| [11 Feature tracker](11_FEATURE_TRACKER.md) | Which dependency, test gate or external participant does a feature require? |
| [12 Technical debt](12_TECHNICAL_DEBT.md) | Which limitations affect a proposed fix and what is the evidence? |
| [13 Testing](13_TESTING.md) | Which targeted command can exercise it? What do the 85 edge cases and retained results establish? |
| [14 User requirements](14_USER_REQUIREMENTS.md) | Which rules are binding, which were replaced and which decisions remain open? |
| [15 Future roadmap](15_FUTURE_ROADMAP.md) | What did the owner actually request, versus a conditional engineering suggestion? |
| [16 Session index](16_SESSION_INDEX.md) | How do I locate a dated session, request or source snapshot without circulating private transcripts? |
| [17 Current state](17_CURRENT_STATE.md) | What was the exact handoff revision, observed host condition and next authorized task? |
| [18 Glossary](18_GLOSSARY.md) | What do origin quota, subject mapping, effective authority and buffer mean in AKUS? |
| [19 Context index](19_CONTEXT_INDEX.md) | Which documents belong together for this task? |
| [20 Migration audit](20_MIGRATION_AUDIT.md) | Which inputs were inspected, which catalogs were checked and what remains unknown? |

**For a product defect**, find the observed behavior in 06 and the applicable rule in 14. Follow 03 → 08 → 07 to the implementation and 13 to the smallest adequate regression. For a change to authority, deadlines or credits, also read 05 and check downstream reporting. For an institutional operation, use 09 with the maintained [Admin guide](../ADMIN_GUIDE.md) and [operations runbook](../OPERATIONS_RUNBOOK.md). For a historical disagreement, use 16 → 04 → 05 and the December master before treating a predecessor requirement as current.

For a future handover use the [checkpoint ledger](../checkpoints), [task registry](../../.agent/task-registry.json) and 17/20. Record test revision, scope and unmet external gates with each meaningful software change.
