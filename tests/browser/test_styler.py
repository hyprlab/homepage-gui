"""Customize: how the dashboard looks, changed while looking at it."""

import pytest
from playwright.sync_api import expect

from .conftest import DESKTOP, PHONE, SERVICES

PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d4948445200000001000000010806000000"
    "1f15c4890000000d49444154789c63f8cf50f71f00058001ff56c7a3d10000000049454e44ae426082"
)


@pytest.fixture
def styler(site):
    page = site.open("/?view=dashboard")
    page.click("#customize")
    expect(page.locator("#styler")).to_be_in_viewport()
    return page


def dressed(site, style):
    """The dashboard in that look, without the panel."""
    page = site.open("/?view=dashboard")
    expect(page.locator("#dashboard")).to_have_attribute("data-items", "list")
    page.evaluate("(style) => import('/static/js/dashboard-config.js').then((m) => m.tryStyle(style))", style)
    expect(page.locator("#dashboard")).to_have_attribute("data-items", style["items"])
    return page


def pick(page, name, value):
    page.click(f'[data-style="{name}"][value="{value}"] + span')


def slide(page, name, value):
    page.locator(f'[data-style="{name}"]').fill(str(value))


def style_of(page, selector, name):
    return page.locator(selector).first.evaluate("(el, name) => getComputedStyle(el)[name]", name)


def kept(page, **wanted):
    """Wait until the server has them: kept a moment after the last touch, and
    from a page being left, whenever the browser gets to it."""
    found = {}
    for _ in range(150):
        found = page.evaluate("fetch('/api/dashboard').then((r) => r.json())")["chosen"]
        if wanted.items() <= found.items():
            return
        page.wait_for_timeout(50)
    raise AssertionError(found)


def test_the_panel_stands_beside_the_dashboard(styler):
    panel = styler.locator("#styler").bounding_box()
    assert panel["x"] + panel["width"] == DESKTOP["width"]
    last = styler.locator(".dash-group").last.bounding_box()
    assert last["x"] + last["width"] <= panel["x"]
    styler.keyboard.press("Escape")
    expect(styler.locator("#styler")).to_be_hidden()
    expect(styler.locator("#customize")).to_be_focused()


@pytest.mark.parametrize("surround", ["none", "own height", "equal"])
@pytest.mark.parametrize("items", ["list", "cards", "tiles"])
def test_a_long_heading_pushes_nothing_down(site, items, surround):
    site.write("services", SERVICES.replace("Network", "Servers and virtual machines in the cupboard"))
    style = {"items": items, "groups": surround != "none", "equal": surround == "equal"}
    page = dressed(site, style)
    groups = page.locator(".dash-group")
    tops = [groups.nth(n).locator(".dash-tile").first.bounding_box()["y"] for n in range(3)]
    assert max(tops) - min(tops) < 1
    heads = [groups.nth(n).locator(".dash-name").bounding_box() for n in range(3)]
    assert all(head["y"] + head["height"] <= top for head, top in zip(heads, tops, strict=True))
    assert heads[1]["height"] > heads[0]["height"] + 10
    assert max(head["y"] for head in heads) - min(head["y"] for head in heads) < 1


@pytest.mark.parametrize("items", ["list", "cards", "tiles"])
def test_names_and_descriptions_are_never_cut_short(site, items):
    name, about = "The router in the cupboard under the stairs", "Routing, names and addresses. " * 5
    site.write("services", f"- Network:\n  - {name}: {{description: '{about}', ping: 10.0.0.1}}\n")
    page = dressed(site, {"items": items})
    expect(page.locator(".dash-state").first).to_have_text("3 ms")
    for part in (".dash-label", ".dash-sub"):
        found = page.locator(part).first.evaluate(
            """(el) => {
              const words = document.createRange();
              words.selectNodeContents(el);
              const [text, card] = [words, el.closest(".dash-tile")].map((each) => each.getBoundingClientRect());
              const { webkitLineClamp: clamp, textOverflow: end } = getComputedStyle(el);
              return { lines: words.getClientRects().length, clamp, end,
                inside: text.left >= card.left && text.right <= card.right && text.bottom <= card.bottom };
            }"""
        )
        assert found.pop("lines") > 1
        assert found == {"clamp": "none", "end": "clip", "inside": True}


