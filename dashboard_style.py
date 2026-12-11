"""How the dashboard looks: every option there is, what each may be, and what
Homepage's settings.yaml says about the same things.

An option is added here, in templates/partials/styler.html, and where it takes
effect: static/js/dashboard-style.js or static/css/dashboard.css.
"""

import os
import re
import secrets

from flask import Blueprint, jsonify, request, send_from_directory

# The names Homepage has for its colors. What they are is static/js/palettes.js.
PALETTES = (
    *("slate", "gray", "zinc", "neutral", "stone", "red", "amber", "yellow", "lime", "green", "emerald"),
    *("teal", "cyan", "sky", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose", "white"),
)

# Option: what it may be, the first being what it is until someone says.
CHOICES = {
    "items": ("list", "cards", "tiles"),
    "bookmarks": ("same", "icons"),
    "status": ("time", "words", "dot", "off"),
    "head": ("clean", "underlined", "boxed", "boxedWidgets"),
    "headings": ("left", "center", "off"),
    "font": ("inter", "system", "rounded", "serif", "mono", "data"),
    "theme": ("auto", "light", "dark"),
    "color": ("", *PALETTES),
    "backdrop": ("plain", "glow", "picture"),
}
SWITCHES = {
    "groups": False,
    "outline": False,
    "descriptions": True,
    "plates": True,
    "wide": False,
    "equal": False,
    "homepageCss": True,
}
# Option: from, to, and what it is until someone says.
NUMBERS = {
    "across": (1, 8, 4),
    "gap": (0, 48, 18),
    "tileGap": (0, 32, 8),
    "tileWidth": (72, 220, 104),
    "iconSize": (20, 72, 38),
    "textSize": (80, 140, 100),
    "radius": (0, 32, 11),
    "shadow": (0, 100, 0),
    "cardOpacity": (0, 100, 100),
    "groupOpacity": (0, 100, 100),
    "blur": (0, 40, 0),
    "imageOpacity": (0, 100, 100),
    "imageBlur": (0, 64, 0),
    "imageBrightness": (0, 200, 100),
    "imageSaturate": (0, 200, 100),
}
COLORS = ("page", "text", "accent", "card", "group")
TEXTS = {"image": 2000, "css": 50000}

DEFAULTS = {
    **{key: allowed[0] for key, allowed in CHOICES.items()},
    **SWITCHES,
    **{key: initial for key, (_, _, initial) in NUMBERS.items()},
    **dict.fromkeys(COLORS, ""),
    **dict.fromkeys(TEXTS, ""),
}

_HEX = re.compile(r"#[0-9a-fA-F]{6}")
# Tailwind's names for how much to blur, in pixels.
BLURS = {"none": 0, "xs": 4, "sm": 4, "": 8, "md": 12, "lg": 16, "xl": 24, "2xl": 40, "3xl": 64}


def _clamp(value, low, high) -> int:
    return min(max(round(float(value)), low), high)


def _one(key: str, value):
    """The option as it will be kept. Raises ValueError if it can't be."""
    if key in SWITCHES:
        return bool(value)
    if key in NUMBERS:
        return _clamp(value, *NUMBERS[key][:2])
    if key in CHOICES and value in CHOICES[key]:
        return value
    if key in COLORS and (value == "" or _HEX.fullmatch(str(value))):
        return str(value).lower()
    if key in TEXTS and isinstance(value, str) and len(value) <= TEXTS[key]:
        return value if key == "css" else _picture(value.strip())
    raise ValueError(f"The dashboard can't have {str(value)[:40]!r} as its {key}.")


def _picture(address: str) -> str:
    if address and not re.match(r"https?://|/(?!/)", address):
        raise ValueError("Use the picture's whole address, starting with http:// or https://.")
    return address


def cleaned(choice) -> dict:
    """What the Customize panel may change, checked. Raises ValueError."""
    if not isinstance(choice, dict):
        raise ValueError("The dashboard's looks have to be named one by one.")
    try:
        return {key: _one(key, value) for key, value in choice.items()}
    except TypeError as err:
        raise ValueError("One of those can't be read.") from err


def _background(found) -> dict:
    """settings.yaml's background: an address, or one with filters."""
    options = found if isinstance(found, dict) else {"image": found}
    if not options.get("image"):
        return {}
    blur = options.get("blur")
    return {
        "backdrop": "picture",
        "image": str(options["image"]),
        "imageOpacity": options.get("opacity"),
        "imageBlur": None if blur is None else BLURS.get(str(blur)),
        "imageBrightness": options.get("brightness"),
        "imageSaturate": options.get("saturate"),
    }


def from_homepage(settings: dict) -> dict:
    """What settings.yaml says, for everything that has its like here. What
    makes no sense is left out: that is Homepage's to complain about."""
    blur = settings.get("cardBlur")
    said = {
        "theme": settings.get("theme"),
        "color": settings.get("color"),
        "head": settings.get("headerStyle"),
        "status": {"dot": "dot", "basic": "words"}.get(str(settings.get("statusStyle"))),
        "bookmarks": "icons" if settings.get("bookmarksStyle") == "icons" else None,
        "font": {"plex": "mono", "plexData": "data"}.get(str(settings.get("font"))),
        "outline": True if settings.get("cardStyle") == "hairline" else None,
        "blur": None if blur is None else BLURS.get(str(blur)),
        "wide": settings.get("fullWidth"),
        "equal": settings.get("useEqualHeights"),
        "across": 5 if settings.get("fiveColumns") else settings.get("maxGroupColumns"),
        **_background(settings.get("background")),
    }
    result = {}
    for key, value in said.items():
        try:
            if value is not None:
                result[key] = _one(key, value)
        except (TypeError, ValueError):
            continue
    return result


# ---------------------------------------------------------------------------
# A picture of one's own
# ---------------------------------------------------------------------------
# By how the file begins, whatever it is called. No SVG: it can carry scripts.
KINDS = {
    "jpg": lambda head: head.startswith(b"\xff\xd8\xff"),
    "png": lambda head: head.startswith(b"\x89PNG\r\n\x1a\n"),
    "gif": lambda head: head.startswith((b"GIF87a", b"GIF89a")),
    "webp": lambda head: head[:4] == b"RIFF" and head[8:12] == b"WEBP",
    "avif": lambda head: head[4:12] in (b"ftypavif", b"ftypavis"),
}


class Pictures:
    """The one picture behind the dashboard, kept in DATA_DIR."""

    def __init__(self, data_dir: str):
        self.folder = os.path.join(data_dir, "dashboard")

    def keep(self, data: bytes) -> str:
        """Returns the name it has here. Raises ValueError if it's no picture."""
        kind = next((kind for kind, fits in KINDS.items() if fits(data[:16])), None)
        if not kind:
            raise ValueError("That isn't a picture this can show. Use a JPEG, PNG, WebP, AVIF or GIF.")
        os.makedirs(self.folder, exist_ok=True)
        before = os.listdir(self.folder)
        name = f"{secrets.token_hex(8)}.{kind}"
        with open(os.path.join(self.folder, name), "wb") as fh:
            fh.write(data)
        for old in before:
            os.remove(os.path.join(self.folder, old))
        return name


def blueprint(folder, data_dir: str) -> Blueprint:
    """The files a look is made of. folder() is where Homepage's custom.css is."""
    bp = Blueprint("dashboard_style", __name__)
    pictures = Pictures(data_dir)

    @bp.get("/api/dashboard/custom.css")
    def stylesheet():
        return send_from_directory(folder(), "custom.css", mimetype="text/css")

    @bp.post("/api/dashboard/picture")
    def keep():
        sent = request.files.get("file")
        try:
            name = pictures.keep(sent.read() if sent else b"")
        except ValueError as err:
            return jsonify(error=str(err)), 400
        except OSError as err:
            return jsonify(error=f"Couldn't keep the picture: {err}"), 500
        return jsonify(image=f"/api/dashboard/picture/{name}")

    @bp.get("/api/dashboard/picture/<name>")
    def picture(name):
        return send_from_directory(pictures.folder, name, max_age=31536000)

    return bp
