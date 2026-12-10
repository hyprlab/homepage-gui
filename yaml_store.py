"""Load, save, back up and restore Homepage's services.yaml and bookmarks.yaml.

Every write to either file goes through here: it is validated, the current
file is backed up, and the new one replaces it atomically. Turning the text
into the editor's model and back is yaml_model.py.
"""

import datetime
import os
import shutil
import time

from yaml_model import parse, parse_bookmarks, serialize, serialize_bookmarks, validate


class FileChanged(Exception):
    """The file was written by something else since the page read it."""


class YamlStore:
    """Shared load/save/backup/restore mechanics for a Homepage YAML file.

    `prefix` names both this store's kind and its backups (e.g. "services",
    "bookmarks"), so services and bookmarks backups can share one
    `backup_dir` while staying separately listed, pruned and restored.
    """

    prefix = "config"

    def __init__(self, path, backup_dir, keep=40, keep_days=14):
        self.path = path
        self.backup_dir = backup_dir
        self.keep = keep  # hard cap on number of backups (0 = unlimited)
        self.keep_days = keep_days  # auto-purge backups older than this (0 = forever)
        # Best-effort: a read-only or not-yet-mounted config dir shouldn't stop
        # the app from starting, or from showing the file it can still read.
        # _backup() retries this and surfaces the real error on save.
        try:
            os.makedirs(self.backup_dir, exist_ok=True)
        except OSError:
            pass

    def _parse(self, text):
        raise NotImplementedError

    def _serialize(self, model):
        raise NotImplementedError

    def load(self):
        # Purge expired backups whenever the config is read (i.e. on page load),
        # so old backups age out even without a new save.
        self.prune()
        found = self.contents()
        return {**self._parse(found["text"]), **found}

    def contents(self):
        """The file as it is now: its path, its text, and when it was written."""
        # The time first: a write in between then shows up as a change, where
        # the other way round it would be missed.
        mtime = os.path.getmtime(self.path)
        with open(self.path, encoding="utf-8") as fh:
            return {"path": self.path, "text": fh.read(), "mtime": mtime}

    def save(self, model, mtime=None):
        """Write the model, after a backup. With the mtime the page was given,
        refuse if the file has been written since."""
        if mtime is not None and os.path.exists(self.path) and os.path.getmtime(self.path) != mtime:
            raise FileChanged(self.path)
        text = self._serialize(model)
        ok, err = validate(text)
        if not ok:
            raise ValueError("Generated YAML failed to parse: %s" % err)

        backup_name = self._backup()
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            fh.write(text)
        os.replace(tmp, self.path)
        self._prune()
        return backup_name

    def _backup(self):
        if not os.path.exists(self.path):
            return None
        os.makedirs(self.backup_dir, exist_ok=True)
        stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
        name = "%s-%s.yaml" % (self.prefix, stamp)
        dest = os.path.join(self.backup_dir, name)
        # Avoid clobbering within the same second.
        i = 1
        while os.path.exists(dest):
            name = "%s-%s-%d.yaml" % (self.prefix, stamp, i)
            dest = os.path.join(self.backup_dir, name)
            i += 1
        shutil.copy2(self.path, dest)
        return name

    def prune(self):
        """Delete this store's backups older than keep_days, then enforce the
        count cap.

        `list_backups()` returns newest first (and only this store's own
        backups, by filename prefix), so age handles the time limit and the
        index handles the count cap. Services and bookmarks backups share a
        directory but are pruned independently, so saving one never evicts
        the other's history.
        """
        backups = self.list_backups()
        now = time.time()
        max_age = self.keep_days * 86400 if self.keep_days else None
        for i, b in enumerate(backups):
            too_old = max_age is not None and (now - b["mtime"]) > max_age
            over_cap = bool(self.keep) and i >= self.keep
            if too_old or over_cap:
                try:
                    os.remove(os.path.join(self.backup_dir, b["name"]))
                except OSError:
                    pass

    # Backwards-compatible internal alias.
    _prune = prune

    def list_backups(self):
        items = []
        try:
            names = os.listdir(self.backup_dir)
        except OSError:
            return items
        want = self.prefix + "-"
        for name in names:
            if not name.startswith(want) or not name.endswith(".yaml"):
                continue
            full = os.path.join(self.backup_dir, name)
            try:
                st = os.stat(full)
            except OSError:
                continue
            items.append({"name": name, "mtime": st.st_mtime, "size": st.st_size})
        items.sort(key=lambda x: x["mtime"], reverse=True)
        return items

    def backup_text(self, name):
        # Guard against path traversal, and against reading another store's
        # backup through this one.
        safe = os.path.basename(name)
        if not safe.startswith(self.prefix + "-"):
            raise FileNotFoundError(name)
        full = os.path.join(self.backup_dir, safe)
        if not os.path.isfile(full):
            raise FileNotFoundError(name)
        with open(full, encoding="utf-8") as fh:
            return fh.read()

    def restore(self, name):
        text = self.backup_text(name)
        ok, err = validate(text)
        if not ok:
            raise ValueError("Backup is not valid YAML: %s" % err)
        # Back up current state first, then overwrite.
        self._backup()
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            fh.write(text)
        os.replace(tmp, self.path)
        self._prune()


class ServicesStore(YamlStore):
    prefix = "services"

    def _parse(self, text):
        return parse(text)

    def _serialize(self, model):
        return serialize(model)


class BookmarksStore(YamlStore):
    prefix = "bookmarks"

    def _parse(self, text):
        return parse_bookmarks(text)

    def _serialize(self, model):
        return serialize_bookmarks(model)
