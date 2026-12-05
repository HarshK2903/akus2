# Current state

Checkpoint 0061 · Approved host storage, scanner and backup tools ready

Configured private evidence and backup paths on the approved machine. Native ClamAV 1.5.4 runs as the operator's systemd user service with a private socket and a six-hour official signature update timer. The updater completed; both the daemon and timer reported active. The actual installation accepted a clean PDF and rejected and removed the packaged ClamAV test PDF.

Installed the signed PGDG PostgreSQL 17 client tools privately for this installation. pg_dump and pg_restore report 17.12. The service account can select the installed scanner configuration, clients and TLS trust using source .local/host/tools.sh.

Next action — Collect the provider recovery reference and apply the checked migration plan. Follow First institutional startup in the runbook for the real OAuth client, Admin and roster.
