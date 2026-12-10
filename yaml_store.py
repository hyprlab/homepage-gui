"""Load, save, back up and restore Homepage's services.yaml and bookmarks.yaml.

Every write to either file goes through here: it is validated, the current
file is backed up, and the new one replaces it atomically. The page saves every
change by itself, so a round of them shares one backup: the file as it was before
the first. Turning the text into the editor's model and back is yaml_model.py.
"""

import datetime
import os
import re
import shutil
import threading
import time

from yaml_model import parse, parse_bookmarks, serialize, serialize_bookmarks, validate

# A round of changes is over after a minute without one, and a long one is backed
# up along the way.
ROUND_PAUSE = 60.0
ROUND_LENGTH = 600.0


class FileChanged(Exception):
    """The file was written by something else since the page read it."""


class YamlStore:
    """Shared load/save/backup/restore mechanics for a Homepage YAML file.

    `prefix` names both this store's kind and its backups (e.g. "services",
    "bookmarks"), so services and bookmarks backups can share one
    `backup_dir` while staying separately listed, pruned and restored.
    """

    prefix = "config"

    def __init__(self, path, backup_dir, keep=0, keep_days=14):
        self.path = path
        self.backup_dir = backup_dir
        self.keep = keep  # hard cap on number of backups (0 = unlimited)
        self.keep_days = keep_days  # auto-purge backups older than this (0 = forever)
        self._lock = threading.Lock()
        self._round = None  # (mtime it left the file with, when that was, when it was backed up)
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
        """Write the model, after a backup unless this round of changes has one.
        With the mtime the page was given, refuse if the file has been written
        since; without it, what is there is someone else's, and backed up."""
        with self._lock:
            return self._save(model, mtime)

    def _save(self, model, mtime):
        if mtime is not None and os.path.exists(self.path) and os.path.getmtime(self.path) != mtime:
            raise FileChanged(self.path)
        text = self._serialize(model)
        ok, err = validate(text)
        if not ok:
            raise ValueError("Generated YAML failed to parse: %s" % err)

        now = time.monotonic()
        backed_up, name = now, None
        if mtime is not None and self._in_round(now):
            backed_up = self._round[2]
        else:
            name = self._backup()
        self._replace(text)
        self._round = (os.path.getmtime(self.path), now, backed_up)
        self.prune()
        return name

    def _in_round(self, now):
        if not self._round or not os.path.exists(self.path):
            return False
        left_at, last, backed_up = self._round
        same = os.path.getmtime(self.path) == left_at
        return same and now - last < ROUND_PAUSE and now - backed_up < ROUND_LENGTH

    def _replace(self, text):
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            fh.write(text)
        os.replace(tmp, self.path)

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
            too_old = max_age is not None and (now - b["made"]) > max_age
            over_cap = bool(self.keep) and i >= self.keep
            if too_old or over_cap:
                try:
                    os.remove(os.path.join(self.backup_dir, b["name"]))
                except OSError:
                    pass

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
            made = self._made(name, st.st_mtime)
            items.append({"name": name, "mtime": st.st_mtime, "made": made, "size": st.st_size})
        items.sort(key=lambda x: (x["made"], x["mtime"]), reverse=True)
        return items

    def _made(self, name, otherwise):
        """When a backup was made, which is in its name. Its mtime is when that
        version was written: for a file left alone for a month, a month ago."""
        stamp = re.match(r"\d{8}-\d{6}", name.removeprefix(self.prefix + "-"))
        try:
            return datetime.datetime.strptime(stamp.group(), "%Y%m%d-%H%M%S").timestamp()
        except (AttributeError, ValueError):
            return otherwise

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
        with self._lock:
            self._backup()
            self._replace(text)
            self._round = None
            self.prune()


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