@pytest.mark.parametrize("items", ["list", "cards", "tiles"])
def test_the_time_is_a_chip_hanging_from_a_card_as_on_homepage(site, items):
    site.write("services", "- Network:\n  - The router in the cupboard under the stairs: {ping: 10.0.0.1}\n")
    page = dressed(site, {"items": items})
    router = page.locator(".dash-tile", has_text="router")
    chip = router.locator(".dash-state")
    expect(chip).to_have_text("3 ms")
    card, tab, name = (
        router.locator(part).bounding_box() for part in ("xpath=.", ".dash-state", ".dash-label")
    )
    assert (tab["y"] == card["y"]) == (items == "cards")
    assert chip.evaluate("(el) => getComputedStyle(el).borderTopLeftRadius") == (
        "0px" if items == "cards" else "4px"
    )
    assert tab["x"] + tab["width"] < card["x"] + card["width"]
    apart = name["x"] + name["width"] <= tab["x"], name["y"] + name["height"] <= tab["y"]
    assert any(apart) or name["y"] >= tab["y"] + tab["height"]
    assert chip.inner_text() == "3 MS"


def test_a_tiles_dot_sits_on_the_corner_of_its_icon(styler):
    pick(styler, "items", "tiles")
    pick(styler, "status", "dot")
    router = styler.locator(".dash-tile", has_text="Router")
    expect(router.locator(".dash-state")).to_have_text("3 ms")
    icon, dot = router.locator(".plate").bounding_box(), router.locator(".dash-state").bounding_box()
    assert abs(dot["x"] - (icon["x"] + icon["width"])) < 8
    assert abs(dot["y"] - icon["y"]) < 8


def test_tiles_cards_and_a_card_around_each_section(styler):
    first, second = styler.locator(".dash-tile").nth(0), styler.locator(".dash-tile").nth(1)
    assert first.bounding_box()["x"] == second.bounding_box()["x"]
    clear = style_of(styler, ".dash-tile", "backgroundColor")
    assert clear == "rgba(0, 0, 0, 0)"
    pick(styler, "items", "tiles")
    assert first.bounding_box()["y"] == second.bounding_box()["y"]
    assert style_of(styler, ".dash-tile", "backgroundColor") != clear
    assert style_of(styler, ".dash-group", "backgroundColor") == clear
    styler.check('[data-style="groups"]')
    assert style_of(styler, ".dash-group", "backgroundColor") != clear
    styler.reload()  # at once: what was chosen gets there all the same
    kept(styler, items="tiles", groups=True)
    styler.reload()
    styler.wait_for_selector(".dash-tile")
    expect(styler.locator("#dashboard")).to_have_attribute("data-items", "tiles")


@pytest.mark.parametrize(("items", "axis"), [("cards", "y"), ("tiles", "x")])
def test_space_between_services(styler, items, axis):
    expect(styler.locator('[data-style="tileGap"]')).to_be_hidden()
    pick(styler, "items", items)
    slide(styler, "tileGap", 20)
    one, two = (styler.locator(".dash-tile").nth(n).bounding_box() for n in (0, 1))
    size = "height" if axis == "y" else "width"
    assert two[axis] - (one[axis] + one[size]) == 20
    expect(styler.locator('label:has([data-style="tileGap"]) output')).to_have_text("20 px")
    kept(styler, tileGap=20)


def test_transparency_shadow_blur_and_corners(styler):
    styler.check('[data-style="groups"]')
    pick(styler, "backdrop", "picture")
    for name, value in {"groupOpacity": 40, "blur": 12, "shadow": 60, "radius": 24}.items():
        slide(styler, name, value)
    assert "/ 0.4)" in style_of(styler, ".dash-group", "backgroundColor")
    assert style_of(styler, ".dash-group", "backdropFilter") == "blur(12px)"
    assert style_of(styler, ".dash-group", "borderRadius") == "24px"
    assert "rgba(0, 0, 0, 0." in style_of(styler, ".dash-group", "boxShadow")
    expect(styler.locator('label:has([data-style="radius"]) output')).to_have_text("24 px")
    kept(styler, groupOpacity=40, blur=12, shadow=60, radius=24)


def test_colors_and_words_stay_readable(styler):
    sidebar = style_of(styler, "#sidebar", "backgroundColor")
    pick(styler, "theme", "dark")
    styler.click('#style-palettes [data-color="teal"]')
    teal = style_of(styler, "#main", "backgroundColor")
    styler.fill('[data-style="page"]', "#fff4cc")
    assert style_of(styler, "#main", "backgroundColor") == "rgb(255, 244, 204)" != teal
    expect(styler.locator("#main")).to_have_attribute("data-tone", "light")
    styler.click('[data-clear="page"]')
    assert style_of(styler, "#main", "backgroundColor") == teal
    assert style_of(styler, "#sidebar", "backgroundColor") == sidebar
    styler.click(".topbar [data-layout=tiles]")
    assert style_of(styler, "#main", "backgroundColor") != teal
    expect(styler.locator("#styler")).to_be_hidden()


