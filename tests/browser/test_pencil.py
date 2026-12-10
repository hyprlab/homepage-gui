"""Editing from the dashboard: a pencil on what is pointed at."""

import pytest
from playwright.sync_api import expect

from .conftest import held, saved


@pytest.fixture
def dash(site):
    return site.open("/?view=dashboard")


def cell(page, name):
    return page.locator(".dash-cell", has=page.get_by_text(name, exact=True))


def pencil(page, name):
    cell(page, name).hover()
    page.get_by_label(f"Edit {name}", exact=True).click()
    expect(page.locator("#inspector")).to_be_in_viewport()


def opacity(locator):
    return float(locator.evaluate("(el) => getComputedStyle(el).opacity"))


def test_it_shows_in_the_corner_under_the_pointer(dash):
    router = cell(dash, "Router")
    expect(router.locator(".dash-state")).to_have_text("3 ms")
    assert opacity(router.locator(".dash-edit")) == 0
    router.hover()
    assert opacity(router.locator(".dash-edit")) == 1
    assert opacity(router.locator(".dash-state")) == 0
    assert opacity(cell(dash, "Plex").locator(".dash-edit")) == 0
    box, at = router.bounding_box(), router.locator(".dash-edit").bounding_box()
    assert box["x"] + box["width"] - (at["x"] + at["width"]) < 8 and at["y"] - box["y"] < 8


def test_it_shows_for_a_mouse_whatever_the_browser_says(site):
    page = site.open("/?view=dashboard", has_touch=True, is_mobile=True)
    assert page.evaluate("matchMedia('(hover: none)').matches")
    router = cell(page, "Router")
    router.hover()
    assert opacity(router.locator(".dash-edit")) == 1
    page.mouse.move(1, 1)
    # A finger in that corner is on the link.
    box = cell(page, "GitHub").bounding_box()
    with page.expect_popup() as opened:
        page.touchscreen.tap(box["x"] + box["width"] - 15, box["y"] + 15)
    assert opened.value
    expect(page.locator("#inspector")).to_be_hidden()


def test_it_opens_the_panel_beside_the_dashboard(dash, site):
    pencil(dash, "Plex")
    expect(dash.locator("#dashboard")).to_be_visible()
    expect(dash.locator("#f-name")).to_have_value("Plex")
    expect(dash.locator(".dash-tile.is-selected .dash-label")).to_have_text("Plex")
    assert len(dash.context.pages) == 1  # the link under it wasn't followed
    dash.fill("#f-name", "Plex 2")
    dash.fill("#f-description", "Films")
    plex = cell(dash, "Plex 2")
    expect(plex.locator(".dash-sub")).to_have_text("Films")
    saved(dash)
    assert list(site.read()[0]["Media"][0]) == ["Plex 2"]
    assert site.read()[0]["Media"][0]["Plex 2"]["widget"] == {"type": "plex", "key": "abc"}
    dash.keyboard.press("Escape")
    expect(dash.locator("#inspector")).to_be_hidden()
    expect(dash.locator("#undo")).to_be_hidden()


def test_from_a_service_to_a_bookmark(dash, site):
    pencil(dash, "Plex")
    pencil(dash, "GitHub")
    expect(dash.locator("#inspector-title")).to_have_text("Bookmark")
    expect(dash.locator("#f-abbr")).to_have_value("GH")
    dash.fill("#f-href", "")
    held(dash)
    dash.click("#save-state")
    expect(dash.locator("#href-error")).to_have_text("A bookmark needs an address.")
    expect(dash.locator("#dashboard")).to_be_visible()
    dash.fill("#f-href", "https://github.com/hyprlab")
    saved(dash)
    assert site.read("bookmarks")[0]["Developer"][0]["GitHub"][0]["href"] == "https://github.com/hyprlab"


def test_delete_duplicate_move_and_undo(dash):
    names = dash.locator(".dash-group").first.locator(".dash-label")
    pencil(dash, "Plex")
    dash.click("#item-duplicate")
    expect(names).to_have_text(["Plex", "Plex (copy)", "Sonarr"])
    dash.click("#item-delete")
    expect(names).to_have_text(["Plex", "Sonarr"])
    expect(dash.locator("#inspector")).to_be_hidden()
    dash.click(".toast button")
    expect(names).to_have_text(["Plex", "Plex (copy)", "Sonarr"])
    pencil(dash, "Sonarr")
    dash.select_option("#f-section", label="Network")
    expect(names).to_have_text(["Plex", "Plex (copy)"])
    dash.keyboard.press("Control+z")
    dash.click("#undo")
    expect(names).to_have_text(["Plex", "Sonarr"])
    saved(dash)


def test_one_panel_at_a_time(dash):
    dash.click("#customize")
    expect(dash.locator("#styler")).to_be_in_viewport()
    pencil(dash, "Plex")
    expect(dash.locator("#styler")).to_be_hidden()
    panel = dash.locator("#inspector").bounding_box()
    last = dash.locator(".dash-group").last.bounding_box()
    assert last["x"] + last["width"] <= panel["x"]
    dash.click("#customize")
    expect(dash.locator("#styler")).to_be_in_viewport()
    expect(dash.locator("#inspector")).to_be_hidden()


def test_with_the_keyboard(dash):
    plex = cell(dash, "Plex").locator(".dash-tile")
    plex.focus()
    dash.keyboard.press("e")
    expect(dash.locator("#f-name")).to_be_focused()
    expect(dash.locator("#f-name")).to_have_value("Plex")
    dash.keyboard.press("Escape")
    expect(plex).to_be_focused()


def test_a_group_inside_a_group_has_none(site):
    site.write(
        "services",
        "- Media:\n  - Plex: {href: 'http://plex.lan'}\n  - Music:\n    - Navidrome: {href: 'http://n.lan'}\n",
    )
    page = site.open("/?view=dashboard")
    expect(cell(page, "Plex").locator(".dash-edit")).to_have_count(1)
    expect(cell(page, "Navidrome").locator(".dash-edit")).to_have_count(0)


def test_typing_does_not_load_the_icon_again(dash):
    pencil(dash, "Sonarr")
    image = cell(dash, "Sonarr").locator(".plate img")
    image.evaluate("(el) => { window.before = el; }")
    dash.locator("#f-description").press_sequentially("Series")
    expect(cell(dash, "Sonarr").locator(".dash-sub")).to_have_text("Series")
    assert image.evaluate("(el) => el === window.before")
