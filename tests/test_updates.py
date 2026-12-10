"""The release notes link and Check for updates, in Settings > About.

GitHub is never called: requests.get is replaced by a stand-in.
"""

import pytest
import requests

import updates

REPO = "https://github.com/hyprlab/homepage-gui"


@pytest.fixture
def github(monkeypatch):
    """Answer with these tags, or raise; returns the URLs asked for."""

    def answer(tags=(), status=200, error=None):
        asked = []

        def get(url, timeout):
            asked.append(url)
            if error:
                raise error
            resp = requests.Response()
            resp.status_code = status
            resp.json = lambda: [{"tag_name": tag} for tag in tags]
            return resp

        monkeypatch.setattr(updates.requests, "get", get)
        return asked

    return answer


@pytest.fixture
def source(app, monkeypatch):
    return lambda url: monkeypatch.setitem(app.app.config, "SOURCE_URL", url)


@pytest.mark.parametrize(
    "tags, newer",
    [
        ([], None),
        (["v1.2.0", "v1.1.9"], None),
        (["v1.9.0", "v1.10.0", "v1.2.0"], "1.10.0"),
        (["v1.3.0-beta.1", "nightly", "v2"], None),
    ],
)
def test_which_release_is_newer(tags, newer):
    assert updates.newer_than("1.2.0", tags) == newer


@pytest.mark.parametrize(
    "url, repo",
    [
        ("https://github.com/o/r", "https://github.com/o/r"),
        ("https://github.com/o/r.git", "https://github.com/o/r"),
        ("https://github.com/o/my.app/", "https://github.com/o/my.app"),
        ("https://git.example.com/o/r", None),
        ("", None),
    ],
)
def test_the_pages_on_github(app, source, url, repo):
    source(url)
    with app.app.app_context():
        found = updates.github_urls()
    pages = {"releases_url": "releases", "issues_url": "issues"}
    assert found == {name: repo and f"{repo}/{page}" for name, page in pages.items()}


def test_checking(app, client, github):
    asked = github(["v999.0.0"])
    assert client.get("/api/updates").get_json() == {"newer": "999.0.0"}
    assert asked == ["https://api.github.com/repos/hyprlab/homepage-gui/releases"]
    github([f"v{app.APP_VERSION}"])
    assert client.get("/api/updates").get_json() == {"newer": None}


def test_checking_needs_a_session(app, github):
    asked = github(["v999.0.0"])
    assert app.app.test_client().get("/api/updates").status_code == 401
    assert asked == []


@pytest.mark.parametrize("failure", [{"error": requests.ConnectionError()}, {"status": 403}])
def test_github_not_answering_is_said_in_words(client, github, failure):
    github(**failure)
    resp = client.get("/api/updates")
    assert resp.status_code == 502
    assert resp.get_json()["error"] == "Couldn't get the list of releases from GitHub. Try again later."


def test_about_without_a_github_repository(client, source, github):
    asked = github(["v999.0.0"])
    assert "What's new in" in client.get("/").data.decode()
    source("https://git.example.com/o/r")
    html = client.get("/").data.decode()
    assert "Source code" in html and "What's new in" not in html and "update-check" not in html
    assert "Report an issue" not in html
    assert client.get("/api/updates").status_code == 404
    source("")
    assert "Source code" not in client.get("/").data.decode()
    assert asked == []
