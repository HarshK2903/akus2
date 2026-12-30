# Current state

Checkpoint 0087 · One approval, shared special cases, staff by department and rebuilt opened records deployed to the live local installation

With the owner's approval: backed up the live database, verified the restore, rehearsed migration 031, its undo and its repeat on the restored copy, stopped AKUS, took a second backup, brought one-approval into main as a fast-forward, applied the migration, installed both builds and started AKUS. The service was unavailable for 64 seconds.

Next action — The owner pushes main and uses the new pages for each role. If the owner agrees, add an error listener to connections in use with a test that resets one, then deploy it in the same way.
