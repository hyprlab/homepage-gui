"""Browser test fixtures.

One server (gunicorn, as in production) for the run, with a config directory
each test fills for itself. Nothing leaves the machine: logos and icon searches
are answered here. A page fails its test if any JavaScript error happens on it.
"""

import os
import re
import socket
import subprocess
import sys
import time
from pathlib import Path

import pytest
import requests
import yaml

playwright_api = pytest.importorskip("playwright.sync_api")

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
DESKTOP = {"width": 1440, "height": 900}
PHONE = {"width": 390, "height": 800}
ACCOUNT = {"username": "ada", "password": "password1", "confirm": "password1"}

SERVICES = """---
# For configuration options and examples, please see:
# https://gethomepage.dev/latest/configs/services
- Media:
  - Plex:
      href: http://plex.lan:32400
      description: Films and series
      widget:
        type: plex
        key: abc
  - Sonarr:
      icon: sonarr.svg
      href: http://sonarr.lan
- Network:
  - Router:
      icon: mdi-router
      href: http://10.0.0.1
      ping: 10.0.0.1
  - Printer:
      href: http://printer.lan
"""
BOOKMARKS = """---
# For configuration options and examples, please see:
# https://gethomepage.dev/latest/configs/bookmarks
- Developer:
  - GitHub:
    - abbr: GH
      href: https://github.com/
"""
# What the board shows for SERVICES.
START = [["Media", ["Plex", "Sonarr"]], ["Network", ["Router", "Printer"]]]
# What the dashboard is told about the one service that asks to be pinged.
STATUS = {"ping": {"10.0.0.1": {"up": True, "text": "3 ms"}}, "site": {}, "container": {}}
LOGOS = ["home-assistant.svg", "home-assistant-alt.svg", "plex.svg", "plexamp.svg", "sonarr.svg"]
SQUARE = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 4h16v16H4z" fill="#c50"/></svg>'
)


def pytest_collection_modifyitems(items):
    for item in items:
        if HERE in Path(item.fspath).parents:
            item.add_marker(pytest.mark.browser)


