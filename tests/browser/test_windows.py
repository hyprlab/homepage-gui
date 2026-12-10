"""The icon chooser, settings, the first run, and the page on a phone."""

import pytest
from playwright.sync_api import expect

from discovery import TIME_BUDGET

from .conftest import PHONE, answer_icons, names, save, start_server, tile

PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cf50"
    "0f0003860180"
    "5a34 7d6b0000000049454e44ae426082".replace(" ", "")
)


def choose_icon(page, name):
    tile(page, name).click()
    page.click("#icon-browse")


def test_choose_an_icon(site, page):
    choose_icon(page, "Plex")
    page.fill("#icon-search", "plex")
    results = page.locator(".result[data-value]")
    expect(results).to_have_count(4)
    expect(results.first).to_have_attribute("data-value", "plex.svg")
    results.first.click()
    expect(page.locator("#chooser")).to_be_hidden()
    expect(page.locator("#f-icon")).to_have_value("plex.svg")
    save(page)
    assert site.read()[0]["Media"][0]["Plex"]["icon"] == "plex.svg"


def test_color_the_results(page):
    page.evaluate("localStorage.setItem('hg-icon-src', 'all')")
    choose_icon(page, "Plex")
    page.fill("#icon-search", "plex")
    page.wait_for_selector("[data-key='mdi-plex']")
    page.check("#tint-on")
    page.fill("#tint-color", "#ff0000")
    page.click("[data-key='mdi-plex']")
    expect(page.locator("#f-icon")).to_have_value("mdi-plex-#ff0000")
    page.click("#icon-color-reset")
    expect(page.locator("#f-icon")).to_have_value("mdi-plex")


def test_escape_closes_one_thing_at_a_time(page):
    choose_icon(page, "Plex")
    page.fill("#icon-search", "plex")
    page.keyboard.press("Escape")
    expect(page.locator("#chooser")).to_be_hidden()
    expect(page.locator("#inspector")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("#inspector")).to_be_hidden()


def test_upload_use_and_delete_an_icon(site, page):
    choose_icon(page, "Plex")
    page.set_input_files("#upload-input", {"name": "mine.png", "mimeType": "image/png", "buffer": PNG})
    mine = page.locator(".result[data-value='/icons/mine.png']")
    expect(mine).to_be_visible()
    expect(page.locator(".toast")).to_contain_text("Homepage needs a restart")
    mine.hover()
    mine.get_by_label("Delete mine.png").click()
    page.click("#ask-yes")
    expect(page.locator("#chooser-blank")).to_contain_text("Nothing uploaded yet")


def test_compare_and_restore_a_backup(site, page):
    tile(page, "Plex").click()
    page.fill("#f-name", "Plex Media Server")
    save(page)
    page.click(".sidebar [data-settings]")
    page.click("#tab-backups")
    page.locator("#backups-list").get_by_text("Compare").first.click()
    expect(page.locator("#review .add")).to_contain_text("Plex Media Server")
    page.keyboard.press("Escape")
    page.locator("#backups-list").get_by_text("Restore").first.click()
    page.click("#ask-yes")
    expect(tile(page, "Plex")).to_be_visible()
    assert "Plex Media Server" not in site.text()


def test_use_a_different_file(site, page):
    (site.config / "other").mkdir(exist_ok=True)
    (site.config / "other" / "services.yaml").write_text("---\n- Lab:\n  - Pi: {href: http://pi}\n")
    page.click(".sidebar [data-settings]")
    page.click("#tab-homepage")
    page.click("#files-change")
    # It looks through every mount, for up to six seconds.
    page.locator(".place", has_text="/other/services.yaml").click(timeout=15000)
    page.click("#files-use")
    expect(tile(page, "Pi")).to_be_visible()
    # Put it back for the tests that follow: the choice is the server's.
    page.click(".sidebar [data-settings]")
    page.click("#files-change")
    page.locator(".place", has_text=str(site.config / "services.yaml")).first.click()
    page.click("#files-use")
    expect(tile(page, "Plex")).to_be_visible()


