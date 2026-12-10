"""Addresses for the page's own files that change when the file does.

A browser may keep a copy of a script and use it again, even across a reload.
After an update that meant one of last version's scripts running in this
version's page, and the page stopped before drawing anything. The scripts load
each other by name, so the import map turns every name into an address with the
file's contents in it: a new version can't be given an old copy.
"""

import hashlib
import os

from flask import current_app, url_for

_hashes = {}  # path -> (mtime, size, short hash)


def _version(filename):
    full = os.path.join(current_app.static_folder, filename)
    try:
        st = os.stat(full)
    except OSError:
        return "0"
    known = _hashes.get(full)
    if not known or known[:2] != (st.st_mtime, st.st_size):
        with open(full, "rb") as fh:
            known = (st.st_mtime, st.st_size, hashlib.sha256(fh.read()).hexdigest()[:12])
        _hashes[full] = known
    return known[2]


def static_url(filename):
    return url_for("static", filename=filename, v=_version(filename))


def import_map():
    """{"imports": {"/static/js/x.js": "/static/js/x.js?v=..."}} for every module."""
    folder = os.path.join(current_app.static_folder, "js")
    names = sorted(name for name in os.listdir(folder) if name.endswith(".js"))
    return {"imports": {url_for("static", filename=f"js/{name}"): static_url(f"js/{name}") for name in names}}
