# The settings of a test site, read by Superset from SUPERSET_CONFIG_PATH.
#
# - Its secret key from the environment (SUPERSET_SECRET_KEY).
# - Its metadata in a database of its own in PostgreSQL: Superset's docs keep SQLite for development only, and under
#   gunicorn's threads SQLite answered "database is locked". The address from the environment (SUPERSET_META_HOST,
#   _PORT, _DATABASE, _USER: by default the test site's, shop:5432/superset as superset_meta), the password too
#   (SUPERSET_META_PASSWORD), never in a file.
# - No telemetry: the pages load a pixel (Scarf) that SCARF_ANALYTICS=false does not turn off in the official images,
#   whose frontend decides it when it is built. Superset's own content security policy of the line is kept, with the
#   pixel's origins (the sources naming scarf.sh) left out, so the browser refuses the pixel before sending it. Nothing
#   else of the policy changes.
import copy
import os
from urllib.parse import quote

from superset import config as _defaults  # Superset's own defaults, read before this file is

SECRET_KEY = os.environ['SUPERSET_SECRET_KEY']

SQLALCHEMY_DATABASE_URI = 'postgresql+psycopg2://%s:%s@%s:%s/%s' % (
    quote(os.environ.get('SUPERSET_META_USER', 'superset_meta'), safe=''),
    quote(os.environ['SUPERSET_META_PASSWORD'], safe=''),
    os.environ.get('SUPERSET_META_HOST', 'shop'),
    os.environ.get('SUPERSET_META_PORT', '5432'),
    os.environ.get('SUPERSET_META_DATABASE', 'superset'),
)

_TELEMETRY = ('scarf.sh',)


def _without_telemetry(talisman):
    talisman = copy.deepcopy(talisman)
    policy = talisman.get('content_security_policy') or {}
    for directive, sources in list(policy.items()):
        if isinstance(sources, list):
            policy[directive] = [s for s in sources if not any(o in s for o in _TELEMETRY)]
    return talisman


TALISMAN_CONFIG = _without_telemetry(_defaults.TALISMAN_CONFIG)
TALISMAN_DEV_CONFIG = _without_telemetry(_defaults.TALISMAN_DEV_CONFIG)
