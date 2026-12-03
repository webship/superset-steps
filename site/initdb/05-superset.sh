#!/bin/sh
# Superset's own metadata in a database of its own beside the shop's, with an account of its own (its password from the
# environment, SUPERSET_META_PASSWORD, never in a file); no other account may connect to it. Superset's docs keep SQLite
# for development only: under gunicorn's threads it answered "database is locked".
set -e
psql -v ON_ERROR_STOP=1 -v meta_password="$SUPERSET_META_PASSWORD" --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
CREATE ROLE superset_meta LOGIN PASSWORD :'meta_password';
CREATE DATABASE superset OWNER superset_meta;
REVOKE CONNECT, TEMPORARY ON DATABASE superset FROM PUBLIC;
SQL
