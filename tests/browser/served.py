"""The app as the browser suite runs it: it looks for services.yaml in the config
folder alone. In real use every mount is searched, for up to six seconds; here that
would be the whole of whichever machine the tests run on, GitHub's included."""

import discovery

discovery._real_mount_points = lambda: []

from app import app  # noqa: E402, F401 - gunicorn serves it
