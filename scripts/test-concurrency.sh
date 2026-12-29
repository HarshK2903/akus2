#!/usr/bin/env bash
set -euo pipefail
umask 077
for setting in "${!PG@}"; do unset "$setting"; done
root=$(mktemp -d "${TMPDIR:-/tmp}/akus-race.XXXXXXXX")
bin=$(pg_config --bindir)
started=false
cleanup(){
 if "$started"; then "$bin/pg_ctl" -D "$root/data" -m fast -w stop >/dev/null || return; fi
 rm -rf -- "$root"
}
trap cleanup EXIT
"$bin/initdb" -D "$root/data" --encoding=UTF8 --no-locale --auth-local=peer --auth-host=scram-sha-256 >/dev/null
if ! "$bin/pg_ctl" -D "$root/data" -l "$root/postgres.log" -o "-p 5432 -c listen_addresses='' -c unix_socket_directories=$root" -w start >/dev/null; then
 cat "$root/postgres.log" >&2; exit 1
fi
started=true
export PGHOST="$root" PGDATABASE=postgres PGUSER="$(id -un)" PGPORT=5432 PGOPTIONS='-c search_path=akus,pg_catalog'
psql -Xq -v ON_ERROR_STOP=1 -c 'CREATE SCHEMA akus'
for file in database/migrations/*.sql; do psql -Xq --single-transaction -v ON_ERROR_STOP=1 -f "$file"; done
psql -Xq -v ON_ERROR_STOP=1 -f tests/concurrency/setup.sql
pids=()
for actor in RACE1 RACE2; do
 psql -XAtq -v ON_ERROR_STOP=1 -v actor="$actor" >"$root/$actor.out" 2>"$root/$actor.err" <<'SQL' &
SELECT status FROM submit_application((SELECT id FROM staff_members WHERE employee_id=:'actor'),(SELECT id FROM nptel_applications WHERE staff_id=(SELECT id FROM staff_members WHERE employee_id=:'actor')),1,'race');
SQL
 pids+=("$!")
done
success=0
for pid in "${pids[@]}"; do if wait "$pid"; then success=$((success+1)); fi; done
test "$success" -eq 1
grep -q 'No seats are available' "$root"/RACE*.err
test "$(psql -XAtq -c 'SELECT count(*) FROM quota_reservations WHERE state='\''HELD'\''')" = 1
test "$(psql -XAtq -c 'SELECT count(*) FROM application_review_tasks WHERE closed_at IS NULL')" = 1
echo 'PASS two clients contending for the final seat produced one reservation and one review task.'

psql -Xq -v ON_ERROR_STOP=1 -f tests/concurrency/reviews.sql
race_decision(){
 local kind=$1 expected_error=$2 actor pid successes=0
 local -a children=()
 for actor in DRC_HEAD HOD; do
  psql -XAtq -v ON_ERROR_STOP=1 -v actor="$actor" -f "$root/$kind.sql" >"$root/$kind-$actor.out" 2>"$root/$kind-$actor.err" &
  children+=("$!")
 done
 for pid in "${children[@]}"; do if wait "$pid"; then successes=$((successes+1)); fi; done
 if [[ $successes != 1 ]] || ! grep -q "$expected_error" "$root/$kind-"*.err; then
  echo "Unexpected $kind contention result: $successes successful decisions." >&2
  cat "$root/$kind-"*.err >&2
  return 1
 fi
}
cat > "$root/application.sql" <<'SQL'
SELECT x.status FROM nptel_applications a CROSS JOIN LATERAL decide_application(
 (SELECT id FROM staff_members WHERE employee_id=:'actor'),a.id,2,'APPROVE','Concurrent authorized review','race') x WHERE a.version=2;
SQL
race_decision application 'Another action already changed this application'
test "$(psql -XAtq -c "SELECT count(*) FROM audit_events WHERE resource='application' AND event='APPROVE'")" = 1
test "$(psql -XAtq -c "SELECT count(*) FROM quota_reservations WHERE state='CONFIRMED'")" = 1
test "$(psql -XAtq -c "SELECT count(*) FROM notifications WHERE message LIKE 'Application approved by %'")" = 1
echo 'PASS the DRC Head and HoD approving together produced one approval, one confirmed seat and one notice to the other.'
psql -Xq -v ON_ERROR_STOP=1 -f tests/concurrency/evidence.sql
cat > "$root/extension.sql" <<'SQL'
SELECT x.status FROM extension_requests e CROSS JOIN LATERAL decide_extension(
 (SELECT id FROM staff_members WHERE employee_id=:'actor'),e.id,1,true,e.requested_date,'Concurrent authorized review','race') x;
SQL
cat > "$root/certificate.sql" <<'SQL'
SELECT v.status FROM certificate_submissions c CROSS JOIN LATERAL decide_certificate(
 (SELECT id FROM staff_members WHERE employee_id=:'actor'),c.id,1,true,
 '{"authenticity":true,"name":true,"course":true,"score":true,"classification":true,"timeliness":true,"scoreSharing":"CONFIRMED"}','[]','Concurrent first review','race') v;
SQL
race_decision extension 'extension changed'
test "$(psql -XAtq -c "SELECT count(*) FROM audit_events WHERE resource='extension' AND event='APPROVED'")" = 1
test "$(psql -XAtq -c 'SELECT count(*) FROM extension_requests x JOIN completion_deadlines d USING(application_id) WHERE x.requested_date=d.effective_date AND d.version=2')" = 1
echo 'PASS two departmental reviewers produced one extension and one deadline change.'
race_decision certificate 'This certificate is already verified'
test "$(psql -XAtq -c "SELECT count(*) FROM audit_events WHERE resource='certificate' AND event='VERIFIED'")" = 1
test "$(psql -XAtq -c 'SELECT count(*) FROM annual_compliance_credits WHERE active')" = 1
test "$(psql -XAtq -c "SELECT count(*) FROM quota_reservations WHERE state='CONSUMED'")" = 1
echo 'PASS two departmental reviewers produced one certificate verification and one annual credit.'
