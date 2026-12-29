# Conventions and owner preferences

**Authority.** AGENTS.md imports the intent of the master. For a disagreement about policy consult MASTER_SPECIFICATION, POLICY_REGISTER and the specific owner clarification. For the behavior of a route consult its current handler and SQL. For proof of a result consult the actual run. Historical prompts, older workspaces and proposed schema names serve as evidence of intent. The owner has explicitly moved the installed system into manual acceptance and scoped maintenance. [Requirements](14_USER_REQUIREMENTS.md) · [Sessions](16_SESSION_INDEX.md)

- Native TypeScript ES modules, Node 24, strict checking, npm workspace lockfile. Source imports typically include .ts or .tsx extensions. Production API compilation follows apps/api/tsconfig.build.json; React uses Vite. Reuse the existing organization by institutional domain.
- API module registrars accept route:Register or Fastify plus pool for multipart, files and provider calls. Prefer z.strictObject or the existing Zod schema helpers for body fields; UUID/date/version/reason live in routes.ts. Use actor and scoped record reads from the server. Put a consequential write and its audit/credit/reservation consequences in one transaction.
- SQL table/column/routine names use snake_case. JSON input is commonly camelCase; record reads often expose snake_case columns. Uppercase transition/role enums are identifiers; shared display code formats selected enum columns only. Preserve names, employee IDs, source codes and leading zeroes.
- Frontend pages compose Page, WLink, Result, Table, Form and useAction/useData. Preserve selected academic year in links, prior values/version in corrections, loading and failure feedback, accessible labels, focus return and scrollable tables. A successful write can display its confirmation before background refetch finishes. Preserve duplicate-click protection.
- Store source authority, effective dates, actor and reasons for consequential updates. Use new numbered migrations, inspect checksums and test concurrency and stale states when applicable. In PL/pgSQL read values of different types into typed variables, not into one `record`, because each connection keeps its plan. Keep historical evidence immutable and private. Real database tests belong in disposable databases.
- The owner repeatedly requested simple departmental workflows, few dependencies, focused fixes and professional multi-page UI. Avoid redundant approval stages, public mock accounts, fictional institutional seeding, architectural restarts, global security weakening and destructive live resets. Keep common actions manageable from the Admin UI.
- Resume interruptions by inspecting actual files, Git and previous command results. Isolate the first failure, run the smallest relevant regression, then the affected native acceptance paths. Historical successes are evidence for the recorded revision. Preserve checkpoints after meaningful changes and keep owner reports concise. For subsequent updates follow the verified deploy procedure.
- Maintain comments and runbooks where technical behavior is otherwise ambiguous. Record explicit owner decisions separately from recommendations. No recovered evidence establishes a personal naming/formatting preference beyond the project’s own style and explicit constraints.

**Interface conventions, from checkpoint 0082.**

- A new page needs a route in app/routes.tsx and a place in app/sitemap.ts. The menu, breadcrumbs, quick find and the page list in Help come from the site map.
- Every page has one `Page` with one h1. Build it from `Section`, `Split`, `Details`, `Table`, `Form` and `Badge`. Loading, error and empty states come from `Result` and `Empty`.
- An opened record starts with the same head: `Page` with an icon, status, facts and progress. Then the person's own words, what AKUS worked out, and the decision beside them. Use the parts in components/Record.tsx.
- A list of people can be narrowed by department with `ByDepartment`. A form that asks for a person uses `staffChoices`.
- A decision button is named after the chosen answer.
- An empty state says what is missing, why, and what to do next.
- Choices between a few options are radio cards. Consequential actions ask in an in-page dialog through `useConfirm`.
- Colors, spacing and type sizes come from styles/tokens.css. Status always has words with the color.
- Text is plain and short. Use the names in the menu: Seats, My requirements, Record corrections, Acting HoD.
- The content policy allows only files served by AKUS. Do not add a font, script or style from another host, or an inline style element.
- The web build must stay one script. scripts/verify-web.mjs evaluates it, so do not split it without changing that check.
