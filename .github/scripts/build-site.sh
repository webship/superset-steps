#!/usr/bin/env bash
# The test site of this pack for one line of Superset, built at each run:
#   6.1.0   Superset 6.1.0, the latest: http://127.0.0.1:8600
#   5.0.0   Superset 5.0.0, the last of 5: http://127.0.0.1:8601
# Its image: Superset's official image (its default, lean variant, by digest) with the PostgreSQL driver
# (site/Dockerfile). Beside it, on a network of their own, one PostgreSQL 17 (by digest) holding Superset's metadata
# (database superset, account superset_meta) and the shop's data (database shop: orders and products, read by
# superset_reader), both made at its first start (site/initdb). Superset: its schema (superset db upgrade), its admin
# (site/create_admin.py), superset init, then its server: the image's start script's own gunicorn command, run itself
# under an init, so that a stop reaches gunicorn (the script runs it from bash without exec, so as the first process it
# never passes a stop on, and under an init it dies alone). Its settings: site/superset_config.py (the metadata's
# address, and Superset's own content security policy less the telemetry pixel's origins). Then its content, through
# the REST API (site/first-run.js).
# The passwords come from the environment and go to each container by their names, never on a command line, each
# container getting only its own: SUPERSET_SECRET_KEY, SUPERSET_ADMIN_PASSWORD, SUPERSET_META_PASSWORD,
# SHOP_OWNER_PASSWORD and SHOP_READER_PASSWORD (SUPERSET_ADMIN_USERNAME: admin).
#
#   bash .github/scripts/build-site.sh 6.1.0|5.0.0
set -euo pipefail
LINE="${1:-6.1.0}"
case "${LINE}" in
  6.1.0) PORT=8600 ; IMAGE='docker.io/apache/superset@sha256:16b50bbef6648912a79e3293d418fefa743ce555d36c5af6b85d859119ed7f88' ;;
  5.0.0) PORT=8601 ; IMAGE='docker.io/apache/superset@sha256:09735adaae3945c5a8fabbeca31a7954c8c74de195702ba61622aee8604d5c55' ;;
  *) echo "No line ${LINE}: the test sites have 6.1.0 and 5.0.0." ; exit 1 ;;
esac
POSTGRES='docker.io/library/postgres@sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73'
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
for name in SUPERSET_SECRET_KEY SUPERSET_ADMIN_PASSWORD SUPERSET_META_PASSWORD SHOP_OWNER_PASSWORD SHOP_READER_PASSWORD ; do
  [ -n "${!name:-}" ] || { echo "Set ${name} first: the test site takes it from the environment (and the suite, for the admin and the reader)." ; exit 1 ; }
done
export SUPERSET_ADMIN_USERNAME="${SUPERSET_ADMIN_USERNAME:-admin}"
export POSTGRES_PASSWORD="${SHOP_OWNER_PASSWORD}"
TAG="${LINE//./-}" ; NET="superset-steps-${TAG}" ; APP="superset-steps-${TAG}" ; DB="superset-steps-${TAG}-db" ; BUILT="superset-steps:${LINE}"
now() { date +%s.%N ; }
took() { python3 -c "import sys; print(round(float(sys.argv[2]) - float(sys.argv[1]), 1))" "$1" "$(now)" ; }

docker rm -f "${APP}" "${DB}" > /dev/null 2>&1 || true
docker network inspect "${NET}" > /dev/null 2>&1 || docker network create "${NET}" > /dev/null

s=$(now)
docker build -q --build-arg "SUPERSET_IMAGE=${IMAGE}" -t "${BUILT}" "${ROOT}/site" > /dev/null
echo "Superset ${LINE}: its image with the PostgreSQL driver, ${BUILT}, in $(took "${s}") s."

docker run -d --name "${DB}" --network "${NET}" --network-alias shop -e POSTGRES_DB=shop -e POSTGRES_USER=shop \
  -e POSTGRES_PASSWORD -e SHOP_READER_PASSWORD -e SUPERSET_META_PASSWORD \
  -v "${ROOT}/site/initdb:/docker-entrypoint-initdb.d:ro" "${POSTGRES}" > /dev/null
# Ready once it answers over TCP: while its first start loads site/initdb, it listens on its socket alone.
q() { docker exec "${DB}" psql -h 127.0.0.1 -U shop -tAc "$2" "$1" 2> /dev/null ; }
ready=''
for i in $(seq 1 120) ; do
  if q shop 'select count(*) from orders' | grep -qx 25 && q superset 'select 1' | grep -qx 1 ; then ready=1 ; break ; fi
  sleep 1
done
[ -n "${ready}" ] || { docker logs --tail 30 "${DB}" ; echo "The PostgreSQL of the test site did not come up." ; exit 1 ; }
echo "Its PostgreSQL: the shop's orders by region $(q shop 'select region, count(*) from orders group by region order by region' | tr '\n' ' ')and its metadata's database."

SETTINGS=(-e SUPERSET_SECRET_KEY -e SUPERSET_META_PASSWORD -e SUPERSET_CONFIG_PATH=/app/site/superset_config.py -v "${ROOT}/site:/app/site:ro")
in_superset() { docker run --rm --network "${NET}" "${SETTINGS[@]}" "$@" < /dev/null ; }
s=$(now)
in_superset "${BUILT}" superset db upgrade > "${ROOT}/site-upgrade.log" 2>&1 || { tail -20 "${ROOT}/site-upgrade.log" ; echo "superset db upgrade failed." ; exit 1 ; }
in_superset -e SUPERSET_ADMIN_USERNAME -e SUPERSET_ADMIN_PASSWORD "${BUILT}" python /app/site/create_admin.py > "${ROOT}/site-admin.log" 2>&1 \
  || { tail -20 "${ROOT}/site-admin.log" ; echo "The admin was not made." ; exit 1 ; }
in_superset "${BUILT}" superset init > "${ROOT}/site-init.log" 2>&1 || { tail -20 "${ROOT}/site-init.log" ; echo "superset init failed." ; exit 1 ; }
echo "Its schema, its admin ($(tail -1 "${ROOT}/site-admin.log")) and superset init in $(took "${s}") s."

s=$(now)
docker run -d --name "${APP}" --init --network "${NET}" "${SETTINGS[@]}" -p "127.0.0.1:${PORT}:8088" "${BUILT}" \
  sh -c 'exec gunicorn --bind 0.0.0.0:8088 --access-logfile - --error-logfile - --workers 1 --worker-class gthread --threads 20 --log-level info --timeout 60 --keep-alive 2 --max-requests 0 --max-requests-jitter 0 --limit-request-line 0 --limit-request-field_size 0 "$FLASK_APP"' > /dev/null
up=''
for i in $(seq 1 240) ; do
  [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/health" || true)" = 200 ] && { up=1 ; break ; }
  sleep 0.5
done
[ -n "${up}" ] || { docker logs --tail 40 "${APP}" ; echo "Superset ${LINE} did not answer at http://127.0.0.1:${PORT}/health." ; exit 1 ; }
echo "Its server answers at http://127.0.0.1:${PORT} after $(took "${s}") s."

node "${ROOT}/site/first-run.js" "http://127.0.0.1:${PORT}"
echo "The test site of Superset ${LINE} is up: http://127.0.0.1:${PORT}"
