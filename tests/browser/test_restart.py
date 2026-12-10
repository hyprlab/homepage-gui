"""The tile that says Homepage has to restart for a new icon."""

import pytest
from playwright.sync_api import expect

from .conftest import PHONE, SQUARE, tile


def upload(page, *names):
    tile(page, "Plex").click()
    page.click("#icon-browse")
    files = [{"name": name, "mimeType": "image/svg+xml", "buffer": SQUARE.encode()} for name in names]
    page.set_input_files("#upload-input", files)
    expect(page.locator(".toast")).to_contain_text("Homepage needs a restart")
    page.keyboard.press("Escape")
    expect(page.locator("#chooser")).to_be_hidden()


@pytest.fixture
def docker(page):
    """The server has no Docker here, so its part is played."""
    state = {"restarts": 0, "error": None}

    def look(route):
        answer = route.fetch()
        left = [] if state["restarts"] else answer.json()["icons"]
        route.fulfill(response=answer, json={"icons": left, "can_restart": True})

    def restart(route):
        if state["error"]:
            route.fulfill(status=503, json={"error": state["error"]})
            return
        state["restarts"] += 1
        route.fulfill(json={"icons": [], "can_restart": True})

    page.route("**/api/homepage/waiting", look)
    page.route("**/api/homepage/restart", restart)
    return state


def test_it_stays_until_homepage_has_restarted(page, docker):
    waiting = page.locator("#waiting")
    expect(waiting).to_be_hidden()
    upload(page, "one.svg", "two.svg")
    expect(waiting).to_contain_text("2 new icons")
    expect(waiting.locator(".plate img")).to_be_visible()
    foot, above = page.locator(".account").bounding_box(), waiting.bounding_box()
    assert above["y"] + above["height"] <= foot["y"]
    page.reload()
    expect(waiting).to_contain_text("Homepage shows them after a restart.")
    docker["error"] = "There is no container called 'homepage'."
    waiting.get_by_text("Restart Homepage").click()
    expect(page.locator(".toast")).to_contain_text("no container")
    expect(waiting).to_be_visible()
    docker["error"] = None
    waiting.get_by_text("Restart Homepage").click()
    expect(waiting).to_be_hidden()
    expect(page.locator(".toast")).to_contain_text("Homepage is restarting")
    assert docker["restarts"] == 1


def test_without_docker_it_can_be_dismissed(page):
    upload(page, "one.svg")
    waiting = page.locator("#waiting")
    expect(waiting).to_contain_text("Restart Homepage to show it.")
    expect(page.locator("#waiting-restart")).to_be_hidden()
    waiting.get_by_label("Dismiss").click()
    expect(waiting).to_be_hidden()
    page.reload()
    expect(page.locator(".tile").first).to_be_visible()
    expect(waiting).to_be_hidden()


def test_the_menu_button_says_so_when_the_sidebar_is_away(site, page):
    upload(page, "one.svg")
    phone = site.open(viewport=PHONE)
    dot = "getComputedStyle(document.querySelector('#menu-open'), '::after').content"
    phone.wait_for_function(f"{dot} !== 'none'")
    phone.click("#menu-open")
    phone.locator("#waiting-close").click()
    phone.wait_for_function(f"{dot} === 'none'")