def start_server(config: Path):
    """The app in a process of its own. Returns (process, url)."""
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    drop = ("SERVICES_PATH", "BOOKMARKS_PATH", "BACKUP_DIR", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY")
    env = {k: v for k, v in os.environ.items() if k not in drop}
    env |= {
        "HOMEPAGE_CONFIG_DIR": str(config),
        "DATA_DIR": str(config.parent / "data"),
        "ICONS_DIR": str(config.parent / "icons"),
        "ICON_CACHE_DIR": str(config.parent / "icon-cache"),
        "DOCKER_SOCK": str(config.parent / "no-docker.sock"),
        "SECRET_KEY": "browser-tests",
    }
    command = [
        sys.executable,
        "-m",
        "gunicorn",
        "-b",
        f"127.0.0.1:{port}",
        "--threads",
        "4",
        "tests.browser.served:app",
    ]
    process = subprocess.Popen(command, cwd=ROOT, env=env, stderr=subprocess.DEVNULL)
    url = f"http://127.0.0.1:{port}"
    for _ in range(200):
        try:
            requests.get(url + "/login", timeout=1)
            return process, url
        except requests.RequestException:
            time.sleep(0.05)
    process.kill()
    raise RuntimeError("the test server did not come up")


@pytest.fixture(scope="session")
def browser():
    with playwright_api.sync_playwright() as p:
        chromium = p.chromium.launch()
        yield chromium
        chromium.close()


@pytest.fixture(scope="session")
def server(tmp_path_factory):
    config = tmp_path_factory.mktemp("site") / "config"
    config.mkdir()
    process, url = start_server(config)
    http = requests.Session()
    # One connection per request. Kept open, it may be closed by the server as idle
    # just as the next goes out, and unlike a browser, requests doesn't try again.
    http.headers["Connection"] = "close"
    token = re.search(r'name="csrf" content="([^"]+)"', http.get(url + "/setup").text).group(1)
    assert http.post(url + "/setup", json=ACCOUNT, headers={"X-CSRF": token}).ok
    http.headers["X-CSRF"] = re.search(r'name="csrf" content="([^"]+)"', http.get(url).text).group(1)
    yield {"url": url, "config": config, "session": http.cookies.get("session"), "http": http}
    process.terminate()
    process.wait(timeout=10)


def answer_icons(context):
    """Stand in for jsDelivr, Iconify and the network the services are on."""
    svg = {"content_type": "image/svg+xml", "headers": {"Access-Control-Allow-Origin": "*"}, "body": SQUARE}
    context.route(re.compile(r"^https://"), lambda route: route.fulfill(**svg))
    context.route("**/api/dashboard/tree", lambda route: route.fulfill(json={"svg": LOGOS}))

    def glyphs(route):
        names = requests.utils.unquote(route.request.url.split("icons=")[1]).split(",")
        body = '<path fill="currentColor" d="M4 4h16v16H4z"/>'
        route.fulfill(json={"icons": {n: {"body": body, "width": 24, "height": 24} for n in names}})

    context.route("**/api/iconify/icons?**", glyphs)
    context.route("**/api/dashboard/status", lambda route: route.fulfill(json=STATUS))
    context.route(
        "**/api/iconify/search?**",
        lambda route: route.fulfill(json={"icons": ["mdi:plex", "fa6-solid:film"]}),
    )


class Site:
    """The app, its files, and a way to open it."""

    def __init__(self, server, browser):
        self.url = server["url"]
        self.config = server["config"]
        self.session = server["session"]
        self.browser = browser
        self.errors = []
        self.write("services", SERVICES)
        self.write("bookmarks", BOOKMARKS)

    def write(self, kind, text):
        (self.config / f"{kind}.yaml").write_text(text)

    def text(self, kind="services"):
        return (self.config / f"{kind}.yaml").read_text()

    def read(self, kind="services"):
        return yaml.safe_load(self.text(kind))

    def open(self, path="/", viewport=DESKTOP, **options):
        options = {"viewport": viewport, "reduced_motion": "reduce", **options}
        context = self.browser.new_context(**options)
        context.add_cookies([{"name": "session", "value": self.session, "url": self.url}])
        answer_icons(context)
        page = context.new_page()
        page.set_default_timeout(5000)
        page.on("pageerror", lambda err: self.errors.append(str(err)))
        page.goto(self.url + path)
        page.wait_for_selector(".tile:visible, .dash-tile:visible, .blank:visible, .settings[open]")
        return page


@pytest.fixture
def site(server, browser):
    for old in [*server["config"].rglob("*.yaml"), *(server["config"].parent / "icons").glob("*.*")]:
        old.unlink()
    plain = {
        "title": "",
        "heading": True,
        "down": True,
        "clock": True,
        "resources": True,
        "search": "",
        "weather": None,
        "replace": True,
    }
    assert server["http"].post(server["url"] + "/api/dashboard", json={**plain, "style": {}}).ok
    assert server["http"].delete(server["url"] + "/api/homepage/waiting").ok
    site = Site(server, browser)
    yield site
    for context in browser.contexts:
        context.close()
    assert site.errors == []


@pytest.fixture
def page(site):
    return site.open()


def names(page):
    """What the board shows: [[group, [item, ...]], ...]."""
    return page.evaluate(
        """() => [...document.querySelectorAll(".group:not([hidden])")].map((g) => [
          g.querySelector(".group-name").value,
          [...g.querySelectorAll(".tile:not([hidden]) .tile-name")].map((n) => n.textContent)])"""
    )


def tile(page, name):
    return page.locator(".tile", has=page.get_by_text(name, exact=True))


def saved(page):
    """Nothing is left to write."""
    page.wait_for_selector("html[data-work=saved]")


def keep(page):
    """Save in the panel, and wait until it is written."""
    page.click("#draft-save")
    saved(page)


def held(page):
    """Something is in the way of writing it."""
    page.wait_for_selector("html[data-work=held]")
    expect = page.locator("#save-state")
    expect.wait_for()
    assert expect.inner_text() == "Not saved"


def drag(page, source, target, below=False):
    """Pick source up by the mouse and let go on target."""
    a, b = source.bounding_box(), target.bounding_box()
    page.mouse.move(a["x"] + 20, a["y"] + 20)
    page.mouse.down()
    page.mouse.move(a["x"] + 32, a["y"] + 28, steps=4)
    x, y = b["x"] + b["width"] * 0.5, b["y"] + b["height"] * (0.9 if below else 0.5)
    page.mouse.move(x, y, steps=14)
    page.mouse.move(x + 1, y + 1, steps=2)
    page.wait_for_timeout(120)
    page.mouse.up()
    page.wait_for_timeout(60)
