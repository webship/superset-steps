# The test site's admin, made through Superset's own security manager: its user name from SUPERSET_ADMIN_USERNAME
# (admin by default), its password from SUPERSET_ADMIN_PASSWORD, never on a command line. Run once the schema is up
# (superset db upgrade), before superset init; a second run sets the password again.
import os

from superset.app import create_app

app = create_app()
with app.app_context():
    from superset import security_manager as sm

    username = os.environ.get('SUPERSET_ADMIN_USERNAME', 'admin')
    password = os.environ['SUPERSET_ADMIN_PASSWORD']
    user = sm.find_user(username=username)
    if user is None:
        made = sm.add_user(username, 'Webship', 'Admin', f'{username}@example.com', sm.find_role('Admin'), password=password)
        print(f'{username} made' if made else f'{username} not made')
    else:
        sm.reset_password(user.id, password)
        print(f'{username} there; its password set again')
