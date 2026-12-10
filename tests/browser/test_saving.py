"""What reaches the files, what is refused, and what must never be lost."""

from playwright.sync_api import expect

from .conftest import START, drag, held, keep, names, saved, tile


def test_what_the_panel_changes_waits_for_its_save(site, page):
    before = site.text()
    tile(page, "Printer").click()
    expect(page.locator("#draft-bar")).to_be_hidden()
    page.fill("#f-description", "Upstairs")
    page.fill("#f-href", "http://printer.home")
    expect(tile(page, "Printer")).to_contain_text("Upstairs")
    expect(page.locator("#draft-bar")).to_be_visible()
    page.wait_for_timeout(900)
    assert site.text() == before
    keep(page)
    expect(page.locator("#draft-bar")).to_be_hidden()
    assert site.read()[1]["Network"][1] == {
        "Printer": {"href": "http://printer.home", "description": "Upstairs"}
    }
    assert site.read()[0]["Media"][0]["Plex"]["widget"] == {"type": "plex", "key": "abc"}


def test_discard_puts_it_back_and_can_be_undone(site, page):
    tile(page, "Sonarr").click()
    page.fill("#f-name", "Sonarr 4")
    page.select_option("#f-section", label="Network")
    assert names(page)[1][1] == ["Router", "Printer", "Sonarr 4"]
    page.click("#draft-discard")
    assert names(page) == START
    expect(page.locator("#f-name")).to_have_value("Sonarr")
    page.click("#undo")
    assert names(page)[1][1] == ["Router", "Printer", "Sonarr 4"]
    keep(page)
    assert list(site.read()[1]["Network"][2]) == ["Sonarr 4"]


def test_arranging_saves_itself_and_leaves_a_draft_alone(site, page):
    tile(page, "Plex").click()
    page.fill("#f-description", "Not yet")
    drag(page, tile(page, "Printer"), tile(page, "Router"))
    saved(page)
    assert [list(s)[0] for s in site.read()[1]["Network"]] == ["Printer", "Router"]
    assert "Not yet" not in site.text()
    # The draft itself, dragged: its place is saved, what was typed isn't.
    drag(page, tile(page, "Plex"), tile(page, "Sonarr"), below=True)
    saved(page)
    assert [list(s)[0] for s in site.read()[0]["Media"]] == ["Sonarr", "Plex"]
    assert "Not yet" not in site.text()
    keep(page)
    assert site.read()[0]["Media"][1]["Plex"]["description"] == "Not yet"


def test_deleting_duplicating_and_undoing_save_themselves(site, page):
    tile(page, "Sonarr").click()
    page.click("#item-delete")
    saved(page)
    assert "Sonarr" not in site.text()
    page.click(".toast button")
    saved(page)
    assert "Sonarr" in site.text()
    tile(page, "Plex").click()
    page.click("#item-duplicate")
    saved(page)
    assert "Plex (copy)" in site.text()


def test_a_draft_left_behind_is_marked(site, page):
    tile(page, "Printer").click()
    page.fill("#f-description", "Upstairs")
    expect(tile(page, "Printer").locator(".fresh")).to_be_visible()
    page.keyboard.press("Escape")
    held(page)
    page.click("#save-state")
    expect(page.locator("#f-description")).to_have_value("Upstairs")
    expect(page.locator(".toast")).to_contain_text("Press Save in the panel")
    keep(page)
    expect(tile(page, "Printer").locator(".fresh")).to_be_hidden()
    assert "Upstairs" in site.text()


def test_both_files(site, page):
    tile(page, "Printer").click()
    page.fill("#f-description", "Upstairs")
    keep(page)
    page.click(".navlist [data-kind=bookmarks]")
    tile(page, "GitHub").click()
    page.fill("#f-description", "Code")
    page.keyboard.press("Control+s")
    saved(page)
    assert "Upstairs" in site.text() and "Code" in site.text("bookmarks")


def test_leaving_at_once_loses_nothing(site, page):
    tile(page, "Printer").click()
    page.click("#item-delete")
    page.reload()
    expect(tile(page, "Router")).to_be_visible()
    assert "Printer" not in site.text()


def test_typing_on_while_it_saves(site, page):
    tile(page, "Printer").click()
    page.fill("#f-description", "Upstairs")
    page.click("#draft-save")
    page.locator("#f-description").press_sequentially(", by the window", delay=60)
    saved(page)
    assert site.read()[1]["Network"][1]["Printer"]["description"] == "Upstairs"
    expect(page.locator("#draft-bar")).to_be_visible()
    keep(page)
    assert site.read()[1]["Network"][1]["Printer"]["description"] == "Upstairs, by the window"


def test_it_tries_again_when_the_server_is_back(site, page):
    page.route("**/api/config", lambda route: route.abort())
    tile(page, "Printer").click()
    page.click("#item-delete")
    held(page)
    expect(page.locator(".toast")).to_contain_text("Can't reach the server")
    page.unroute("**/api/config")
    page.click("#save-state")
    saved(page)
    assert "Printer" not in site.text()


def test_nothing_is_drawn_again_under_a_drag(site, page):
    tile(page, "Sonarr").click()
    page.click("#item-delete")
    box = tile(page, "Router").bounding_box()
    page.mouse.move(box["x"] + 20, box["y"] + 20)
    page.mouse.down()
    page.mouse.move(box["x"] + 40, box["y"] + 40, steps=5)
    page.wait_for_timeout(900)
    assert "Sonarr" in site.text()
    page.mouse.up()
    saved(page)
    assert "Sonarr" not in site.text()


