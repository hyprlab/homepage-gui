"""Reading, saving and backing up both files through the API."""

import os

import pytest
import yaml

KINDS = {
    "services": ("/api/config", "/api/backups", {"Plex": {"href": "a"}}),
    "bookmarks": ("/api/bookmarks", "/api/bookmarks/backups", {"Plex": [{"href": "a"}]}),
}


def model(kind, name="Plex"):
    return {"groups": [{"name": "Media", "type": kind, kind: [{"name": name, "config": {"href": "a"}}]}]}


@pytest.mark.parametrize("kind", KINDS)
def test_save_then_read(client, config, kind):
    url, _, entry = KINDS[kind]
    assert client.get(url).get_json()["missing_file"] is True
    saved = client.post(url, json=model(kind)).get_json()
    assert saved["ok"] is True and saved["backup"] is None
    assert saved["text"] == (config / f"{kind}.yaml").read_text()
    assert yaml.safe_load((config / f"{kind}.yaml").read_text()) == [{"Media": [entry]}]
    assert client.get(url).get_json()["groups"] == model(kind)["groups"]


@pytest.mark.parametrize("kind", KINDS)
def test_each_file_restores_its_own_backups(client, config, kind):
    for each, (url, _, _) in KINDS.items():
        client.post(url, json=model(each))
        client.post(url, json=model(each, "Changed"))
    _, backups, _ = KINDS[kind]
    names = [b["name"] for b in client.get(backups).get_json()["backups"]]
    assert len(names) == 1 and names[0].startswith(f"{kind}-")
    assert client.post(f"{backups}/restore", json={"name": names[0]}).get_json() == {"ok": True}
    assert "Plex" in (config / f"{kind}.yaml").read_text()
    other = "bookmarks" if kind == "services" else "services"
    assert client.get(f"{KINDS[other][1]}/{names[0]}").status_code == 404


@pytest.mark.parametrize("kind", KINDS)
def test_a_change_made_outside_is_not_overwritten(client, config, kind):
    url, _, _ = KINDS[kind]
    opened = client.post(url, json=model(kind)).get_json()["mtime"]
    path = config / f"{kind}.yaml"
    path.write_text("---\n# by hand\n")
    os.utime(path, (opened + 5, opened + 5))
    refused = client.post(url, json={**model(kind), "mtime": opened})
    assert refused.status_code == 409 and refused.get_json()["changed_on_disk"] is True
    assert "by hand" in path.read_text()
    assert client.post(url, json={**model(kind), "mtime": opened + 5}).status_code == 200


def test_bookmarks_follow_the_services_file_chosen_in_the_app(app, client, config):
    (config / "homepage").mkdir()
    (config / "homepage" / "services.yaml").write_text("---\n")
    chosen = str(config / "homepage" / "services.yaml")
    state = client.post("/api/connection", json={"path": chosen}).get_json()
    assert state["bookmarks_path"] == str(config / "homepage" / "bookmarks.yaml")


def test_bookmarks_path_wins_when_set(app, monkeypatch):
    monkeypatch.setattr(app, "BOOKMARKS_PATH", "/elsewhere/bookmarks.yaml")
    assert app.bookmarks_path() == "/elsewhere/bookmarks.yaml"


def test_signing_in_returns_to_the_tab(app):
    resp = app.app.test_client().get("/?view=bookmarks")
    assert resp.status_code == 302 and resp.location == "/login?next=/?view%3Dbookmarks"


def test_a_post_without_the_token_is_refused(client):
    client.environ_base.pop("HTTP_X_CSRF")
    assert client.post("/api/config", json=model("services")).status_code == 400
