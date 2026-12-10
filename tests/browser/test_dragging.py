"""Dragging services, and whole sections, with the mouse."""

import pytest
import yaml
from playwright.sync_api import expect

from .conftest import DESKTOP, START, drag, names, saved, tile


def test_drag_along_a_section(page):
    drag(page, tile(page, "Plex"), tile(page, "Sonarr"), below=True)
    assert names(page)[0][1] == ["Sonarr", "Plex"]


def test_drag_to_another_section(page):
    drag(page, tile(page, "Plex"), tile(page, "Printer"))
    board = names(page)
    assert board[0][1] == ["Sonarr"] and "Plex" in board[1][1]


@pytest.mark.parametrize("name", ["Sonarr", "Plex", "Printer"])
def test_dropping_something_does_not_open_it(page, name):
    # Firefox sends a click to whatever was dropped; here that is done by hand.
    page.evaluate(
        """() => window.addEventListener("pointerup", (e) => {
          const at = [e.clientX, e.clientY];
          setTimeout(() => document.elementFromPoint(...at).click());
        }, { capture: true, once: true })"""
    )
    drag(page, tile(page, "Plex"), tile(page, name), below=True)
    expect(page.locator("#inspector")).to_be_hidden()
    page.wait_for_timeout(60)
    tile(page, "Plex").click()
    expect(page.locator("#f-name")).to_have_value("Plex")


def test_drop_below_a_short_section(page):
    for name in ("Plex", "Sonarr"):
        drag(page, tile(page, name), tile(page, "Printer"), below=True)
    assert [len(items) for _, items in names(page)] == [0, 4]
    page.click("#undo")
    box = tile(page, names(page)[1][1][2]).bounding_box()
    last = page.locator(".group").first.locator(".tiles").bounding_box()
    assert last["y"] + last["height"] >= box["y"] + box["height"] - 1


def test_drop_on_a_section_in_the_sidebar(page):
    drag(page, tile(page, "Plex"), page.locator("#sections .navrow").nth(1))
    assert names(page) == [["Media", ["Sonarr"]], ["Network", ["Router", "Printer", "Plex"]]]
    page.click("#undo")
    assert names(page) == START


@pytest.mark.parametrize("layout", ["tiles", "list"])
@pytest.mark.parametrize("motion", ["reduce", "no-preference"])
def test_drag_a_whole_section(site, layout, motion):
    groups = [{f"Section {g}": [{f"Service {g}-{n}": {"ping": "x"}} for n in range(9)]} for g in range(8)]
    site.write("services", yaml.safe_dump(groups))
    page = site.open(reduced_motion=motion)
    page.click(f".topbar [data-layout={layout}]")
    heads = page.locator(".board .group-head")
    heads.nth(6).evaluate("(el) => el.scrollIntoView({ block: 'center' })")
    box = heads.nth(6).bounding_box()
    page.mouse.move(box["x"] + 30, box["y"] + 15)
    page.mouse.down()
    page.mouse.move(box["x"] + 34, box["y"] + 23, steps=4)
    page.wait_for_timeout(400)
    # Folded up, and still under the pointer.
    assert abs(heads.nth(6).bounding_box()["y"] - box["y"]) < 8
    to = heads.nth(4).bounding_box()
    page.mouse.move(to["x"] + 40, to["y"] + 12, steps=12)
    page.wait_for_timeout(250)
    page.mouse.up()
    page.wait_for_timeout(400)
    assert [group for group, _ in names(page)] == [f"Section {g}" for g in (0, 1, 2, 3, 6, 4, 5, 7)]
    assert page.evaluate("document.documentElement.dataset.sorting") is None
    assert page.evaluate("document.activeElement === document.body")
    assert 60 <= heads.nth(4).bounding_box()["y"] < DESKTOP["height"] - 34
    saved(page)
    assert list(site.read()[4]) == ["Section 6"]


def test_a_section_name_is_still_for_typing(page):
    name = page.locator(".group-name").first
    name.click()
    name.fill("Films")
    box = name.bounding_box()
    page.mouse.move(box["x"] + 8, box["y"] + 15)
    page.mouse.down()
    page.mouse.move(box["x"] + 60, box["y"] + 15, steps=6)
    page.mouse.up()
    assert page.evaluate("getSelection().toString()") != ""
    assert [group for group, _ in names(page)] == ["Films", "Network"]
