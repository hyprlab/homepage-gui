"""The app on GitHub: its releases, whether one is newer, and its issues.

GitHub is asked only when someone presses Check for updates in Settings >
About, never in the background. The repository is the one SOURCE_URL names;
with none, or one that isn't on GitHub, About shows none of it.
"""

import re

import requests
from flask import Blueprint, current_app, jsonify

bp = Blueprint("updates", __name__)

_REPO = re.compile(r"https://github\.com/([\w.-]+/[\w.-]+?)(?:\.git)?/?")
# Releases are stable only, so a prerelease tag is not one.
_VERSION = re.compile(r"v?(\d+)\.(\d+)\.(\d+)")


def _repo() -> str | None:
    """SOURCE_URL's "owner/name", if it is a GitHub repository."""
    match = _REPO.fullmatch(current_app.config["SOURCE_URL"])
    return match.group(1) if match else None


def github_urls() -> dict:
    """The repository's pages, for About; none of them if it isn't on GitHub.

    The list of releases rather than one version's page, which is missing for a
    version not released yet, and for an old one once a patch replaces it."""
    repo = _repo()
    return {
        "releases_url": f"https://github.com/{repo}/releases" if repo else None,
        "issues_url": f"https://github.com/{repo}/issues" if repo else None,
    }


def _rank(version: str) -> tuple | None:
    match = _VERSION.fullmatch(version)
    return tuple(map(int, match.groups())) if match else None


def newer_than(current: str, tags: list[str]) -> str | None:
    """The newest of the tags, if it is newer than the current version."""
    newest = max((rank for tag in tags if (rank := _rank(tag))), default=None)
    return ".".join(map(str, newest)) if newest and newest > _rank(current) else None


@bp.get("/api/updates")
def check():
    repo = _repo()
    if not repo:
        return jsonify(
            error="SOURCE_URL isn't a GitHub repository, so there are no releases to look at."
        ), 404
    try:
        resp = requests.get(f"https://api.github.com/repos/{repo}/releases", timeout=10)
        resp.raise_for_status()
        tags = [release["tag_name"] for release in resp.json()]
    except (requests.RequestException, ValueError):
        return jsonify(error="Couldn't get the list of releases from GitHub. Try again later."), 502
    return jsonify(newer=newer_than(current_app.config["APP_VERSION"], tags))
