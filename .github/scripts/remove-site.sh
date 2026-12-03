#!/usr/bin/env bash
# Removes the test site of one line (its two containers and their network); with --images, its image too (the official
# images it was built from stay: docker rmi them by their digests).
#
#   bash .github/scripts/remove-site.sh 6.1.0|5.0.0 [--images]
set -uo pipefail
LINE="${1:-6.1.0}"
case "${LINE}" in
  6.1.0|5.0.0) ;;
  *) echo "No line ${LINE}: the test sites have 6.1.0 and 5.0.0." ; exit 1 ;;
esac
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TAG="${LINE//./-}"
docker rm -f "superset-steps-${TAG}" "superset-steps-${TAG}-db" > /dev/null 2>&1
docker network rm "superset-steps-${TAG}" > /dev/null 2>&1
rm -f "${ROOT}/site-upgrade.log" "${ROOT}/site-admin.log" "${ROOT}/site-init.log"
[ "${2:-}" = --images ] && docker rmi "superset-steps:${LINE}" > /dev/null 2>&1
echo "The test site of Superset ${LINE} is removed."
