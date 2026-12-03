#!/bin/sh
# Loads the shop's data with the reader's password from the environment (SHOP_READER_PASSWORD), never in a file.
set -e
psql -v ON_ERROR_STOP=1 -v reader_password="$SHOP_READER_PASSWORD" --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f /docker-entrypoint-initdb.d/shop.sql.in
