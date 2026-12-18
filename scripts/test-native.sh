#!/usr/bin/env bash
# Full-stack release verification in an exclusively owned, throwaway native cluster.
set -euo pipefail
umask 077
browser=false
certificates_only=false
core_only=false
admin_only=false
check=false
from_http=false
for arg in "$@"; do
 case "$arg" in
  --browser) browser=true;;
  --admin) admin_only=true; browser=true; core_only=true; from_http=true;;
  --core-workflows) browser=true; core_only=true; from_http=true;;
  --certificates-only) certificates_only=true; browser=true; from_http=true;;
  --check) check=true;;
  --from-http|--http-cases) from_http=true;;
  *) echo 'Usage: test-native.sh [--check] [--from-http|--http-cases] [--browser] [--certificates-only|--core-workflows|--admin]' >&2; exit 2;;
 esac
done
if "$core_only" && "$certificates_only"; then echo 'Choose a single workflow scope.' >&2; exit 2; fi
missing=()
for tool in node npm pg_config curl grep mktemp dirname mkdir cp rm cat tail sleep id env; do
 command -v "$tool" >/dev/null || missing+=("$tool")
done
if "$browser" && ! "$core_only"; then
 for tool in clamd clamdscan; do command -v "$tool" >/dev/null || missing+=("$tool"); done
