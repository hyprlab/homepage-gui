"""What reaches the files, what is refused, and what must never be lost."""

from playwright.sync_api import expect

from .conftest import held, names, saved, tile


def test_a_change_is_saved_by_itself_and_changes_only_that(site, page):
    expect(page.get_by_role("button", name="Save", exact=True)).to_have_count(0)
    tile(page, "Printer").click()
    page.fill("#f-description", "Upstairs")
    expect(page.locator("#save-state")).to_have_text("Saved")
    assert site.read()[1]["Network"][1] == {
        "Printer": {"href": "http://printer.lan", "description": "Upstairs"}
    }
    assert site.read()[0]["Media"][0]["Plex"]["widget"] == {"type": "plex", "key": "abc"}
    expect(page.locator("#save-state")).to_be_hidden()


def test_deleting_moving_and_undoing_are_saved_too(site, page):
    tile(page, "Sonarr").click()
    page.click("#item-delete")
    saved(page)
    assert "Sonarr" not in site.text()
    page.click(".toast button")
    saved(page)
    assert "Sonarr" in site.text()
    tile(page, "Sonarr").click()
    page.select_option("#f-section", label="Network")
    saved(page)
    assert list(site.read()[1]["Network"][2]) == ["Sonarr"]
    page.keyboard.press("Control+z")
    saved(page)
    assert list(site.read()[0]["Media"][1]) == ["Sonarr"]


def test_both_files(site, page):
    tile(page, "Printer").click()
    page.fill("#f-description", "Upstairs")
    page.click(".navlist [data-kind=bookmarks]")
    tile(page, "GitHub").click()
    page.fill("#f-description", "Code")
    saved(page)
    assert "Upstairs" in site.text() and "Code" in site.text("bookmarks")


def test_leaving_at_once_loses_nothing(site, page):
    tile(page, "Printer").click()
    page.fill("#f-description", "Upstairs")
    page.reload()
    expect(tile(page, "Printer")).to_contain_text("Upstairs")
    assert "Upstairs" in site.text()


def test_typing_on_while_it_saves(site, page):
    page.route("**/api/config", lambda route: (page.wait_for_timeout(300), route.continue_()))
    tile(page, "Printer").click()
    page.locator("#f-description").press_sequentially("Upstairs, by the window, on the left", delay=60)
    saved(page)
    expect(page.locator("#f-description")).to_have_value("Upstairs, by the window, on the left")
    assert site.read()[1]["Network"][1]["Printer"]["description"] == "Upstairs, by the window, on the left"


def test_it_tries_again_when_the_server_is_back(site, page):
    page.route("**/api/config", lambda route: route.abort())
    tile(page, "Printer").click()
    page.fill("#f-description", "Upstairs")
    held(page)
    expect(page.locator(".toast")).to_contain_text("Can't reach the server")
    expect(tile(page, "Printer").locator(".fresh")).to_be_visible()
    page.unroute("**/api/config")
    page.click("#save-state")
    saved(page)
    expect(tile(page, "Printer").locator(".fresh")).to_be_hidden()
    assert "Upstairs" in site.text()


def test_nothing_is_drawn_again_under_a_drag(site, page):
    tile(page, "Plex").click()
    page.fill("#f-description", "Films")
    box = tile(page, "Router").bounding_box()
    page.mouse.move(box["x"] + 20, box["y"] + 20)
    page.mouse.down()
    page.mouse.move(box["x"] + 40, box["y"] + 40, steps=5)
    page.wait_for_timeout(900)
    assert "description: Films\n" not in site.text()
    page.mouse.up()
    saved(page)
    assert "description: Films\n" in site.text()


def test_a_round_of_changes_makes_one_backup(site, page):
    folder = site.config / ".tiles-backups"
    count = lambda: len(list(folder.glob("services-*")))  # noqa: E731
    before = count()
    tile(page, "Plex").click()
    for text in ("One", "Two", "Three"):
        page.fill("#f-description", text)
        saved(page)
    assert count() == before + 1
    newest = max(folder.glob("services-*"), key=lambda path: path.name)
    assert "Films and series" in newest.read_text()


def test_a_change_on_disk_is_never_overwritten_quietly(site, page):
    site.write("services", site.text().replace("Printer", "Plotter"))
    tile(page, "Plex").click()
    page.fill("#f-description", "Mine")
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
    page.click("#ask-yes")
    saved(page)
    assert "Mine" in site.text() and "Plotter" not in site.text()
    backups = (site.config / ".tiles-backups").glob("services-*")
    assert any("Plotter" in path.read_text() for path in backups)


def test_losing_comments_is_said(site):
    site.write("services", "# Mine, by hand\n" + site.text())
    page = site.open()
    tile(page, "Plex").click()
    page.fill("#f-description", "Films")
    expect(page.locator(".toast")).to_contain_text("Comments in services.yaml can't be kept")


def test_a_change_on_disk_is_picked_up_when_there_is_nothing_to_lose(site, page):
    site.write("services", site.text().replace("Printer", "Plotter"))
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(tile(page, "Plotter")).to_be_visible()


def test_a_bookmark_needs_an_address(site):
    page = site.open("/?view=bookmarks")
    page.click("#add-item")
    page.keyboard.type("Nowhere")
    held(page)
    page.click("#save-state")
    expect(page.locator("#href-error")).to_have_text("A bookmark needs an address.")
    assert "Nowhere" not in site.text("bookmarks")
    page.fill("#f-href", "https://example.com")
    saved(page)
    assert site.read("bookmarks")[0]["Developer"][1] == {"Nowhere": [{"href": "https://example.com"}]}


def test_other_settings_are_yaml_and_checked(site, page):
    tile(page, "Plex").click()
    expect(page.locator("#f-more")).to_have_value("widget:\n  type: plex\n  key: abc")
    page.fill("#f-more", "widget: {")
    expect(page.locator("#more-error")).to_contain_text("Line")
    page.fill("#f-more", "href: http://elsewhere")
    expect(page.locator("#more-error")).to_contain_text("has its own field")
    page.fill("#f-description", "Films")
    saved(page)
    assert site.read()[0]["Media"][0]["Plex"]["widget"] == {"type": "plex", "key": "abc"}
    page.fill("#f-more", "server: docker\ncontainer: plex")
    saved(page)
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
    saved(page)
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
    saved(page)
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
