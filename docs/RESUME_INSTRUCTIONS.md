# RESUME INSTRUCTIONS

Resume AKUS from its actual persisted state. Read AGENTS.md, docs/MASTER_SPECIFICATION.md, docs/CURRENT_STATE.md, docs/IMPLEMENTATION_PROGRESS.md, docs/POLICY_REGISTER.md, .agent/task-registry.json and the latest checkpoint. Inspect Git status, existing source, migration ledger and previous test results; do not restart or regenerate verified work. If the last migration was interrupted, establish actual DB state before rerunning it. Continue from the exact next actionable incomplete task, verify each change, and update the durable checkpoint and task registry. No Docker, no Python, no unnecessary seeding, no fake functionality or destructive live DB operations.

Run npm run resume:status and compare against source before changing task status.

Starting with checkpoint 0014, the numbered file includes the task changes needed to complete an interrupted save. The writer persists this file before updating registry, state, progress, results and latest pointer. Run npm run resume:status after an interruption. It finishes outstanding manifest writes, preserves a single entry per checkpoint and reports local migration digest differences. An unexpected numbered file from an older writer requires inspection before continuing.
