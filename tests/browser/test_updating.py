"""After an update, the page and every script it loads are of the same version."""

import re

from .conftest import tile


def test_every_script_is_asked_for_by_its_version(site):
    asked = []
    page = site.open("/", record_har_path=None)
    page.on("request", lambda request: asked.append(request.url))
    page.reload()
    tile(page, "Plex").wait_for()
    scripts = [url for url in asked if "/static/js/" in url]
    assert len(scripts) > 20
    assert [url for url in scripts if not re.search(r"\?v=[0-9a-f]{12}$", url)] == []


BROKEN = re.compile(r".*/static/js/topbar[.]js[?]v=.*")


def test_a_page_that_cannot_start_says_so(site):
    page = site.open("/")
    page.route(
        BROKEN, lambda route: route.fulfill(body="throw new Error('no')", content_type="text/javascript")
    )
    page.reload(wait_until="domcontentloaded")
    alert = page.get_by_role("alert")
    alert.get_by_text("Tiles couldn't start").wait_for()
    page.unroute(BROKEN)
    with page.expect_navigation():
        alert.get_by_role("button", name="Reload").click()
    tile(page, "Plex").wait_for()
    site.errors.clear()
