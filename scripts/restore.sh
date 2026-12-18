#!/usr/bin/env bash
# Puts a backup (.github/workflows/backup.yml) into an EMPTY project whose migrations have been
# applied, then checks that every table has as many rows as the backup.
#
#   age --decrypt --identity key.txt --output backup.dump sambhal-2027-01-01.dump.age
#   supabase link --project-ref <new project> && supabase db push
#   bash scripts/restore.sh backup.dump "<database address>"
#
# Files aren't in the backup, and neither are the functions' secrets or the vault.
set -euo pipefail
dump=${1:?the backup file} url=${2:?the database address}
image=${PG_IMAGE:-postgres:17-alpine}  # any image with the PostgreSQL 17 client

# The local stack listens on this computer; the client runs in a container
url=${url/127.0.0.1/host.docker.internal}
pg() { docker run --rm -i --add-host=host.docker.internal:host-gateway -e URL="$url" "$image" "$@"; }

people=$(pg sh -c 'psql "$URL" -Atc "select count(*) from auth.users"')
if [ "$people" != 0 ]; then
  echo "This project has $people accounts. Restore only into an empty one." >&2
  exit 1
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# Supabase's own bookkeeping stays as the new project has it
# The counters (SEQUENCE SET) matter as much as the rows: phones sync by sync_seq, and one that
# started again from 1 would hide every new change from them.
pg pg_restore --list < "$dump" | grep -E 'TABLE DATA|SEQUENCE SET' | grep -v 'auth schema_migrations' > "$work/list"
{
  # Rows go in as they were: no triggers, no foreign key order to mind. All or nothing.
  echo 'begin; set local session_replication_role = replica;'
  # What the migrations and seed put there comes from the backup instead
  awk '$4 == "TABLE" && $6 == "public" { printf "delete from public.\"%s\";\n", $7 }' "$work/list"
  docker run --rm -i -v "$work:/work:ro" "$image" sh -c \
    'cat > /tmp/d && pg_restore --data-only --use-list=/work/list --file=- /tmp/d' < "$dump" |
    grep -v '^SET transaction_timeout'
  echo 'commit;'
} > "$work/restore.sql"
pg sh -c 'psql "$URL" -q -v ON_ERROR_STOP=1 > /dev/null' < "$work/restore.sql"

# Count the rows in the backup's COPY blocks, and in the database
awk '/^COPY / { t = $2; n[t] = 0; copying = 1; next } /^\\\.$/ { copying = 0; next } copying { n[t]++ }
  END { for (t in n) print t, n[t] }' "$work/restore.sql" | sort > "$work/expected"
awk '{ printf "%sselect '\''%s'\'' t, count(*) n from %s", (NR > 1 ? " union all " : ""), $1, $1 } END { print ";" }' \
  "$work/expected" | pg sh -c 'psql "$URL" -At -F " "' | sort > "$work/found"
if ! diff "$work/expected" "$work/found"; then
  echo 'The restored tables differ from the backup (left: backup, right: database).' >&2
  exit 1
fi
if [ "$(pg sh -c 'psql "$URL" -Atc "select last_value >= (select coalesce(max(server_seq), 0) from public.items) from public.sync_seq"')" != t ]; then
  echo 'sync_seq is behind the rows: phones would miss changes.' >&2
  exit 1
fi
echo "Restored $(awk '{ s += $2 } END { print s }' "$work/found") rows in $(wc -l < "$work/found" | tr -d ' ') tables."
