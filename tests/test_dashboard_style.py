"""How the dashboard looks: what may be chosen, and what Homepage's files say."""

import io
import re
from pathlib import Path

import pytest

import dashboard_style as style

ROOT = Path(__file__).resolve().parent.parent
PNG = b"\x89PNG\r\n\x1a\n" + b"\0" * 24


@pytest.fixture(autouse=True)
def plain(app):
    app.settings.set(dashboard=None)
    yield
    app.settings.set(dashboard=None)


def looks(client):
    return client.get("/api/dashboard").get_json()["style"]


def choose(client, **wanted):
    return client.post("/api/dashboard", json={"style": wanted})


def test_every_option_has_a_control_and_the_other_way_round():
    panel = (ROOT / "templates/partials/styler.html").read_text()
    named = set(re.findall(r'(?:slider|pick|switch|color)\("(\w+)"', panel)) | set(
        re.findall(r'data-style="(\w+)"', panel)
    )
    assert named | {"color"} == set(style.DEFAULTS)


def test_every_palette_has_its_colors():
    found = re.findall(
        r'^  (\w+): "((?:[0-9a-f]{6} ?){9})"', (ROOT / "static/js/palettes.js").read_text(), re.M
    )
    assert {name for name, _ in found} == set(style.PALETTES)


def test_choosing_adds_up_and_can_be_forgotten(client):
    assert looks(client) == style.DEFAULTS
    assert choose(client, items="tiles", shadow=30).status_code == 200
    assert choose(client, shadow=40, accent="#AA00FF").status_code == 200
    found = client.get("/api/dashboard").get_json()
    assert found["chosen"] == {"items": "tiles", "shadow": 40, "accent": "#aa00ff"}
    assert found["style"] == {**style.DEFAULTS, **found["chosen"]}
    client.post("/api/dashboard", json={"title": "Home"})
    assert looks(client)["items"] == "tiles"
    client.post("/api/dashboard", json={"style": {"blur": 3}, "replace": True})
    assert looks(client) == {**style.DEFAULTS, "blur": 3}
    client.post("/api/dashboard", json={"style": {}, "replace": True})
    assert looks(client) == style.DEFAULTS


def test_numbers_are_kept_within_bounds(client):
    choose(client, radius=900, blur=-4, textSize=99.6)
    assert [looks(client)[key] for key in ("radius", "blur", "textSize")] == [32, 0, 100]


@pytest.mark.parametrize(
    "wanted",
    [
        {"items": "hexagons"},
        {"accent": "red; } body { display: none"},
        {"shadow": "much"},
        {"shadow": None},
        {"image": "javascript:alert(1)"},
        {"image": "//evil.example/x.png"},
        {"css": "x" * 60000},
        {"nothing": 1},
    ],
)
def test_what_cannot_be_is_refused_whole(client, wanted):
    resp = choose(client, outline=True, **wanted)
    assert resp.status_code == 400 and resp.get_json()["error"]
    assert looks(client) == style.DEFAULTS


def test_it_takes_after_homepage_until_something_is_chosen(client, config):
    (config / "settings.yaml").write_text(
        "theme: dark\ncolor: teal\ncardBlur: md\ncardStyle: hairline\nheaderStyle: boxedWidgets\nstatusStyle: basic\n"
        "bookmarksStyle: icons\nfullWidth: true\nuseEqualHeights: true\nfont: plexData\nfiveColumns: true\n"
        "background: {image: /images/a.png, blur: '', opacity: 50, brightness: 75, saturate: 150}\n"
    )
    assert looks(client) == {
        **style.DEFAULTS,
        **{
            "theme": "dark",
            "color": "teal",
            "blur": 12,
            "outline": True,
            "head": "boxedWidgets",
            "status": "words",
        },
        **{
            "bookmarks": "icons",
            "wide": True,
            "equal": True,
            "font": "data",
            "across": 5,
            "backdrop": "picture",
        },
        **{
            "image": "/images/a.png",
            "imageBlur": 8,
            "imageOpacity": 50,
            "imageBrightness": 75,
            "imageSaturate": 150,
        },
    }
    choose(client, color="", theme="light")
    assert (looks(client)["color"], looks(client)["theme"], looks(client)["blur"]) == ("", "light", 12)


@pytest.mark.parametrize(
    "settings", [{"background": 7}, {"cardBlur": ["x"]}, {"color": "plaid", "maxGroupColumns": "x"}]
)
def test_homepage_settings_that_make_no_sense(settings):
    found = style.from_homepage(settings)
    assert set(found) <= {"backdrop"}


def test_a_picture_of_ones_own(client, app):
    def send(data, name="x.png"):
        return client.post("/api/dashboard/picture", data={"file": (io.BytesIO(data), name)})

    first = send(PNG).get_json()["image"]
    assert client.get(first).data == PNG and client.get(first).mimetype == "image/png"
    assert choose(client, image=first, backdrop="picture").status_code == 200
    second = send(b"\xff\xd8\xff" + b"\0" * 20).get_json()["image"]
    assert client.get(second).mimetype == "image/jpeg" and client.get(first).status_code == 404
    for data in (b"", b"<svg onload=alert(1)>", b"GIF8"):
        assert send(data, "x.gif").status_code == 400
    assert client.get("/api/dashboard/picture/..%2fsettings.json").status_code == 404


def test_homepage_custom_css(client, config):
    assert client.get("/api/dashboard/custom.css").status_code == 404
    (config / "custom.css").write_text("")
    assert client.get("/api/dashboard").get_json()["customCss"] is None
    (config / "custom.css").write_text(".service-card { color: red }")
    assert client.get("/api/dashboard").get_json()["customCss"]
    resp = client.get("/api/dashboard/custom.css")
    assert resp.mimetype == "text/css" and b"service-card" in resp.data
