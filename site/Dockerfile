# The test site's image: Superset's official image (its default, lean variant, by digest) with the one database driver
# the site's Postgres needs, which the lean image does not carry. Superset's docs ask for such an image of one's own.
ARG SUPERSET_IMAGE
FROM ${SUPERSET_IMAGE}
USER root
RUN uv pip install --python /app/.venv/bin/python --no-cache psycopg2-binary==2.9.13
USER superset
