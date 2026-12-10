"""Installs from when the app was called Homepage GUI keep their data."""

import os
import subprocess
import sys
from pathlib import Path

import pytest

from former_name import kept

ROOT = Path(__file__).resolve().parent.parent
SHOW = """
import app
print(app.DATA_DIR)
print(app.app.config["SQLALCHEMY_DATABASE_URI"].removeprefix("sqlite:///"))
print(app.backup_dir_for(app.services_path()))
"""


def places(config: Path, **env) -> list[str]:
    """Where an app started on that folder keeps its data, database and backups."""
    clean = {k: v for k, v in os.environ.items() if k not in ("DATA_DIR", "DATABASE_URL", "BACKUP_DIR")}
    clean |= {"HOMEPAGE_CONFIG_DIR": str(config), "ICONS_DIR": str(config / "icons"), **env}
    run = subprocess.run(
        [sys.executable, "-c", SHOW], cwd=ROOT, env=clean, capture_output=True, text=True, check=True
    )
    return [os.path.relpath(line, config) for line in run.stdout.split()]


@pytest.mark.parametrize("env", [{}, {"DATA_DIR": ""}])
def test_a_new_install_uses_the_new_names(tmp_path, env):
    assert places(tmp_path, **env) == [".tiles", ".tiles/tiles.db", ".tiles-backups"]


@pytest.mark.parametrize("given", [False, True])
def test_an_older_install_keeps_what_it_has(tmp_path, given):
    data = tmp_path / ".homepage-gui"
    data.mkdir()
    (data / "homepage-gui.db").touch()
    (tmp_path / ".homepage-gui-backups").mkdir()
    # The compose file from then names the folder itself.
    env = {"DATA_DIR": str(data)} if given else {}
    assert places(tmp_path, **env) == [
        ".homepage-gui",
        ".homepage-gui/homepage-gui.db",
        ".homepage-gui-backups",
    ]
    assert not (tmp_path / ".tiles").exists()


def test_the_new_name_wins_where_both_are(tmp_path):
    for name in ("new", "old"):
        (tmp_path / name).touch()
    assert kept(str(tmp_path / "new"), "old") == str(tmp_path / "new")
