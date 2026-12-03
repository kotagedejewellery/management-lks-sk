#!/usr/bin/env bash
set -eu

project_root=$(cd "$(dirname "$0")/.." && pwd)
case "${OSTYPE:-}" in msys*|cygwin*) project_root=$(cd "$project_root" && pwd -W); export MSYS_NO_PATHCONV=1;; esac
network="lks-history-test-$$"
database="lks-history-db-$$"
network_created=0
database_started=0
cleanup() {
  if [ "$database_started" = 1 ]; then docker stop "$database" >/dev/null; fi
  if [ "$network_created" = 1 ]; then docker network rm "$network" >/dev/null; fi
}
trap cleanup EXIT

docker image inspect lks-santri-karya-app:latest >/dev/null
docker image inspect postgres:18-alpine >/dev/null
docker network create "$network" >/dev/null
network_created=1
docker run -d --rm --name "$database" --network "$network" --tmpfs /var/lib/postgresql \
  -e POSTGRES_DB=lks_history_test -e POSTGRES_USER=lks_test -e POSTGRES_PASSWORD=lks_test postgres:18-alpine >/dev/null
database_started=1
ready=0
for attempt in $(seq 1 60); do
  if docker exec "$database" pg_isready -U lks_test -d lks_history_test >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
[ "$ready" = 1 ] || { echo 'Database uji tidak siap.' >&2; exit 1; }

# Skip the legacy file-deleting migration only on this new, disposable test database.
docker exec -i "$database" psql -v ON_ERROR_STOP=1 -U lks_test -d lks_history_test <<'SQL'
CREATE TABLE migrations (id serial PRIMARY KEY, migration varchar(255) NOT NULL, batch integer NOT NULL);
INSERT INTO migrations (migration, batch) VALUES ('2026_10_15_000002_remove_legacy_signature_uploads', 0);
SQL

docker run --rm --network "$network" \
  --mount "type=bind,src=$project_root/backend,dst=/workspace/backend,readonly" -w /workspace/backend \
  -e APP_ENV=testing -e APP_KEY=base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= \
  -e DB_CONNECTION=pgsql -e DB_HOST="$database" -e DB_PORT=5432 -e DB_DATABASE=lks_history_test \
  -e DB_USERNAME=lks_test -e DB_PASSWORD=lks_test -e CACHE_STORE=array -e SESSION_DRIVER=array \
  -e LARAVEL_STORAGE_PATH=/tmp/lks-history-storage lks-santri-karya-app:latest \
  sh -c 'mkdir -p /tmp/lks-history-storage/framework/cache /tmp/lks-history-storage/framework/sessions /tmp/lks-history-storage/framework/views /tmp/lks-history-storage/logs /tmp/lks-history-storage/app/private; php artisan migrate --force --no-interaction && php vendor/bin/phpunit --do-not-record-test-run-history tests/Unit/LksSpreadsheetWriterTest.php && php vendor/bin/phpunit --do-not-record-test-run-history tests/Feature/Lks/PersonalChecklistHistoryTest.php && php vendor/bin/phpunit --do-not-record-test-run-history tests/Feature/Lks/SummaryVerificationTest.php && php vendor/bin/phpunit --do-not-record-test-run-history tests/Feature/Lks/ScopedPeriodPdfTest.php && php vendor/bin/phpunit --do-not-record-test-run-history tests/Feature/Lks/PeriodSpreadsheetTest.php'
