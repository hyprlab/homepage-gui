"""The app, imported once against a throwaway config directory.

app.py reads its paths from the environment at import time, so they are set
here before anything imports it. Each test starts with no services.yaml, no
bookmarks.yaml and nothing chosen in the app.
"""

import os
import shutil
import tempfile
from pathlib import Path

import pytest

ROOT = Path(tempfile.mkdtemp(prefix="homepage-gui-tests-"))
CONFIG = ROOT / "config"
for name in ("SERVICES_PATH", "BOOKMARKS_PATH", "BACKUP_DIR", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"):
    os.environ.pop(name, None)
os.environ.update(
    HOMEPAGE_CONFIG_DIR=str(CONFIG),
    DATA_DIR=str(ROOT / "data"),
    ICONS_DIR=str(ROOT / "icons"),
    ICON_CACHE_DIR=str(ROOT / "icon-cache"),
    DOCKER_SOCK=str(ROOT / "no-docker.sock"),
    SECRET_KEY="tests",
)

PASSWORD = "correct horse"


def pytest_unconfigure():
    shutil.rmtree(ROOT, ignore_errors=True)


@pytest.fixture
def config():
    shutil.rmtree(CONFIG, ignore_errors=True)
    CONFIG.mkdir(parents=True)
    return CONFIG


@pytest.fixture
def app(config):
    import app as module
    from models import User, db

    module.settings.set(services_path=None)
    with module.app.app_context():
        if not User.query.first():
            user = User(username="admin", is_admin=True)
            user.set_password(PASSWORD)
            db.session.add(user)
            db.session.commit()
    return module


@pytest.fixture
def client(app):
    """Signed in, with the CSRF header on every request."""
    client = app.app.test_client()
    client.get("/login")
    with client.session_transaction() as session:
        token = session["_csrf"]
    client.environ_base["HTTP_X_CSRF"] = token
    assert client.post("/login", data={"username": "admin", "password": PASSWORD}).status_code == 302
    return client
