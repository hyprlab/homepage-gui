"""The dashboard: for looking, and for changing one thing at a time."""

import pytest
from playwright.sync_api import expect

from .conftest import PHONE, START, drag, held, keep, names, saved, tile

NESTED = """---
- Media:
  - Plex: {href: "http://plex.lan", ping: plex.lan}
  - Music:
    - Navidrome: {href: "http://navidrome.lan"}
- Network:
  - Router: {ping: 10.0.0.1}
"""


def engage(page):
    page.click(".topbar [data-layout=dashboard]")
    expect(page.locator("#dashboard")).to_be_visible()


def shown(page):
    return page.evaluate(
        """() => [...document.querySelectorAll(".dash-group:not([hidden])")].map((g) => [
          g.querySelector(".dash-name").textContent,
          [...g.querySelectorAll(".dash-tile:not([hidden]) .dash-label")].map((n) => n.textContent)])"""
    )


def test_it_shows_services_and_bookmarks_as_links(page):
    engage(page)
    assert shown(page) == [*START, ["Developer", ["GitHub"]]]
    link = page.locator(".dash-tile", has_text="Plex")
    expect(link).to_have_attribute("href", "http://plex.lan:32400")
    expect(link).to_have_attribute("target", "_blank")
    assert page.url.endswith("/?view=dashboard")


def test_nothing_on_it_changes_by_accident(page):
    engage(page)
    for part in ("#add-item", "#undo", "#redo", "#show-yaml", "#add-section", "#board"):
        expect(page.locator(part)).to_be_hidden()
    page.locator(".dash-tile").first.focus()
    for key in ("n", "Delete", "Alt+ArrowDown", "Control+d", "Control+z"):
        page.keyboard.press(key)
    page.click("#menu-open")
    rows = page.locator("#sections .navrow")
    drag(page, rows.nth(1), rows.first)
    rows.first.click(button="right")
    expect(page.get_by_role("menu")).to_have_count(0)
    page.click(".navlist [data-kind=services]")
    assert names(page) == START
    saved(page)


def test_what_cannot_be_saved_is_marked(page):
    tile(page, "Plex").click()
    page.fill("#f-name", "")
    engage(page)
    expect(page.locator("#inspector")).to_be_hidden()
    assert shown(page)[0] == ["Media", ["New service", "Sonarr"]]
    held(page)
    expect(page.locator(".dash-tile .fresh:visible")).to_have_count(1)
    page.click("#save-state")
    expect(page.locator("#dashboard")).to_be_visible()
    page.click("#draft-save")
    expect(page.locator("#name-error")).to_have_text("Give this service a name.")
    page.fill("#f-name", "Plex 2")
    keep(page)
    expect(page.locator(".dash-tile .fresh:visible")).to_have_count(0)


def test_the_sidebar_makes_way_and_comes_back(page):
    expect(page.locator("#menu-open")).to_be_hidden()
    engage(page)
    expect(page.locator("#sidebar")).to_be_hidden()
    assert page.locator("#main").bounding_box()["x"] == 0
    page.click("#menu-open")
    expect(page.locator("#sidebar")).to_be_in_viewport()
    page.click("#sidebar-close")
    expect(page.locator("#sidebar")).to_be_hidden()
    page.click(".topbar [data-layout=list]")
    expect(page.locator("#sidebar")).to_be_in_viewport()
    expect(page.locator("#sidebar-close")).to_be_hidden()


def test_the_sidebar_can_be_kept(page):
    engage(page)
    page.click("#menu-open")
    page.click(".sidebar [data-settings]")
    page.click("#tab-dashboard")
    page.check("#sidebar-always")
    page.keyboard.press("Escape")
    for _ in range(2):
        expect(page.locator("#sidebar")).to_be_in_viewport()
        expect(page.locator("#menu-open")).to_be_hidden()
        expect(page.locator("#sidebar-close")).to_be_hidden()
        assert page.locator("#main").bounding_box()["x"] == page.locator("#sidebar").bounding_box()["width"]
        page.reload()
        page.wait_for_selector(".dash-tile")


def test_it_slides(site):
    page = site.open(reduced_motion="no-preference")
    seen = page.evaluate(
        """async () => {
          document.querySelector(".topbar [data-layout=dashboard]").click();
          const seen = [];
          for (const start = performance.now(); performance.now() - start < 500;) {
            await new Promise(requestAnimationFrame);
            seen.push(document.querySelector("#sidebar").getBoundingClientRect().left);
          }
          return seen;
        }"""
    )
    assert len({x for x in seen if -250 < x < -1}) > 2 and seen[-1] < -250


def test_it_opens_where_it_was_left_and_goes_back(page, site):
    engage(page)
    page.goto(site.url + "/")
    expect(page.locator("#dashboard")).to_be_visible()
    page.click("#menu-open")
    page.click(".navlist [data-kind=bookmarks]")
    assert names(page) == [["Developer", ["GitHub"]]]
    page.go_back()
    expect(page.locator("#dashboard")).to_be_visible()


