"""Arranging things: the board, the sidebar, the panel, undo and the keyboard."""

import yaml
from playwright.sync_api import expect

from .conftest import drag, names, save, tile

START = [["Media", ["Plex", "Sonarr"]], ["Network", ["Router", "Printer"]]]


def test_it_shows_the_file(page):
    assert names(page) == START
    expect(page.locator("#save")).to_be_disabled()
    expect(page.locator("#unsaved")).to_be_hidden()
    expect(page.locator(".navlist [data-kind=services] .navrow-count")).to_have_text("4")
    expect(page.locator(".navlist [data-kind=bookmarks] .navrow-count")).to_have_text("1")


def test_editing_shows_as_it_is_typed_and_undoes_as_one(page):
    tile(page, "Plex").click()
    page.fill("#f-description", "")
    page.type("#f-description", "Everything to watch")
    expect(page.locator(".tile-sub").first).to_have_text("Everything to watch")
    expect(page.locator("#unsaved-count")).to_have_text("1")
    page.click("#undo")
    expect(page.locator("#f-description")).to_have_value("Films and series")
    expect(page.locator("#unsaved")).to_be_hidden()
    page.click("#redo")
    expect(page.locator("#f-description")).to_have_value("Everything to watch")


def test_typing_back_what_was_there_is_no_change(page):
    tile(page, "Plex").click()
    page.fill("#f-name", "Plexx")
    expect(page.locator("#unsaved-count")).to_have_text("1")
    page.fill("#f-name", "Plex")
    expect(page.locator("#unsaved")).to_be_hidden()


def test_the_panel_opens_without_moving_what_was_clicked(page):
    before = tile(page, "Printer").bounding_box()["y"]
    tile(page, "Printer").click()
    expect(page.locator("#inspector")).to_be_visible()
    assert abs(tile(page, "Printer").bounding_box()["y"] - before) < 2


# Reads each frame last, as it will be painted: the panel's edge, where the tile
# is, and how many columns there are.
SLIDE = """async (button) => {
  const board = document.querySelector("#board"), panel = document.querySelector("#inspector");
  const tile = document.querySelector("[data-test-tile]"), seen = [];
  const watch = new ResizeObserver(() => seen.push([
    panel.getBoundingClientRect().left, tile.getBoundingClientRect().top,
    getComputedStyle(board).gridTemplateColumns.split(" ").length]));
  watch.observe(board);
  document.querySelector(button).click();
  await new Promise((done) => setTimeout(done, 600));
  watch.disconnect();
  return seen;
}"""


def test_the_panel_slides_and_the_clicked_one_holds_still(site):
    groups = [{f"Section {g}": [{f"Service {g}-{n}": {"ping": "x"}} for n in range(9)]} for g in range(12)]
    site.write("services", yaml.safe_dump(groups))
    page = site.open(viewport={"width": 1280, "height": 800}, reduced_motion="no-preference")
    clicked = tile(page, "Service 6-4")
    clicked.evaluate("(el) => { el.dataset.testTile = ''; el.scrollIntoView({ block: 'center' }); }")
    top = clicked.bounding_box()["y"]
    for button, end in (("[data-test-tile]", 1280 - 372), ("#inspector-close", 1280)):
        seen = page.evaluate(SLIDE, button)
        assert len({x for x, _, _ in seen if 1280 - 371 < x < 1279}) > 2
        assert len({columns for _, _, columns in seen}) > 1
        assert all(abs(y - top) < 2 for _, y, _ in seen)
        assert seen[-1][0] == end
    expect(page.locator("#inspector")).to_be_hidden()


def test_sections_stand_side_by_side_and_read_downwards(page):
    plex, sonarr, router = (tile(page, name).bounding_box() for name in ("Plex", "Sonarr", "Router"))
    assert plex["x"] == sonarr["x"] and plex["y"] < sonarr["y"]
    assert plex["y"] == router["y"] and plex["x"] < router["x"]


def test_add_one_and_leave_it_blank(page):
    page.click("#add-item")
    expect(page.locator("#f-name")).to_be_focused()
    expect(page.locator(".tile")).to_have_count(5)
    page.keyboard.press("Escape")
    assert names(page) == START
    expect(page.locator("#undo")).to_be_disabled()


def test_add_one_to_a_section(page):
    page.get_by_label("Add a service here").nth(1).click()
    page.keyboard.type("Switch")
    assert names(page)[1] == ["Network", ["Router", "Printer", "Switch"]]


def test_a_new_one_is_offered_the_logos_that_match(page):
    page.click("#add-item")
    page.keyboard.type("Home Assistant")
    offers = page.locator("#icon-suggest button")
    expect(offers).to_have_count(2)
    offers.first.click()
    expect(page.locator("#f-icon")).to_have_value("home-assistant.svg")
    expect(page.locator("#icon-suggest")).to_be_hidden()


def test_delete_and_undo(page):
    tile(page, "Sonarr").click()
    page.click("#item-delete")
    assert names(page)[0] == ["Media", ["Plex"]]
    expect(page.locator("#inspector")).to_be_hidden()
    page.click(".toast button")
    assert names(page) == START


