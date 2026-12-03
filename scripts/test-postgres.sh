#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$(mktemp -d "${TMPDIR:-/tmp}/akus-db-test.XXXXXXXX")
trap 'rm -rf -- "$root"' EXIT
bin=$(pg_config --bindir)
"$bin/initdb" -D "$root/data" --no-locale --encoding=UTF8 --auth-local=peer --auth-host=scram-sha-256 > "$root/init.log"
run_sql() {
  "$bin/postgres" --single -j -D "$root/data" postgres > "$root/result" 2> "$root/log"
  if grep -Eq '(ERROR|FATAL|PANIC):' "$root/log"; then cat "$root/log" >&2; return 1; fi
}
run_sql <<< "SELECT to_regnamespace('akus') IS NULL AS fresh;"
grep -q 'fresh = "t"' "$root/result"
files=(database/migrations/*.sql)
{
  echo 'BEGIN; CREATE SCHEMA akus; SET LOCAL search_path=akus,pg_catalog; CREATE TABLE migration_history(id text PRIMARY KEY, checksum char(64) NOT NULL, applied_at timestamptz NOT NULL DEFAULT now());'
  for file in "${files[@]}"; do
    cat "$file"
    digest=$(sha256sum < "$file" | cut -d' ' -f1)
    printf "INSERT INTO migration_history VALUES ('%s','%s');\n" "${file##*/}" "$digest"
  done
  echo 'COMMIT;'
} | run_sql
run_sql <<< 'SELECT count(*) AS applied FROM akus.migration_history;'
grep -q "applied = \"${#files[@]}\"" "$root/result"
echo "PASS ${#files[@]} migrations persisted across PostgreSQL restart."
if [[ "${1:-}" == "--queries" ]]; then
 node scripts/check-query-syntax.mjs > "$root/queries.sql"
 { echo 'SET search_path=akus,pg_catalog;'; cat "$root/queries.sql"; } | run_sql
 echo 'PASS static SQL statements analyzed against the actual migrated schema.'
fi
shopt -s nullglob
for file in tests/integration/*.sql; do
  { echo 'BEGIN; SET LOCAL search_path=akus,pg_catalog;'; cat "$file"; echo 'ROLLBACK;'; } | run_sql
  echo "PASS $file"
done
run_sql <<< 'SELECT count(*) AS operational_rows FROM akus.staff_members;'
grep -q 'operational_rows = "0"' "$root/result"
echo 'PASS test fixtures rolled back.'
# The backend has exited cleanly. This binary backup drill applies only to this private, offline cluster.
tar -C "$root" -cf "$root/cluster.tar" data
sha256sum "$root/cluster.tar" > "$root/cluster.sha256"
sha256sum --status -c "$root/cluster.sha256"
mkdir "$root/restored"
tar -C "$root/restored" -xf "$root/cluster.tar"
"$bin/postgres" --single -j -D "$root/restored/data" postgres > "$root/restore-result" 2> "$root/restore-log" <<< 'SELECT count(*) AS restored_migrations FROM akus.migration_history;'
if grep -Eq '(ERROR|FATAL|PANIC):' "$root/restore-log"; then cat "$root/restore-log" >&2; exit 1; fi
grep -q "restored_migrations = \"${#files[@]}\"" "$root/restore-result"
echo 'PASS isolated offline cluster backup restored into a second directory with its migration ledger.'