def test_about(page):
    page.click(".sidebar [data-settings]")
    page.click("#tab-about")
    version = page.locator(".about-version").inner_text().removeprefix("Version ")
    expect(page.locator(".settings-version")).to_have_text(f"Tiles {version}")
    repo = "https://github.com/hyprlab/tiles"
    for name, href in {
        "GNU AGPL-3.0": "https://www.gnu.org/licenses/agpl-3.0.html",
        "Hyprlab": "https://hyprlab.co",
        f"What's new in {version}": f"{repo}/releases",
        "Source code": repo,
        "Report an issue": f"{repo}/issues",
    }.items():
        link = page.locator("#pane-about").get_by_role("link", name=name, exact=True)
        expect(link).to_have_attribute("href", href)
        expect(link).to_have_attribute("target", "_blank")


@pytest.mark.parametrize(
    "status, body, says, how",
    [
        (200, {"newer": None}, "Tiles is up to date.", False),
        (200, {"newer": "9.0.0"}, "Tiles 9.0.0 is available.", True),
        (502, {"error": "Couldn't get the list."}, "Couldn't get the list.", False),
    ],
)
def test_checking_for_updates(page, status, body, says, how):
    page.route("**/api/updates", lambda route: route.fulfill(status=status, json=body))
    page.click(".sidebar [data-settings]")
    page.click("#tab-about")
    button = page.locator("#update-check")
    before = button.bounding_box()
    button.click()
    expect(page.locator("#update-status")).to_have_text(says)
    expect(page.locator("#update-how")).to_be_visible(visible=how)
    expect(button).to_be_enabled()
    assert button.bounding_box() == before


def test_the_theme_follows_the_system_until_chosen(site):
    page = site.open(color_scheme="dark")
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    page.click("#theme-toggle")
    page.reload()
    expect(page.locator("html")).to_have_attribute("data-theme", "light")


def test_on_a_phone(site):
    page = site.open(viewport=PHONE, has_touch=True, is_mobile=True)
    assert page.evaluate("document.documentElement.scrollWidth") == PHONE["width"]
    page.tap("#menu-open")
    page.locator("#sections .navrow").nth(1).tap()
    expect(page.locator("#sidebar")).not_to_be_in_viewport()
    tile(page, "Router").tap()
    assert page.locator("#inspector").bounding_box()["width"] == PHONE["width"]
    page.fill("#f-description", "Hall cupboard")
    page.tap("#inspector-close")
    save(page)
    assert "Hall cupboard" in site.text()
    page.tap("#menu-open")
    page.tap(".sidebar [data-settings]")
    expect(page.locator("#tab-backups")).to_be_visible()
    page.tap("#tab-backups")
    expect(page.locator("#tab-backups")).to_be_hidden()
    page.keyboard.press("Escape")
    expect(page.locator("#tab-backups")).to_be_visible()


@pytest.mark.parametrize("width", [1440, 1100, 900, 780])
def test_the_panel_never_covers_the_board_or_save(site, width):
    page = site.open(viewport={"width": width, "height": 760})
    tile(page, "Printer").click()
    panel = page.locator("#inspector").bounding_box()
    for part in (tile(page, "Printer"), page.locator("#save"), page.locator("#undo")):
        box = part.bounding_box()
        assert box["x"] >= 0 and box["x"] + box["width"] <= panel["x"] + 1
    assert page.evaluate("document.documentElement.scrollWidth") == width


def test_the_first_run(browser, tmp_path):
    config = tmp_path / "config"
    config.mkdir()
    (config / "services.yaml").write_text("---\n- Lab:\n  - Pi: {href: http://pi}\n")
    process, url = start_server(config)
    context = browser.new_context()
    try:
        answer_icons(context)
        page = context.new_page()
        page.goto(url)
        page.fill("[name=username]", "ada")
        page.fill("[name=password]", "password1")
        page.fill("[name=confirm]", "password2")
        page.keyboard.press("Enter")
        expect(page.locator("[data-step=account] .error")).to_have_text("The two passwords are different.")
        page.fill("[name=confirm]", "password1")
        page.keyboard.press("Enter")
        # The search goes through every mount, for as long as it is allowed to.
        found = page.locator(".place").first
        expect(found).to_contain_text(str(config / "services.yaml"), timeout=(TIME_BUDGET + 5) * 1000)
        page.get_by_role("button", name="Use this file").click()
        page.get_by_role("link", name="Open the editor").click()
        page.wait_for_selector(".tile")
        assert names(page) == [["Lab", ["Pi"]]]
    finally:
        context.close()
        process.terminate()
        process.wait(timeout=10)
