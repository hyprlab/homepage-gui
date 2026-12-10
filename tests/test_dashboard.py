"""What the dashboard takes from Homepage's files, and from its own settings."""

import pytest
import requests

import dashboard
import weather


@pytest.fixture
def write(config, app):
    app.settings.set(dashboard=None)
    yield lambda name, text: (config / name).write_text(text)
    app.settings.set(dashboard=None)


def options(client):
    return client.get("/api/dashboard").get_json()


def test_with_nothing_to_go_by(client, write):
    found = options(client)
    assert found["title"] == "" and found["clock"] is True and found["weather"] is None
    assert found["resources"] == {"cpu": True, "memory": True, "disks": ["/"]}
    assert found["layout"] == {"groups": []}
    assert found["heading"] is True and found["down"] is True and found["customCss"] is None
    assert found["engine"] is None and found["target"] == "_blank"


def test_it_takes_after_homepage(client, write):
    write(
        "settings.yaml",
        "title: Lab\ntarget: _self\nmaxGroupColumns: 6\n"
        "layout:\n  Media: {style: row, columns: 3}\n  Work:\n",
    )
    write(
        "widgets.yaml",
        "- resources: {cpu: true, disk: [/, /mnt]}\n- search: {provider: [google, bing]}\n"
        "- openweathermap: {label: Oslo, latitude: 59.9, longitude: 10.7, units: imperial, apiKey: secret}\n"
        "- datetime:\n",
    )
    found = options(client)
    assert (found["title"], found["target"], found["style"]["across"]) == ("Lab", "_self", 6)
    assert found["layout"]["groups"] == [
        {"name": "Media", "row": True, "columns": 3, "header": True, "icon": "", "iconsOnly": False},
        {"name": "Work", "row": False, "columns": 4, "header": True, "icon": "", "iconsOnly": False},
    ]
    assert found["resources"] == {"cpu": True, "memory": False, "disks": ["/", "/mnt"]}
    assert found["weather"] == {"name": "Oslo", "units": "imperial", "latitude": 59.9, "longitude": 10.7}
    assert found["engine"]["name"] == "Google" and found["clock"] is True
    assert "secret" not in str(found)


@pytest.mark.parametrize(
    "text",
    ["", "- [", "just text", "- 5\n- resources: 3\n- search: [a]\n", "layout: 7\ntitle: [x]"],
)
def test_files_that_make_no_sense_are_not_fatal(client, write, text):
    for name in ("settings.yaml", "widgets.yaml", "docker.yaml", "services.yaml"):
        write(name, text)
    assert client.get("/api/dashboard").status_code == 200
    assert client.get("/api/dashboard/status").get_json() == {"ping": {}, "site": {}, "container": {}}


def test_an_older_layout():
    found = dashboard.layout_of(
        {"layout": [{"A": {"header": False, "icon": "mdi-home", "iconsOnly": True}}, {"B": None}]}
    )
    assert [group["name"] for group in found["groups"]] == ["A", "B"]
    assert found["groups"][0]["header"] is False and found["groups"][0]["iconsOnly"] is True
    assert found["groups"][0]["icon"] == "mdi-home"


def test_what_is_chosen_here_wins_and_their_files_stay(client, write, config):
    write("settings.yaml", "title: Lab\n")
    write("widgets.yaml", "- resources: {cpu: true}\n")
    before = {path.name: path.read_text() for path in config.glob("*.yaml")}
    place = {"name": "Oslo, Norway", "latitude": 59.9, "longitude": 10.7, "units": "metric"}
    body = {"title": " Home ", "clock": True, "resources": False, "search": "brave", "weather": place}
    assert client.post("/api/dashboard", json=body).status_code == 200
    found = options(client)
    assert found["title"] == "Home" and found["clock"] is True and found["resources"] is None
    assert found["engine"]["url"].startswith("https://search.brave.com/") and found["weather"] == place
    client.post("/api/dashboard", json={"title": "", "resources": True, "weather": None})
    found = options(client)
    assert found["title"] == "Lab" and not found["weather"]
    assert found["resources"] == {"cpu": True, "memory": False, "disks": []}
    assert {path.name: path.read_text() for path in config.glob("*.yaml")} == before


@pytest.mark.parametrize("body", [{"search": "askjeeves"}, {"weather": {"name": "Nowhere"}}])
def test_choices_that_cannot_be(client, write, body):
    resp = client.post("/api/dashboard", json=body)
    assert resp.status_code == 400 and resp.get_json()["error"]


def test_how_busy_the_machine_is(client, write):
    found = client.get("/api/dashboard/resources").get_json()
    assert 0 <= found["cpu"] <= 100
    assert found["memory"]["total"] > found["memory"]["free"] > 0
    assert found["disks"][0]["path"] == "/"


def test_the_weather_is_kept_and_survives_an_outage(client, write, monkeypatch):
    place = {"name": "Oslo", "latitude": 1.5, "longitude": 2.5}
    asked = []

    class Answer:
        raise_for_status = staticmethod(lambda: None)

        @staticmethod
        def json():
            return {
                "current": {"temperature_2m": 3.6, "weather_code": 0, "is_day": 0},
                "daily": {"temperature_2m_max": [5.2], "temperature_2m_min": [-1.4]},
            }

    monkeypatch.setattr(weather.requests, "get", lambda url, **kw: asked.append(kw["params"]) or Answer)
    assert client.get("/api/dashboard/weather").get_json() == {"weather": None} and asked == []
    client.post("/api/dashboard", json={"weather": place})
    now = client.get("/api/dashboard/weather").get_json()["weather"]
    assert now == {"place": "Oslo", "temperature": 4, "high": 5, "low": -1, "words": "Clear", "icon": "moon"}
    monkeypatch.setattr(weather, "FRESH", -1)

    def fail(url, **kw):
        raise requests.ConnectionError

    monkeypatch.setattr(weather.requests, "get", fail)
    assert client.get("/api/dashboard/weather").get_json()["weather"] == now
    assert client.get("/api/dashboard/places?name=Oslo").status_code == 502