def test_duplicates_get_names_of_their_own(site, page):
    for _ in range(2):
        tile(page, "Plex").click()
        page.click("#item-duplicate")
    assert names(page)[0][1] == ["Plex", "Plex (copy 2)", "Plex (copy)", "Sonarr"]
    save(page)
    assert site.read()[0]["Media"][1]["Plex (copy 2)"]["widget"] == {"type": "plex", "key": "abc"}


def test_drag_along_a_section(page):
    drag(page, tile(page, "Plex"), tile(page, "Sonarr"), below=True)
    assert names(page)[0][1] == ["Sonarr", "Plex"]


def test_drag_to_another_section(page):
    drag(page, tile(page, "Plex"), tile(page, "Printer"))
    board = names(page)
    assert board[0][1] == ["Sonarr"] and "Plex" in board[1][1]


def test_drop_below_a_short_section(page):
    for name in ("Plex", "Sonarr"):
        drag(page, tile(page, name), tile(page, "Printer"), below=True)
    assert [len(items) for _, items in names(page)] == [0, 4]
    page.click("#undo")
    box = tile(page, names(page)[1][1][2]).bounding_box()
    last = page.locator(".group").first.locator(".tiles").bounding_box()
    assert last["y"] + last["height"] >= box["y"] + box["height"] - 1


def test_add_goes_to_the_section_last_used(page):
    page.locator("#sections .navrow").nth(1).click()
    page.click("#add-item")
    page.keyboard.type("Switch")
    assert names(page)[1][1] == ["Router", "Printer", "Switch"]


def test_drop_on_a_section_in_the_sidebar(page):
    drag(page, tile(page, "Plex"), page.locator("#sections .navrow").nth(1))
    assert names(page) == [["Media", ["Sonarr"]], ["Network", ["Router", "Printer", "Plex"]]]
    page.click("#undo")
    assert names(page) == START


def test_move_with_the_section_field(page):
    tile(page, "Plex").click()
    page.select_option("#f-section", label="Network")
    assert names(page)[1][1] == ["Router", "Printer", "Plex"]


def test_sections_are_added_renamed_ordered_and_deleted(page):
    page.click("#add-section")
    page.keyboard.type("Home")
    assert names(page)[2] == ["Home", []]
    drag(page, page.locator("#sections .navrow").nth(2), page.locator("#sections .navrow").first)
    assert [group for group, _ in names(page)][0] == "Home"
    page.locator(".group", has_text="Plex").get_by_label("More for this section").click()
    page.get_by_role("menuitem", name="Delete section").click()
    expect(page.locator(".toast")).to_contain_text("Deleted Media and its 2 services")
    assert [group for group, _ in names(page)] == ["Home", "Network"]
    page.click(".toast button")
    assert len(names(page)) == 3


def test_sort_a_section(page):
    page.get_by_label("More for this section").nth(1).click()
    page.get_by_role("menuitem", name="Sort A to Z").click()
    assert names(page)[1][1] == ["Printer", "Router"]


def test_find(page):
    page.keyboard.press("/")
    page.keyboard.type("10.0.0")
    assert names(page) == [["Network", ["Router"]]]
    expect(page.locator(".group-count").nth(1)).to_have_text("1 of 2")
    page.keyboard.press("Escape")
    assert names(page) == START


def test_find_nothing_and_add_it(page):
    page.fill("#search", "Jellyfin")
    page.get_by_role("button", name="Add a service called Jellyfin").click()
    expect(page.locator("#f-name")).to_have_value("Jellyfin")
    assert names(page)[0][1] == ["Plex", "Sonarr", "Jellyfin"]


def test_the_keyboard_alone(page):
    page.locator(".tile").first.focus()
    page.keyboard.press("ArrowRight")
    expect(tile(page, "Router")).to_be_focused()
    page.keyboard.press("ArrowLeft")
    page.keyboard.press("ArrowDown")
    expect(tile(page, "Sonarr")).to_be_focused()
    page.keyboard.press("Alt+ArrowUp")
    assert names(page)[0][1] == ["Sonarr", "Plex"]
    page.keyboard.press("Alt+ArrowRight")
    assert names(page)[1][1] == ["Sonarr", "Router", "Printer"]
    page.keyboard.press("Enter")
    expect(page.locator("#f-name")).to_be_focused()
    page.keyboard.press("Escape")
    expect(tile(page, "Sonarr")).to_be_focused()
    page.keyboard.press("Delete")
    expect(tile(page, "Router")).to_be_focused()
    page.keyboard.press("Control+z")
    assert names(page)[1][1] == ["Sonarr", "Router", "Printer"]


def test_undo_stays_with_its_file(page):
    tile(page, "Plex").click()
    page.click("#item-delete")
    page.click(".navlist [data-kind=bookmarks]")
    assert names(page) == [["Developer", ["GitHub"]]]
    expect(page.locator(".toast")).to_have_count(0)
    expect(page.locator("#undo")).to_be_disabled()
    expect(page.locator(".navlist [data-kind=services] .fresh")).to_be_visible()
    page.go_back()
    page.click("#undo")
    assert names(page) == START


def test_tiles_or_a_list_is_remembered(page):
    page.click(".topbar [data-layout=list]")
    page.reload()
    page.wait_for_selector(".tile")
    expect(page.locator("#board")).to_have_attribute("data-layout", "list")