def test_a_whole_look_reset_and_undo(styler):
    styler.fill('[data-style="css"]', ".dash-name { color: rgb(1, 2, 3) }")
    styler.click("[data-preset=glass]")
    expect(styler.locator("#dashboard")).to_have_attribute("data-items", "tiles")
    expect(styler.locator("#main")).to_have_attribute("data-backdrop", "glow")
    assert style_of(styler, ".dash-name", "color") == "rgb(1, 2, 3)"
    styler.click("#style-reset")
    expect(styler.locator("#dashboard")).to_have_attribute("data-items", "list")
    expect(styler.locator('[data-style="css"]')).to_have_value("")
    styler.click(".toast button")
    expect(styler.locator("#dashboard")).to_have_attribute("data-items", "tiles")
    expect(styler.locator('[data-style="css"]')).not_to_have_value("")


def test_a_picture_behind_it(styler):
    expect(styler.locator("#style-upload")).to_be_hidden()
    pick(styler, "backdrop", "picture")
    styler.set_input_files("#style-file", {"name": "a.png", "mimeType": "image/png", "buffer": PNG})
    styler.wait_for_function(
        "document.querySelector('[data-style=image]').value.startsWith('/api/dashboard/picture/')"
    )
    slide(styler, "imageBlur", 20)
    assert "/api/dashboard/picture/" in style_of(styler, "#dash-backdrop i", "backgroundImage")
    assert style_of(styler, "#dash-backdrop i", "filter").startswith("blur(20px)")
    box = styler.locator("#dash-backdrop").bounding_box()
    assert box["y"] == 0 and box["height"] == DESKTOP["height"]


def test_the_page_never_gets_longer(styler):
    for name, value in (("status", "dot"), ("backdrop", "glow"), ("head", "boxed"), ("bookmarks", "icons")):
        pick(styler, name, value)
    assert styler.evaluate("[document.documentElement.scrollTop, document.documentElement.scrollHeight]") == [
        0,
        DESKTOP["height"],
    ]
    expect(styler.locator(".dash-tile", has_text="GitHub")).to_have_attribute("title", "GitHub")


def test_homepage_styles_it_too(site):
    site.write(
        "settings", "color: rose\ntheme: dark\nheaderStyle: boxed\nlayout:\n  Network: {icon: mdi-lan}\n"
    )
    (site.config / "custom.css").write_text(".service-name { color: rgb(9, 8, 7) }")
    page = site.open("/?view=dashboard")
    expect(page.locator("#main")).to_have_attribute("data-tone", "dark")
    expect(page.locator("#dashboard")).to_have_attribute("data-head", "boxed")
    expect(page.locator(".dash-name").first).to_contain_text("Network")
    expect(page.locator(".dash-name .plate")).to_have_count(1)
    page.wait_for_function("getComputedStyle(document.querySelector('.dash-label')).color === 'rgb(9, 8, 7)'")
    page.click("#customize")
    page.uncheck('[data-style="homepageCss"]')
    page.wait_for_function("getComputedStyle(document.querySelector('.dash-label')).color !== 'rgb(9, 8, 7)'")
    (site.config / "custom.css").unlink()


def test_from_settings_and_on_a_phone(site):
    page = site.open(viewport=PHONE, has_touch=True, is_mobile=True)
    page.tap("#menu-open")
    page.tap(".sidebar [data-settings]")
    page.tap("#tab-dashboard")
    page.tap("#dash-set-customize")
    expect(page.locator("#styler")).to_be_in_viewport()
    assert page.locator("#styler").bounding_box()["width"] == PHONE["width"]
    page.tap("[data-preset=tiles]")
    page.tap("#styler-close")
    expect(page.locator("#dashboard")).to_have_attribute("data-items", "tiles")
    assert page.evaluate("document.querySelector('#main').scrollWidth") == PHONE["width"]


@pytest.mark.parametrize(
    ("color", "theme", "backed"),
    [("#000", "dark", True), ("#000", "light", False), ("#fff", "light", True), ("#60c", "dark", False)],
)
def test_icons_keep_their_colors_without_a_backing(site, color, theme, backed):
    art = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path fill="{color}" d="M0 0h9v9H0z"/></svg>'
    (site.config.parent / "icons" / "mine.svg").write_text(art)
    site.write("services", "- Media:\n  - Mine: {icon: /icons/mine.svg}\n")
    page = dressed(site, {"items": "cards", "plates": False, "theme": theme})
    icon = page.locator("[data-kind=services] .plate img")
    expect(icon).to_be_visible()
    assert icon.evaluate("(el) => getComputedStyle(el).filter") == "none"
    behind = style_of(page, "[data-kind=services] .plate", "backgroundColor")
    assert (behind != "rgba(0, 0, 0, 0)") == backed
