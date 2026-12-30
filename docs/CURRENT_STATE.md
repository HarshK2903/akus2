# Current state

Checkpoint 0088 · A dropped database connection no longer stops the service, deployed to the live local installation

With the owner's approval: every connection the pool opens has an error listener, so a reset during a request no longer ends the service. The interrupted work repeats on a new connection or answers that the database is unavailable.

Backed up the live database, verified the restore, and installed the server build. No migration or package changed. The service was unavailable for 2 seconds.

Next action — The owner pushes main and uses the new pages for each role. Handle any reported defect at its exact page and role.