fi
if (( ${#missing[@]} )); then echo "Missing native test prerequisites: ${missing[*]}" >&2; exit 2; fi
cd "$(dirname "$0")/.."
bin=$(pg_config --bindir)
export PATH="$bin:$PATH"
for tool in postgres initdb pg_ctl createdb psql pg_dump pg_restore; do
 [[ -x "$bin/$tool" ]] || missing+=("$bin/$tool")
done
if (( ${#missing[@]} )); then echo "Missing PostgreSQL executables: ${missing[*]}" >&2; exit 2; fi
[[ -r "$(pg_config --sharedir)/extension/btree_gist.control" ]] || { echo 'Install btree_gist for this PostgreSQL server.' >&2; exit 2; }
[[ $EUID != 0 ]] || { echo 'Run as an ordinary user so initdb can create the isolated cluster.' >&2; exit 2; }
node -e "if(process.versions.node.split('.')[0]!=='24')process.exit(1)" || { echo 'Node.js 24 is required.' >&2; exit 2; }
[[ -r package-lock.json && -x node_modules/.bin/tsc && -x node_modules/.bin/vite ]] || { echo 'Install the locked workspace dependencies with npm ci.' >&2; exit 2; }
if "$browser" && [[ ! -x node_modules/.bin/playwright ]]; then echo 'Install the locked Playwright dependency with npm ci.' >&2; exit 2; fi
echo "Native tools present: $(node --version), npm $(npm --version), $("$bin/postgres" --version)."
if "$check"; then exit 0; fi
if "$browser" && ! "$core_only" && ! "$certificates_only"; then
 export AKUS_TEST_PROVIDER=1
 echo 'Full browser acceptance includes live NPTEL and SWAYAM retrieval.'
fi
# An inherited libpq service or hostaddr can override the disposable cluster's host.
for setting in "${!PG@}"; do unset "$setting"; done
unset DATABASE_URL TEST_DATABASE_URL GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET GOOGLE_REDIRECT_URI
root=$(mktemp -d "${TMPDIR:-/tmp}/akus-native.XXXXXXXX")
api_pid=''
scanner_pid=''
running=false
cleanup(){
 local status=$?
 if [[ -n $scanner_pid ]]; then kill "$scanner_pid" 2>/dev/null || true; wait "$scanner_pid" 2>/dev/null || true; fi
 if [[ -n $api_pid ]]; then kill "$api_pid" 2>/dev/null || true; wait "$api_pid" 2>/dev/null || true; fi
 if (( status != 0 )) && [[ -f "$root/api.log" ]]; then tail -25 "$root/api.log" >&2; fi
 if "$running"; then "$bin/pg_ctl" -D "$root/data" -m fast -w stop >/dev/null || return; fi
 rm -rf -- "$root"
}
trap cleanup EXIT
failed=()
record_failure(){ failed+=("$1"); echo "FAIL $1 (exit $2). Continuing independent checks." >&2; }
# Select an available loopback port. Server startup and private credentials guard the selection race.
free_port(){ node --input-type=module -e "import net from 'node:net';const s=net.createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})"; }
if "$from_http"; then
 echo 'Resuming application verification. Concurrency and clean installation use previous host results.'
else
 echo 'Running the independent two-client PostgreSQL checks.'
 npm run test:concurrency || record_failure 'PostgreSQL contention' "$?"
 # Exercise the tracked lockfile in an empty directory without replacing the developer's install.
 mkdir -p "$root/install"/{apps/api,apps/web,packages/policy}
 cp package.json package-lock.json "$root/install/"
 for workspace in apps/api apps/web packages/policy; do cp "$workspace/package.json" "$root/install/$workspace/"; done
 if (cd "$root/install" && npm ci --prefer-offline --no-audit --no-fund); then
  echo 'PASS clean npm ci with the tracked root lockfile.'
 else
  record_failure 'clean npm ci' "$?"
 fi
fi
if ! "$certificates_only"; then npm run build; fi
export PGHOST=127.0.0.1 PGDATABASE=postgres PGUSER=akus_test_owner
PGPORT=$(free_port)
PGPASSWORD=$(node -e "console.log(require('node:crypto').randomBytes(24).toString('hex'))")
export PGPORT PGPASSWORD
printf '%s\n' "$PGPASSWORD" > "$root/password"
"$bin/initdb" -D "$root/data" -U "$PGUSER" --pwfile="$root/password" --auth=scram-sha-256 --no-locale --encoding=UTF8 >/dev/null
"$bin/pg_ctl" -D "$root/data" -l "$root/db.log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=$root" -w start >/dev/null
running=true
createdb akus_test_native
export BACKUP_PATH="$root/backups" PGDATABASE=akus_test_native DATABASE_SCHEMA=akus SCHEDULER_ENABLED=false
export DATABASE_URL="postgresql://$PGUSER:$PGPASSWORD@127.0.0.1:$PGPORT/$PGDATABASE"
export EVIDENCE_STORAGE_PATH="$root/evidence" AKUS_TEST_DIR="$root" COOKIE_SECURE=false
node scripts/database.ts migrate > "$root/migrations.log"
"$bin/pg_ctl" -D "$root/data" -w restart -l "$root/db.log" >/dev/null
today=$(psql -XtA -c "SELECT akus.today()")
printf '{"employeeId":"TADMIN","officialName":"Isolated Admin","email":"isolatedadmin@cmrit.ac.in","designation":"Admin","joiningDate":"%s","authorityReference":"Disposable test fixture"}\n' "$today" | node scripts/bootstrap.ts
if "$browser" && ! "$core_only"; then
 createdb --template=akus_test_native akus_test_rollover
 createdb --template=akus_test_native akus_test_certificates
fi
if ! "$certificates_only"; then
APP_PORT=$(free_port)
export APP_PORT APP_HOST=127.0.0.1 APP_BASE_URL="http://127.0.0.1:$APP_PORT" LOG_LEVEL=warn
node apps/api/dist/apps/api/src/server.js > "$root/api.log" 2>&1 &
api_pid=$!
for ((i=0;i<60;i++)); do
 if curl -fsS "$APP_BASE_URL/health/ready" > "$root/ready" 2>/dev/null; then break; fi
 if ! kill -0 "$api_pid" 2>/dev/null; then cat "$root/api.log"; exit 1; fi
 sleep .25
done
node -e "if(JSON.parse(require('node:fs').readFileSync(process.argv[1],'utf8')).status!=='ready')process.exit(1)" "$root/ready" || { echo 'Compiled API failed the migration-ledger readiness check.' >&2; exit 1; }
echo 'PASS compiled API and built frontend running on loopback; native DB ready after restart.'
node tests/integration/native-http.ts "$@"
export BACKUP_PATH="$root/backups"
if node scripts/recovery.ts backup; then
 archive=("$BACKUP_PATH"/akus-*)
 if TEST_DATABASE_URL="${DATABASE_URL%/*}/postgres" node scripts/recovery.ts restore "${archive[0]}"; then
  node --input-type=module <<'JSSTATUS'
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {cookies}=JSON.parse(fs.readFileSync(process.env.AKUS_TEST_DIR+'/ADMIN.json','utf8'));
const res=await fetch(process.env.APP_BASE_URL+'/api/v1/admin/operations/status',{headers:{cookie:'akus_session='+cookies.find(c=>c.name==='akus_session').value}});
assert.equal(res.status,200);const {data}=await res.json();
assert.equal(data.backupStatus,'Completed backup');assert.ok(Date.parse(data.restoredAt)>=Date.parse(data.backupAt));
JSSTATUS
  echo 'PASS logical snapshot restore, migration checksums, quarantined private fixture bytes and Admin recovery status.'
 else
  record_failure 'logical restore' "$?"
 fi
else
 record_failure 'logical backup' "$?"
fi
fi
if "$browser"; then
 if ! "$certificates_only"; then
 export E2E_BASE_URL="$APP_BASE_URL" AKUS_REQUIRE_ACCOUNTS=1
 for role in ADMIN FACULTY DRC_HEAD HOD PRINCIPAL; do export "AKUS_E2E_${role}_STATE=$root/$role.json"; done
 node_modules/.bin/playwright install chromium
 if ! "$core_only"; then npm run test:e2e || record_failure 'public and five-role browser checks' "$?"; fi
 export AKUS_E2E_REVIEW_CASE="$root/review-cases.json" AKUS_E2E_TRANSFER_CASE="$root/transfer.json"
 export AKUS_E2E_PROVISIONING_CASE="$root/provisioning.json"
 export AKUS_E2E_AUTHORITY_CASES="$root/authority.json"
 export AKUS_E2E_WORKFLOW_INPUT="$root/workflows.json" AKUS_E2E_DEPARTMENT_FILE="$root/departments.csv" AKUS_E2E_DEPARTMENT_CODE=TBROWSER
 record_id(){ node -e "console.log(require(process.argv[1])[process.argv[2]])" "$root/browser-records.json" "$1"; }
 AKUS_NATIVE_OFFERING=$(record_id offering)
 AKUS_E2E_REPORT_YEAR=$(record_id year)
 AKUS_E2E_REPORT_STAFF=$(record_id staff)
 AKUS_E2E_REPORT_DEPARTMENT=$(record_id department)
 export AKUS_NATIVE_OFFERING AKUS_E2E_REPORT_YEAR AKUS_E2E_REPORT_STAFF AKUS_E2E_REPORT_DEPARTMENT
 general_cases=(--grep-invert 'effective year activation|certificates.spec')
 if "$admin_only"; then
  general_cases+=(--grep 'Admin imports a roster workbook|Admin provisions|official correction reaches|Admin previews|transferred pending application|DRC recommendation survives delegated' --output=test-results/admin-workflows)
 elif "$core_only" && [[ -n ${AKUS_CORE_GREP:-} ]]; then
  general_cases+=(--grep "$AKUS_CORE_GREP" --output=test-results/focused-workflows)
 fi
 env -u DATABASE_URL TEST_DATABASE_URL="$DATABASE_URL" AKUS_E2E_EVIDENCE_DIR="$EVIDENCE_STORAGE_PATH" npm run test:workflows -- "${general_cases[@]}" || record_failure 'authenticated mutation workflows' "$?"
 if "$admin_only"; then
  AKUS_REQUIRE_ADMIN_INVENTORY=1 npm run test:e2e -- --grep 'ADMIN institutional session|Admin page inventory' --output=test-results/admin-e2e || record_failure 'Admin dashboard and full route inventory' "$?"
 fi
 if "$core_only"; then
  if (( ${#failed[@]} )); then exit 1; fi
  exit 0
 fi
 export TEST_DATABASE_URL="${DATABASE_URL%/*}/akus_test_rollover" AKUS_E2E_ROLLOVER_CASE="$root/rollover.json"
 node tests/workflows/rollover-fixture.ts
 env -u DATABASE_URL AKUS_E2E_EVIDENCE_DIR="$root/rollover-evidence" npm run test:workflows -- --grep 'effective year activation' --output=test-results/rollover || record_failure 'year rollover' "$?"
 fi
 export CLAMDSCAN_CONFIG="$root/clamd.conf"
 mkdir -m 700 "$root/signatures"
 node -e "console.log('AKUS.Acceptance:0:*:'+Buffer.from('AKUS_BENIGN_SCANNER_DETECTION_CONTROL').toString('hex'))" > "$root/signatures/acceptance.ndb"
 printf 'LocalSocket %s/clamd.sock\nLocalSocketMode 0600\nDatabaseDirectory %s/signatures\nForeground yes\n' "$root" "$root" > "$CLAMDSCAN_CONFIG"
 if [[ -n ${AKUS_TEST_CLAM_CERTS:-} ]]; then
  printf 'CVDCertsDirectory %s\n' "$AKUS_TEST_CLAM_CERTS" >> "$CLAMDSCAN_CONFIG"
 fi
 clamd --config-file="$CLAMDSCAN_CONFIG" > "$root/clamd.log" 2>&1 &
 scanner_pid=$!
 for ((i=0;i<60;i++)); do
  [[ -S "$root/clamd.sock" ]] && break
  if ! kill -0 "$scanner_pid" 2>/dev/null; then cat "$root/clamd.log" >&2; exit 1; fi
  sleep .25
 done
 node tests/integration/scanner.ts
 export TEST_DATABASE_URL="${DATABASE_URL%/*}/akus_test_certificates" AKUS_E2E_CERTIFICATE_CASES="$root/certificates.json"
 node tests/workflows/certificate-fixture.ts
 export AKUS_E2E_FACULTY_STATE="$root/CERTDUAL.json" AKUS_E2E_DRC_HEAD_STATE="$root/CERTDRC.json"
 env -u DATABASE_URL AKUS_E2E_EVIDENCE_DIR="$root/certificate-evidence" npm run test:workflows -- certificates.spec.ts --output=test-results/certificates || record_failure 'certificate workflows' "$?"
fi
if (( ${#failed[@]} )); then printf 'Unsuccessful native verification phase: %s\n' "${failed[@]}" >&2; exit 1; fi
