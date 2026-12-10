"""The routes for the two files this app edits: read, save, preview, backups.

services.yaml and bookmarks.yaml answer the same requests at different URLs,
so each is a FileApi with its own store.
"""

from flask import Blueprint, jsonify, request

from yaml_store import FileChanged

GONE = "That backup is gone. Reload the list."


def refuse(error, status, **more):
    return jsonify({"error": str(error), **more}), status


class FileApi:
    def __init__(self, kind, get_store, serialize, keep_days):
        self.kind = kind
        self.get_store = get_store
        self.serialize = serialize
        self.keep_days = keep_days

    def blueprint(self, url, base):
        """The file itself at `url`, everything else under `base`."""
        bp = Blueprint(self.kind, __name__)
        for rule, view, method in (
            (url, self.read, "GET"),
            (url, self.save, "POST"),
            (base + "/preview", self.preview, "POST"),
            (base + "/backups", self.backups, "GET"),
            (base + "/backups/<name>", self.backup, "GET"),
            (base + "/backups/restore", self.restore, "POST"),
        ):
            bp.add_url_rule(rule, view.__name__, view, methods=[method])
        return bp

    def read(self):
        store = self.get_store()
        try:
            return jsonify(store.load())
        except FileNotFoundError:
            # Not a dead end: the page offers to find the file, or to start one.
            error = "No %s.yaml at %s" % (self.kind, store.path)
            return refuse(error, 404, missing_file=True, path=store.path)
        except Exception as exc:  # noqa: BLE001 - surface parse errors to the page
            return refuse(exc, 500)

    def save(self):
        payload = request.get_json(silent=True)
        if not payload or "groups" not in payload:
            return refuse("Expected JSON with a 'groups' array", 400)
        store = self.get_store()
        try:
            backup = store.save(payload, payload.get("mtime"))
            return jsonify({"ok": True, "backup": backup, **store.contents()})
        except FileChanged:
            error = "%s.yaml changed on disk after you opened it." % self.kind
            return refuse(error, 409, changed_on_disk=True)
        except ValueError as exc:
            return refuse(exc, 400)
        except Exception as exc:  # noqa: BLE001
            return refuse(exc, 500)

    def preview(self):
        """The YAML a save would write, without writing it."""
        try:
            return jsonify({"yaml": self.serialize(request.get_json(silent=True) or {})})
        except Exception as exc:  # noqa: BLE001
            return refuse(exc, 400)

    def backups(self):
        store = self.get_store()
        store.prune()  # purge expired backups when the list is opened
        return jsonify({"backups": store.list_backups(), "keep_days": self.keep_days})

    def backup(self, name):
        try:
            return jsonify({"name": name, "yaml": self.get_store().backup_text(name)})
        except FileNotFoundError:
            return refuse(GONE, 404)

    def restore(self):
        name = (request.get_json(silent=True) or {}).get("name")
        if not name:
            return refuse("Expected 'name'", 400)
        try:
            self.get_store().restore(name)
            return jsonify({"ok": True})
        except FileNotFoundError:
            return refuse(GONE, 404)
        except ValueError as exc:
            return refuse(exc, 400)
