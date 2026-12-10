"""Backups: one for a round of changes, kept for two weeks, then gone by themselves."""

import os
import time
from datetime import datetime, timedelta

import pytest

import backup_purge
import yaml_store
from yaml_store import ServicesStore

DAY = 86400


@pytest.fixture
def store(tmp_path):
    path = tmp_path / "services.yaml"
    path.write_text("- A:\n  - B: {href: one}\n")
    return ServicesStore(str(path), str(tmp_path / "backups"))


def change(store, href):
    found = store.load()
    found["groups"][0]["services"][0]["config"]["href"] = href
    return store.save({"groups": found["groups"]}, found["mtime"])


def texts(store):
    return [store.backup_text(b["name"]) for b in store.list_backups()]


def made(store, days, kind="services"):
    """A backup made that many days ago."""
    stamp = (datetime.now() - timedelta(days=days)).strftime("%Y%m%d-%H%M%S")
    path = os.path.join(store.backup_dir, f"{kind}-{stamp}.yaml")
    with open(path, "w") as fh:
        fh.write("- Old: []\n")
    return os.path.basename(path)


def test_a_round_of_changes_has_one_backup(store):
    assert change(store, "two")
    assert change(store, "three") is None
    assert change(store, "four") is None
    assert len(texts(store)) == 1 and "one" in texts(store)[0]


@pytest.mark.parametrize("limit", ["ROUND_PAUSE", "ROUND_LENGTH"])
def test_the_next_round_has_its_own(store, monkeypatch, limit):
    change(store, "two")
    monkeypatch.setattr(yaml_store, limit, 0)
    change(store, "three")
    assert ["two" in text for text in texts(store)].count(True) == 1 and len(texts(store)) == 2


def test_what_something_else_wrote_is_always_backed_up(store):
    change(store, "two")
    with open(store.path, "w") as fh:
        fh.write("- A:\n  - B: {href: theirs}\n")
    os.utime(store.path, (time.time() + 5, time.time() + 5))
    change(store, "three")
    assert any("theirs" in text for text in texts(store))


def test_a_backup_of_an_old_file_is_kept(store):
    month = time.time() - 30 * DAY
    os.utime(store.path, (month, month))
    name = change(store, "two")
    assert [b["name"] for b in store.list_backups()] == [name]


def test_they_are_kept_for_two_weeks_however_many(store):
    young, old = made(store, 13.9), made(store, 14.1)
    many = [made(store, n / 10) for n in range(1, 101)]
    store.prune()
    left = {b["name"] for b in store.list_backups()}
    assert young in left and old not in left and left.issuperset(many)


def test_they_go_without_anyone_there(store, app, monkeypatch):
    old = made(store, 15)

    def broken():
        raise OSError("not mounted")

    backup_purge.purge([broken, lambda: store])
    assert old not in os.listdir(store.backup_dir)
    assert any(t.name == "backup-purge" for t in backup_purge.threading.enumerate())
    assert app.KEEP_BACKUP_DAYS == 14 and app.KEEP_BACKUPS == 0
