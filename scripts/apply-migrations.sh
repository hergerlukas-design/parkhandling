#!/usr/bin/env bash
# Spielt alle Migrationen aus supabase/migrations/, die in der Datenbank noch fehlen, der Reihe nach ein
# und trägt sie in supabase_migrations.schema_migrations ein. NUR für die Dev-Umgebung
# (.github/workflows/deploy-dev.yml); Live-Migrationen werden weiterhin von Hand eingespielt.
#
# Abgleich über den Namen wie in check-migrations.sh. Jede Migration läuft in einer eigenen
# Transaktion: Schlägt sie fehl, bleibt die Datenbank auf dem Stand davor und das Skript bricht ab.
#
# Sicherung: läuft nur gegen eine Datenbank mit settings.environment = "dev" (siehe supabase/dev/settings.sql).
# Aufruf: DATABASE_URL=postgresql://… ./scripts/apply-migrations.sh
set -euo pipefail
cd "$(dirname "$0")/.."

: "${DATABASE_URL:?DATABASE_URL fehlt}"
PSQL=(psql "$DATABASE_URL" -X -q --no-psqlrc -v ON_ERROR_STOP=1)

env_marker="$("${PSQL[@]}" -A -t -c "select value #>> '{}' from public.settings where key = 'environment'")"
if [ "$env_marker" != "dev" ]; then
  echo "::error::Datenbank ist nicht als Dev-Umgebung markiert (settings.environment = \"dev\"). Abbruch – dieses Skript ist nur für Dev."
  exit 1
fi

applied="$("${PSQL[@]}" -A -t -c "select name from supabase_migrations.schema_migrations")"

count=0
for f in supabase/migrations/*.sql; do
  file="${f##*/}"
  base="${file%.sql}"
  version="${base%%_*}"
  name="${base#*_}"
  if grep -qxF "$name" <<<"$applied"; then
    continue
  fi
  echo "→ Migration ${file}"
  {
    echo 'begin;'
    echo "\\i ${f}"
    echo "insert into supabase_migrations.schema_migrations (version, name, statements, created_by)"
    echo "values (:'version', :'name', array[:'content'], 'deploy-dev');"
    echo 'commit;'
  } | "${PSQL[@]}" -v version="$version" -v name="$name" -v content="$(cat "$f")"
  count=$((count + 1))
done

echo "✓ ${count} Migration(en) eingespielt, Datenbank auf dem Stand des Repos."