def test_full_screen(page):
    expect(page.locator("#fullscreen")).to_be_hidden()
    engage(page)
    page.click("#fullscreen")
    page.wait_for_function(
        "document.fullscreenElement && document.documentElement.classList.contains('is-full')"
    )
    page.wait_for_function("document.documentElement.classList.contains('is-idle')")
    page.mouse.move(500, 500)
    page.wait_for_function("!document.documentElement.classList.contains('is-idle')")
    page.keyboard.press("f")
    page.wait_for_function("!document.fullscreenElement")


def test_find_and_open(page):
    engage(page)
    page.keyboard.press("/")
    page.keyboard.type("git")
    assert shown(page) == [["Developer", ["GitHub"]]]
    with page.expect_popup() as opened:
        page.keyboard.press("Enter")
    assert opened.value.url.startswith("https://github.com")
    page.bring_to_front()
    page.fill("#search", "zzz")
    expect(page.locator("#dashboard .blank")).to_contain_text("Nothing here matches “zzz”")
    page.keyboard.press("Escape")
    assert len(shown(page)) == 3


def test_what_is_down_stands_out(site):
    site.write("services", NESTED)
    page = site.open("/?view=services")
    down = {"plex.lan": {"up": False, "text": "No answer"}, "10.0.0.1": {"up": True, "text": "3 ms"}}
    page.route(
        "**/api/dashboard/status",
        lambda route: route.fulfill(json={"ping": down, "site": {}, "container": {}}),
    )
    engage(page)
    assert shown(page)[0] == ["Media", ["Plex", "Navidrome"]]
    count = page.locator("[data-stat=down]")
    expect(count.locator("strong")).to_have_text("1")
    expect(count).to_contain_text("of 2 checked")
    expect(count).to_have_attribute("title", "Plex")
    count.click()
    assert shown(page) == [["Media", ["Plex"]]]
    count.click()
    assert shown(page)[0] == ["Media", ["Plex", "Navidrome"]]
    plex = page.locator(".dash-tile", has_text="Plex").locator(".dash-state")
    expect(plex).to_have_text("Down")
    expect(plex).to_have_attribute("title", "No answer")
    expect(page.locator(".dash-tile", has_text="Router").locator(".dash-state")).to_have_text("3 ms")


def test_its_options(page):
    engage(page)
    expect(page.locator("[data-stat=cpu] strong")).to_contain_text("%")
    page.click("#menu-open")
    page.click(".sidebar [data-settings]")
    page.click("#tab-dashboard")
    place = {"name": "Oslo, Norway", "latitude": 59.9, "longitude": 10.7}
    now = {"place": "Oslo", "temperature": 4, "high": 5, "low": -1, "words": "Clear", "icon": "moon"}
    page.route("**/api/dashboard/places?**", lambda route: route.fulfill(json={"places": [place]}))
    page.route("**/api/dashboard/weather", lambda route: route.fulfill(json={"weather": now}))
    page.fill("#dash-set-title", "Home")
    page.uncheck("#dash-set-resources")
    page.fill("#dash-set-town", "Oslo")
    page.click("#dash-set-look")
    page.get_by_role("button", name="Oslo, Norway").click()
    expect(page.locator("#dash-set-place-name")).to_have_text("Oslo, Norway")
    page.select_option("#dash-set-search", "brave")
    expect(page.locator("#search")).to_have_attribute("placeholder", "Find, or search Brave")
    page.keyboard.press("Escape")
    expect(page.locator("#dash-title")).to_have_text("Home")
    expect(page.locator("[data-stat=weather] strong")).to_have_text("4°")
    expect(page.locator("[data-stat=cpu]")).to_have_count(0)
    page.click("#menu-open")
    page.click(".sidebar [data-settings]")
    page.click("#dash-set-forget")
    expect(page.locator("#dash-set-town")).to_be_visible()


def test_the_title_and_the_count_can_be_turned_off(page):
    engage(page)
    expect(page.locator("#dash-title")).to_be_visible()
    expect(page.locator("[data-stat=down]")).to_contain_text("All 1 up")
    page.click("#menu-open")
    page.click(".sidebar [data-settings]")
    page.click("#tab-dashboard")
    page.uncheck("#dash-set-heading")
    page.uncheck("#dash-set-down")
    page.keyboard.press("Escape")
    expect(page.locator("#dash-title")).to_be_hidden()
    expect(page.locator("[data-stat=down]")).to_have_count(0)
    page.reload()
    expect(page.locator("[data-stat=cpu]")).to_be_visible()
    expect(page.locator("#dash-title")).to_be_hidden()


@pytest.mark.parametrize("width", [PHONE["width"], 820, 1440])
def test_it_fits(site, width):
    page = site.open("/?view=dashboard", viewport={"width": width, "height": 800})
    assert page.evaluate("document.querySelector('#main').scrollWidth") == width
