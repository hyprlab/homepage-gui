"""What reaches the files, what is refused, and what must never be lost."""

from playwright.sync_api import expect

from .conftest import names, save, tile


def test_save_writes_only_what_changed(site, page):
    tile(page, "Printer").click()
    page.fill("#f-description", "Upstairs")
    save(page)
    assert site.read()[1]["Network"][1] == {
        "Printer": {"href": "http://printer.lan", "description": "Upstairs"}
    }
    assert site.read()[0]["Media"][0]["Plex"]["widget"] == {"type": "plex", "key": "abc"}
    expect(page.locator("#unsaved")).to_be_hidden()
    expect(page.locator("#save")).to_be_disabled()


def test_one_save_for_both_files(site, page):
    tile(page, "Printer").click()
    page.fill("#f-description", "Upstairs")
    page.click(".navlist [data-kind=bookmarks]")
    tile(page, "GitHub").click()
    page.fill("#f-description", "Code")
    expect(page.locator("#unsaved-count")).to_have_text("2")
    page.keyboard.press("Control+s")
    page.wait_for_selector("#save:has-text('Saved')")
    assert "Upstairs" in site.text() and "Code" in site.text("bookmarks")


def test_review_shows_the_lines_that_change(site, page):
    tile(page, "Printer").click()
    page.fill("#f-href", "http://printer.home")
    page.click("#unsaved")
    expect(page.locator("#review .del")).to_have_text("−      href: http://printer.lan")
    expect(page.locator("#review .add")).to_have_text("+      href: http://printer.home")
    page.click("#review-discard")
    expect(page.locator("#f-href")).to_have_value("http://printer.lan")
    page.click(".toast button")
    expect(page.locator("#f-href")).to_have_value("http://printer.home")


def test_a_change_on_disk_is_never_overwritten_quietly(site, page):
    tile(page, "Plex").click()
    page.fill("#f-description", "Mine")
    site.write("services", site.text().replace("Printer", "Plotter"))
    page.click("#save")
    expect(page.locator("#ask-title")).to_contain_text("changed by something else")
    page.locator("#ask").get_by_text("Cancel").click()
    assert "Plotter" in site.text() and "Mine" not in site.text()
    page.click("#save")
    page.click("#ask-yes")
    page.wait_for_selector("#save:has-text('Saved')")
    assert "Mine" in site.text()


def test_a_change_on_disk_is_picked_up_when_there_is_nothing_to_lose(site, page):
    site.write("services", site.text().replace("Printer", "Plotter"))
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(tile(page, "Plotter")).to_be_visible()


def test_a_bookmark_needs_an_address(site):
    page = site.open("/?view=bookmarks")
    page.click("#add-item")
    page.keyboard.type("Nowhere")
    page.click("#save")
    expect(page.locator("#href-error")).to_have_text("A bookmark needs an address.")
    assert "Nowhere" not in site.text("bookmarks")
    page.fill("#f-href", "https://example.com")
    save(page)
    assert site.read("bookmarks")[0]["Developer"][1] == {"Nowhere": [{"href": "https://example.com"}]}


def test_other_settings_are_yaml_and_checked(site, page):
    tile(page, "Plex").click()
    expect(page.locator("#f-more")).to_have_value("widget:\n  type: plex\n  key: abc")
    page.fill("#f-more", "widget: {")
    expect(page.locator("#more-error")).to_contain_text("Line")
    page.fill("#f-more", "href: http://elsewhere")
    expect(page.locator("#more-error")).to_contain_text("has its own field")
    page.fill("#f-description", "Films")
    page.click("#save")
    expect(page.locator(".toast")).to_contain_text("Fix the YAML")
    page.fill("#f-more", "server: docker\ncontainer: plex")
    save(page)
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
    save(page)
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
    save(page)
    assert site.read("bookmarks") == [{"Reading": [{"News": [{"href": "https://news.example"}]}]}]


def test_a_broken_file_says_so_and_is_left_alone(site):
    broken = "- Media:\n  - Plex: {href: a\n"
    site.write("services", broken)
    page = site.open()
    expect(page.locator(".blank h2")).to_have_text("services.yaml can't be read")
    expect(page.locator("#save")).to_be_disabled()
    assert site.text() == broken


def test_signing_out_elsewhere_loses_nothing(site, page):
    tile(page, "Plex").click()
    page.fill("#f-description", "Kept")
    page.context.clear_cookies()
    page.click("#save")
    expect(page.locator(".toast")).to_contain_text("Your changes are still here")
    with page.context.expect_page() as opened:
        page.click(".toast button")
    login = opened.value
    login.fill("[name=username]", "ada")
    login.fill("[name=password]", "password1")
    login.click("button.btn--main")
    login.wait_for_selector(".tile")
    save(page)
    assert "Kept" in site.text()
    assert names(page)[0][0] == "Media"