def test_a_round_of_changes_makes_one_backup(site, page):
    folder = site.config / ".tiles-backups"
    count = lambda: len(list(folder.glob("services-*")))  # noqa: E731
    before = count()
    tile(page, "Plex").click()
    for text in ("One", "Two", "Three"):
        page.fill("#f-description", text)
        keep(page)
    assert count() == before + 1
    newest = max(folder.glob("services-*"), key=lambda path: path.name)
    assert "Films and series" in newest.read_text()


def test_a_change_on_disk_is_never_overwritten_quietly(site, page):
    site.write("services", site.text().replace("Printer", "Plotter"))
    tile(page, "Plex").click()
    page.fill("#f-description", "Mine")
    page.click("#draft-save")
    expect(page.locator("#ask-title")).to_contain_text("changed by something else")
    page.click("#ask-no")
    expect(tile(page, "Plotter")).to_be_visible()
    saved(page)
    assert "Plotter" in site.text() and "Mine" not in site.text()
    # Undo is the way back to the other one.
    page.click("#undo")
    saved(page)
    assert "Mine" in site.text() and "Plotter" not in site.text()


def test_or_it_is_replaced_and_kept_in_the_backups(site, page):
    site.write("services", site.text().replace("Printer", "Plotter"))
    tile(page, "Plex").click()
    page.fill("#f-description", "Mine")
    page.click("#draft-save")
    page.click("#ask-yes")
    saved(page)
    assert "Mine" in site.text() and "Plotter" not in site.text()
    backups = (site.config / ".tiles-backups").glob("services-*")
    assert any("Plotter" in path.read_text() for path in backups)


def test_losing_comments_is_said(site):
    site.write("services", "# Mine, by hand\n" + site.text())
    page = site.open()
    tile(page, "Plex").click()
    page.click("#item-duplicate")
    expect(page.locator(".toast")).to_contain_text("Comments in services.yaml can't be kept")


def test_a_change_on_disk_is_picked_up_when_there_is_nothing_to_lose(site, page):
    site.write("services", site.text().replace("Printer", "Plotter"))
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(tile(page, "Plotter")).to_be_visible()


def test_a_bookmark_needs_an_address(site):
    page = site.open("/?view=bookmarks")
    page.click("#add-item")
    page.keyboard.type("Nowhere")
    page.click("#draft-save")
    expect(page.locator("#href-error")).to_have_text("A bookmark needs an address.")
    saved(page)
    assert "Nowhere" not in site.text("bookmarks")
    page.fill("#f-href", "https://example.com")
    keep(page)
    assert site.read("bookmarks")[0]["Developer"][1] == {"Nowhere": [{"href": "https://example.com"}]}


def test_other_settings_are_yaml_and_checked(site, page):
    tile(page, "Plex").click()
    expect(page.locator("#f-more")).to_have_value("widget:\n  type: plex\n  key: abc")
    page.fill("#f-more", "widget: {")
    expect(page.locator("#more-error")).to_contain_text("Line")
    page.fill("#f-more", "href: http://elsewhere")
    expect(page.locator("#more-error")).to_contain_text("has its own field")
    page.fill("#f-description", "Films")
    keep(page)
    assert site.read()[0]["Media"][0]["Plex"]["widget"] == {"type": "plex", "key": "abc"}
    page.fill("#f-more", "server: docker\ncontainer: plex")
    keep(page)
    assert site.read()[0]["Media"][0]["Plex"] == {
        "href": "http://plex.lan:32400",
        "description": "Films",
        "server": "docker",
        "container": "plex",
    }


def test_hand_written_oddities_survive(site):
    odd = (
        "---\n- Media:\n  - Plex: {href: a}\n    Jellyfin: {href: b}\n  - Nested:\n    - Inner: {href: c}\n"
        "- Layout: {style: row}\n- Two:\n  - Empty:\n      href:\n      siteMonitor: http://x\n"
    )
    site.write("services", odd)
    before = site.read()
    page = site.open()
    tile(page, "Plex").click()
    expect(page.locator("#extra-note")).to_contain_text("Jellyfin")
    tile(page, "Nested").click()
    expect(page.locator("#nested-note")).to_contain_text("a group inside")
    expect(page.locator("#f-href")).to_be_hidden()
    tile(page, "Empty").click()
    page.fill("#f-name", "Full")
    keep(page)
    before[2]["Two"] = [{"Full": before[2]["Two"][0]["Empty"]}]
    assert site.read() == before


def test_a_missing_file_is_started(site):
    (site.config / "bookmarks.yaml").unlink()
    page = site.open("/?view=bookmarks")
    page.click(".blank .btn")
    page.keyboard.type("Reading")
    page.get_by_label("Add a bookmark here").click()
    page.keyboard.type("News")
    page.fill("#f-href", "https://news.example")
    keep(page)
    assert site.read("bookmarks") == [{"Reading": [{"News": [{"href": "https://news.example"}]}]}]


def test_a_broken_file_says_so_and_is_left_alone(site):
    broken = "- Media:\n  - Plex: {href: a\n"
    site.write("services", broken)
    page = site.open()
    expect(page.locator(".blank h2")).to_have_text("services.yaml can't be read")
    assert site.text() == broken


def test_signing_out_elsewhere_loses_nothing(site, page):
    tile(page, "Plex").click()
    page.context.clear_cookies()
    page.fill("#f-description", "Kept")
    page.click("#draft-save")
    expect(page.locator(".toast")).to_contain_text("Your changes are still here")
    with page.context.expect_page() as opened:
        page.click(".toast button")
    login = opened.value
    login.fill("[name=username]", "ada")
    login.fill("[name=password]", "password1")
    login.click("button.btn--main")
    login.wait_for_selector(".tile")
    page.bring_to_front()
    page.click("#save-state")
    saved(page)
    assert "Kept" in site.text()
    assert names(page)[0][0] == "Media"
