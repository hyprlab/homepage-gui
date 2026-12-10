"""The interface's icons: one hidden sprite per page, drawn with
{{ icon("close") }} in a template and svg("close") in JavaScript."""

from markupsafe import Markup, escape

PATHS = {
    "back": '<path d="M15 5l-7 7 7 7"/>',
    "backups": '<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v3.5h3.5"/><path d="M12 8v4.3l2.8 1.7"/>',
    "bookmarks": '<path d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-3.5L6 20V5.5a1 1 0 0 1 1-1Z"/>',
    "check": '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    "chevron": '<path d="m9 5 7 7-7 7"/>',
    "close": '<path d="M6 6l12 12M18 6L6 18"/>',
    "code": '<path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5"/>',
    "copy": '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/>'
    '<path d="M5.5 15.5A1.5 1.5 0 0 1 4 14V6a2 2 0 0 1 2-2h8a1.5 1.5 0 0 1 1.5 1.5"/>',
    "delete": '<path d="M5.5 7.5h13M9.5 7V5h5v2M7 7.5l.8 12a1 1 0 0 0 1 .9h6.4a1 1 0 0 0 1-.9l.8-12'
    'M10.2 11v6M13.8 11v6"/>',
    "down": '<path d="M12 5v14M6 13l6 6 6-6"/>',
    "grip": '<circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/>'
    '<circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/>',
    "homepage": '<path d="M4 11 12 4.5 20 11"/><path d="M6 9.8V19h12V9.8M9.5 13h5M9.5 16h5"/>',
    "info": '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.1"/>',
    "keyboard": '<rect x="3" y="6.5" width="18" height="11.5" rx="2"/>'
    '<path d="M7 10.3h.1M10.3 10.3h.1M13.7 10.3h.1M17 10.3h.1M8 14.3h8"/>',
    "list": '<path d="M4 6h16M4 12h16M4 18h16"/>',
    "menu": '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
    "moon": '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>',
    "more": '<path d="M5.5 12h.1M12 12h.1M18.4 12h.1" stroke-width="2.6"/>',
    "open": '<path d="M13.5 5H19v5.5M19 5l-8.5 8.5M10 6H6.5A1.5 1.5 0 0 0 5 7.5v10A1.5 1.5 0 0 0 6.5 19h10'
    'a1.5 1.5 0 0 0 1.5-1.5V14"/>',
    "plus": '<path d="M12 5v14M5 12h14"/>',
    "redo": '<path d="M15 4.5 19.5 9 15 13.5"/><path d="M19 9H9.5a5 5 0 0 0 0 10H13"/>',
    "refresh": '<path d="M20 12a8 8 0 1 1-2.3-5.6M20 3.5V7h-3.5"/>',
    "search": '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    "services": '<rect x="4" y="4.5" width="16" height="6.5" rx="1.6"/>'
    '<rect x="4" y="13" width="16" height="6.5" rx="1.6"/><path d="M7.5 7.8h.1M7.5 16.3h.1"/>',
    "settings": '<circle cx="12" cy="12" r="3"/><path d="'
    "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 "
    "0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 "
    "0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 "
    "0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 "
    "0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 "
    "0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 "
    "2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 "
    "4h-.09a1.65 1.65 0 0 0-1.51 1Z"
    '"/>',
    "sign-out": '<path d="M14 5H7a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h7M17 15.5 20.5 12 17 8.5M20 12H10"/>',
    "sort": '<path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M14 6h7M14 12h5M14 18h3"/>',
    "sun": '<circle cx="12" cy="12" r="4"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M4.9 4.9l1.8 1.8'
    'M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/>',
    "tiles": '<rect x="4" y="4" width="7" height="7" rx="1.4"/><rect x="13" y="4" width="7" height="7" rx="1.4"/>'
    '<rect x="4" y="13" width="7" height="7" rx="1.4"/><rect x="13" y="13" width="7" height="7" rx="1.4"/>',
    "undo": '<path d="M9 4.5 4.5 9 9 13.5"/><path d="M5 9h9.5a5 5 0 0 1 0 10H11"/>',
    "up": '<path d="M12 19V5M6 11l6-6 6 6"/>',
    "upload": '<path d="M12 15.5V4.5M7.5 8.5 12 4l4.5 4.5M4.5 15v3a1.5 1.5 0 0 0 1.5 1.5h12'
    'a1.5 1.5 0 0 0 1.5-1.5v-3"/>',
}


def icon(name: str, cls: str = "") -> Markup:
    if name not in PATHS:
        raise KeyError(name)
    return Markup('<svg class="i %s" aria-hidden="true"><use href="#i-%s"/></svg>') % (escape(cls), name)


def icon_sprite() -> Markup:
    symbols = "".join(
        f'<symbol id="i-{name}" viewBox="0 0 24 24">{paths}</symbol>' for name, paths in PATHS.items()
    )
    return Markup(f'<svg class="sprite" aria-hidden="true">{symbols}</svg>')
