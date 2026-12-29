# Operating the installed AKUS portal

Open AKUS in Chrome Person 1 on the approved machine. An Admin lands on **Administration**. It shows how much of the setup is done and the next step. **Setup guide** lists all seven steps with their current counts. The menu on the left shows every Admin page in four groups: Setup, People and roles, Academic records, and System. Press **Ctrl K** to find any page, course or person. Academic decisions and seats belong to the appointed reviewers. [Open Administration](http://localhost:3000/admin/overview) · [Open the setup guide](http://localhost:3000/admin/setup/checklist)

## Set up the institution

Use official codes and dates from the outset. In a list, the search box filters it, a column heading sorts it, and selecting a row opens the record. After saving, reopen the record and compare the values with the source document.

| Order | In Administration | What to enter and how to check it |
|---|---|---|
| 1 | **Departments → Add department** | Enter the official code and name, then **Save department**. To correct the name or archive a department, open it, change the name or state, give the reason and choose **Update record**. The code cannot change. Historical records keep the original department. |
| 2 | **Academic years → Add academic year** | Enter July 1 as the start, the approved number of calendar months for the completion buffer, and the authorization reference. The end is June 30. Save. While the year is planned and unauthorized, **Change the extra months** corrects the buffer. On the same page enter the activation reason and choose **Authorize this year**. The year opens when it takes effect, on or after 1 July. Confirm its status and dates in the list. The **Academic year** choice at the top of every page changes the year you view. |
| 3 | **Staff directory → Add staff member** | The directory opens on departments. Each shows its HoD, its DRC Head and how many people it has, and says when one is not appointed. Open a department to see the HoD, the DRC Head and the faculty by title, and to add someone there. **Search everyone** finds a person in any department. To add a person, enter the employee ID, official name, cmrit.ac.in email, designation, department, joining date, official reference and first role. Select Faculty for an ordinary faculty member. Then **Save staff member**. Check the **Profile**, **Employment** and **Roles** tabs of the saved record. A designation alone does not confer authority. |
| 4 | **Teaching subjects → Add subject** | Enter the official subject code and canonical name. Open the subject to correct the name or change its state with a reason. An archived subject remains in its history. |
| 5 | **Teaching assignments → Add teaching assignment** | Select the staff member, canonical subject and academic year. Enter the first effective teaching date and allocation reference. Employment, department assignment and academic year must cover that date. Check the staff member’s **Teaching** history. For a correction open the assignment, then **Correct a mistake in this assignment**. To close it, open **Record that teaching has ended**, supply the end date and source, and choose **Record end of teaching**. The original obligation and deadline are retained. |
| 6 | **Role appointments → New appointment** | Choose the person, the role, the effective date, the end date if known, and the authorization reference. For DRC Head or HoD choose the matching department. An open department in the staff directory also offers **Appoint a HoD** or **Appoint a DRC Head** when one is missing. Either of them can approve on their own, so a department works with one of the two, but only the HoD sets seats. For Principal leave the department empty. Employment must cover the whole term. Open the appointment to check the person, department and dates. |
| 7 | **Setup guide → Ask each HoD to set the seats** | Confirm that each department has its appointed HoD. The HoD signs in, opens **Seats** and sets the number for the active year. The setup guide shows which departments are done. |

The academic year must cover today before faculty can apply. For work from July 2026 to June 2027, add the year that starts on 1 July 2026 and activate it, then ask the HoD to set the quota. A later year stays planned until its own 1 July.

## Import a roster or other official records

1. Open **Import records → Upload a file**. Choose what you are importing and click **Download CSV template**. The four types are departments, staff, teaching and role appointments. Use **Teaching subjects → Add subject** for subjects. [Open Imports](http://localhost:3000/admin/imports/new)
2. Keep the template’s field names. Use UTF-8 CSV or one XLSX worksheet with plain cell values. Format identifiers as text to preserve leading zeros. Use dates in YYYY-MM-DD form and a maximum of 5,000 data rows per file.
3. Fill prerequisites before importing dependent rows. A roster needs a department code. A teaching allocation needs the employee ID, subject code, department code, the academic year’s July 1 start date, the teaching start date and source. An appointment needs the employee ID, role, start date and source. Leave the department code blank for PRINCIPAL or ADMIN, and leave an open-ended appointment’s end date blank.
4. Choose the file and **Check the file**. Nothing is saved yet. Read the result of each row and the effect on requirements. If a row fails, use **Download row errors** to find its original file row, correct the source and upload it again. A blocking row prevents the whole batch from committing.
5. Choose **Confirm and save**. Compare the saved rows with the source register. If a record changed after the check, look at the new official value and **Check again** before saving. Repeating the same file retrieves the existing batch. Correct identity or transfer conflicts in the staff record.

## Manage people, authority and onboarding

| Operation | Where to go and what to verify |
|---|---|
| Onboarding | Open the person in **Staff directory** for identity, employment, department and roles. The **Google account** tab, or **Google accounts** in the menu, shows whether they have signed in. The first successful institutional Google sign-in links the account. A new staff member is unlinked until then. |
| Correct an identity | On the staff record choose **Correct this record**. Unlinking a Google account is separate and only for a confirmed identity problem: open the **Google account** tab, then **Unlink this Google account**, and enter how you checked their identity. This ends their active sessions. Another authorized Admin handles changes to the Admin’s own identity or authority. |
| Employment | Open the person’s **Employment** tab. **Correct dates for the period** fixes a mistake with a source. Use **Record that this person has left** for an actual separation and verify the affected period and loss of access. The separation date is the first day outside employment. For a return, enter the new joining date, department and reappointment reference, then **Add employment period**. Record the newly authorized role separately. The previous period remains visible. |
| Department transfer | Open the person, then **Move to another department**. Select the destination, enter the current institutional date and official reference, then submit. Check the **Departments** and **Roles** tabs of the staff record. The DRC Head or HoD of the destination handles pending reviews. The originating quota retains its accounting. Record any new leadership appointment explicitly. |
| Temporary acting HoD | Open **Acting HoD → Appoint an acting HoD**. Select the HoD appointment, an eligible staff member in that department for the full term, the start date, exclusive end date, authorized actions and source. Choose **Record authority**. Check the department and dates in the list. To end it early, open it, then **End this authority**, and give the reason. |
| End an appointment | Open the entry in **Role appointments**, check the holder and dates, then open **End this authority** and give the official reason. Verify the resulting dates and the incoming appointment separately. |
| Corrections and notices | Open **Record corrections** for requests addressed to the Admin. Open each case, inspect its history and record the authorized decision and reason. **Admin notices** links to the relevant record. **Audit history** shows recorded actions. |
| Scheduled work | Open **System health** for backup, check and database status. The **Scheduled work** tab shows attempts and safe error information. **Run a check now** runs due work when needed and records the reason and result. |

## Run the local service

Run the following in Bash as the operator who owns the systemd user service. The workspace volume must be mounted and the operator’s user manager running.

```bash
cd '/media/bugulnoz/New Volume/temp/akus/AKUS_Implementation_Package'
source .local/host/tools.sh
systemctl --user status akus.service akus-clamd.service --no-pager
```

| Action | Command |
|---|---|
| Start | `systemctl --user start akus-clamd.service akus.service` |
| Stop the application for maintenance | `systemctl --user stop akus.service` |
| Restart the application | `systemctl --user restart akus.service` |
| Check readiness | `curl -fsS http://127.0.0.1:3000/health/ready` |
| Inspect recent service messages | `journalctl --user -u akus.service -n 50 --no-pager` |
| Check the migration ledger, read only | `npm run db:status` |

If the start command answers **Unit akus.service not found**, the New Volume drive was mounted after you signed in. Run `systemctl --user daemon-reload` and start again.

A ready service returns `{"status":"ready"}`. Open Administration and confirm your existing account and setup counts. The installed scanner and signature updater continue to serve the operator account. Wider network access requires the institution’s approved HTTPS deployment.

## Back up and recover

1. From the operator shell above, run `npm run backup`. Record the completed directory printed as **Verified backup written to**. The dump, manifest and private evidence are captured against the same PostgreSQL snapshot. Keep the whole directory together on protected backup storage. Preserve the private service configuration, scanner configuration and credentials separately.
2. Verify the snapshot on the host’s separate PostgreSQL 17 recovery instance. This creates a fresh database and a separate evidence directory, checks the ledger and evidence digests, and writes a receipt alongside the snapshot.

```bash
read -r -p 'Completed backup directory: ' AKUS_SNAPSHOT
bash .local/host/restore-approved-backup.sh "$AKUS_SNAPSHOT"
```

3. Record the generated database name and evidence directory and confirm the restore receipt in **System health**. The local wrapper closes its temporary server after the drill.
4. For an actual recovery, stop AKUS and retain the old database and evidence, including any work after the snapshot. Use a separate persistent PostgreSQL recovery server with the required extension and a role allowed to create databases. Supply its maintenance connection privately as `TEST_DATABASE_URL` and run `npm run restore:drill -- "$AKUS_SNAPSHOT"`. Keep that server running. After validation, grant the runtime account the needed schema and object privileges. Set the existing private configuration’s `DATABASE_URL` to the verified **generated database**, `DATABASE_SCHEMA` to the restored schema, and `EVIDENCE_STORAGE_PATH` to the **matching restored evidence directory**. An external server needs the approved TLS configuration. Run `npm run db:status`, restart AKUS, check readiness and reconcile the restored records and evidence against the snapshot date. Keep the previous configuration available privately for rollback. [Recovery details](OPERATIONS_RUNBOOK.md#backup-and-restore)

## Update the application

Use a separate checkout of the approved release on this machine, with its own dependencies and no operational environment file. From that checkout run `npm ci`, then `npm run verify`. Verification builds both workspaces and exercises mutation workflows on a disposable PostgreSQL instance. For focused Admin acceptance, run `npm run test:native -- --admin` in that checkout. It exercises six workflows before checking all 48 Admin routes on the resulting records. Retain the verified source, lockfile and output. The running service reads compiled assets from the installed checkout.

For an API or interface update using the **same lockfile and migration files**, use the host’s existing activation script. The following commands run from the installed checkout after the new build has passed. They keep the previous compiled API and web directories and restore them automatically if activation fails. Keep the approved source release with the deployment record.

```bash
(
  set -eu
  umask 077
  read -r -p 'Absolute path to verified release checkout: ' AKUS_BUILD
  test -d "$AKUS_BUILD/apps/api/dist" && test -f "$AKUS_BUILD/apps/web/dist/index.html"
  cmp package-lock.json "$AKUS_BUILD/package-lock.json"
  diff -qr database/migrations "$AKUS_BUILD/database/migrations"
  npm run backup
  release=$(mktemp -d .local/host/admin-deploy.XXXXXXXX)
  cp -a "$AKUS_BUILD/apps/api/dist" "$release/api.next"
  cp -a "$AKUS_BUILD/apps/web/dist" "$release/web.next"
  printf '%s\n' "$AKUS_BUILD" > .local/host/admin-final-dir
  printf '%s\n' "$release" > .local/host/admin-deploy-dir
  bash .local/host/activate-admin-ui.sh
)
```

Open the existing signed-in browser at **Home** and check that it opens Administration. If a later update changes dependencies or migrations, use a maintenance window. First back up and verify a restore. Stop the service, retain the prior installed source, dependencies and both compiled directories, and install the approved release source and locked dependencies together in the installed checkout. Preserve the private environment, evidence, backups and host tools. Run `npm ci`, `npm run build` and `npm run db:status`. For reviewed pending forward migrations run `npm run db:migrate`, then `npm run db:status` again. Start the service and check readiness and the Admin landing. A schema-incompatible rollback requires the verified database **and** matching evidence at the recovery point.

Releases 0081 and 0082 were installed on 26 December 2026 with migration 030 and `DATABASE_POOL_MAX=10`. `.local/release-0082/deploy/activate.sh` is the script that was used, including the automatic return to the earlier build. Readiness reports `migration-required` whenever a migration on disk has not been applied.

Official institutional acceptance follows entry of the authorized records, reconciliation of the totals and genuine account-holder checks for Faculty, DRC Head, HoD and Principal. The Admin can begin entering records now.
