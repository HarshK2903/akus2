#!/usr/bin/env bash
# Persistent, workspace-owned verification cluster. No connection URL or live data is accepted.
set -euo pipefail
umask 077
case "${1:-}" in status|migrate|test) mode=$1;; *) echo 'Use status, migrate or test.' >&2; exit 2;; esac
workspace=$(pwd -P)
area="$workspace/.local/verification-postgres"
data="$area/data"
marker="$area/isolated-test-cluster"
bin=$(pg_config --bindir)
if [[ -L "$workspace/.local" || -L "$area" ]]; then echo 'Refusing a linked verification directory.' >&2; exit 1; fi
if [[ ! -d "$area" ]]; then
 if [[ $mode == status ]]; then echo 'Persistent local verification cluster has not been created.'; exit; fi
 mkdir -p "$workspace/.local"
 mkdir "$area"
 printf '%s\n' "$workspace" > "$marker"
fi
if [[ -L "$marker" || ! -O "$marker" || $(cat "$marker") != "$workspace" || -L "$data" ]]; then
 echo 'Unrecognized verification directory. Inspect it before continuing.' >&2; exit 1
fi
exec 9>"$area/verification.lock"
flock -n 9 || { echo 'Another local verification process is using the cluster.' >&2; exit 1; }
if [[ ! -d "$data" ]]; then
 if [[ $mode == status ]]; then echo 'Persistent verification data directory has not been initialized.'; exit; fi
 "$bin/initdb" -D "$data" --no-locale --encoding=UTF8 --auth-local=peer --auth-host=scram-sha-256 >"$area/init.log"
fi
if [[ -f "$data/postmaster.pid" ]]; then echo 'The verification cluster is already running. Inspect the owning process.' >&2; exit 1; fi
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
sql(){
 "$bin/postgres" --single -j -D "$data" postgres >"$tmp/out" 2>"$tmp/log"
 if grep -Eq '(ERROR|PANIC|FATAL):' "$tmp/log"; then cat "$tmp/log" >&2; return 1; fi
}
sql <<<"BEGIN READ ONLY; SELECT to_regnamespace('akus') IS NULL AS fresh,to_regclass('akus.migration_history') IS NOT NULL AS ledger; COMMIT;"
if ! grep -q 'ledger = "t"' "$tmp/out"; then
 if ! grep -q 'fresh = "t"' "$tmp/out"; then echo 'Existing namespace has no recognized ledger.' >&2; exit 1; fi
 if [[ $mode != migrate ]]; then echo 'Local verification schema has not been migrated.'; exit 1; fi
 sql <<<"BEGIN; CREATE SCHEMA akus; CREATE TABLE akus.migration_history(id text PRIMARY KEY,checksum char(64) NOT NULL,applied_at timestamptz NOT NULL DEFAULT now()); COMMIT;"
fi
ledger(){
 sql <<<"BEGIN READ ONLY; SELECT id||' '||checksum AS entry FROM akus.migration_history ORDER BY id; COMMIT;"
 sed -n 's/.*entry = "\([^"]*\)".*/\1/p' "$tmp/out"
}
: > "$tmp/expected"
ledger > "$tmp/applied"
mapfile -t applied < "$tmp/applied"
files=(database/migrations/*.sql)
if (( ${#applied[@]} > ${#files[@]} )); then echo 'The local ledger contains unknown migrations.' >&2; exit 1; fi
for i in "${!files[@]}"; do
 file=${files[i]}
 name=${file##*/}
 [[ $name =~ ^[0-9]{3}_[a-z_]+\.sql$ ]] || { echo 'Invalid migration filename.' >&2; exit 1; }
 digest=$(sha256sum < "$file" | cut -d' ' -f1)
 printf '%s %s\n' "$name" "$digest" >> "$tmp/expected"
 if (( i < ${#applied[@]} )); then
  if [[ "${applied[i]}" != "$name $digest" ]]; then echo "Migration ledger disagreement at $name." >&2; exit 1; fi
 elif [[ $mode == migrate ]]; then
  {
   echo 'BEGIN; SET LOCAL search_path=akus,pg_catalog;'
   cat "$file"
   printf "\nINSERT INTO migration_history(id,checksum) VALUES('%s','%s');\nCOMMIT;\n" "$name" "$digest"
  } | sql
  echo "Applied $name"
 else
  echo "Pending $name"
  if [[ $mode == test ]]; then echo 'Migrate the isolated cluster before running cases.' >&2; exit 1; fi
 fi
done
ledger > "$tmp/final-ledger"
echo "Persistent isolated PostgreSQL ledger: $(wc -l < "$tmp/final-ledger") applied / ${#files[@]} on disk"
if [[ $mode != status ]]; then
 cmp "$tmp/expected" "$tmp/final-ledger"
fi
if [[ $mode == test ]]; then
 shift
 cases=("$@")
 if (( ${#cases[@]} == 0 )); then cases=(tests/integration/*.sql); fi
 for suite in "${cases[@]}"; do
  [[ $suite =~ ^tests/integration/[a-z_]+\.sql$ && -f $suite ]] || { echo 'Choose an existing integration suite.' >&2; exit 2; }
  { echo 'BEGIN; SET LOCAL search_path=akus,pg_catalog;'; cat "$suite"; echo 'ROLLBACK;'; } | sql
  echo "PASS $suite (rolled back)"
 done
fi
