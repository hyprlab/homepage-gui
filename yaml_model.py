"""Read/write Homepage's services.yaml and bookmarks.yaml while preserving
their structure.

Homepage's services.yaml is a list of single-key groups, each mapping to a
list of single-key services, each mapping to an arbitrary config dict:

    - Group Name:
        - Service Name:
            icon: ...
            href: ...
            description: ...
            ping: ...
            widget: { ... }   # arbitrary extra keys are preserved

bookmarks.yaml has the same group shape, but each entry carries one more
level of nesting: the single-key mapping's value is a list holding exactly
one config mapping, rather than the config mapping itself:

    - Group Name:
        - Bookmark Name:
            - abbr: ...
              href: ...
              icon: ...
              description: ...

We parse either into the same flat editable model — {"groups": [...]} — and
serialize it back, keeping any fields we don't have dedicated UI for.
"""

import yaml

# Common fields we surface as first-class inputs, in Homepage's conventional
# output order. Everything else round-trips through the "advanced" editor.
COMMON_FIELDS = ["icon", "href", "description", "ping"]
BOOKMARKS_COMMON_FIELDS = ["abbr", "icon", "href", "description"]

HEADER = (
    "---\n"
    "# For configuration options and examples, please see:\n"
    "# https://gethomepage.dev/latest/configs/services\n"
)
BOOKMARKS_HEADER = (
    "---\n"
    "# For configuration options and examples, please see:\n"
    "# https://gethomepage.dev/latest/configs/bookmarks\n"
)


class _OrderedDumper(yaml.SafeDumper):
    pass


def _represent_dict(dumper, data):
    # Preserve insertion order instead of sorting keys.
    return dumper.represent_mapping("tag:yaml.org,2002:map", data.items())


def _represent_none(dumper, _data):
    # Render None as an empty value (`href:`) rather than `href: null`,
    # matching how Homepage configs are usually hand-written.
    return dumper.represent_scalar("tag:yaml.org,2002:null", "")


def _represent_str(dumper, data):
    # Use block scalars for multi-line strings so they stay readable.
    if "\n" in data:
        return dumper.represent_scalar("tag:yaml.org,2002:str", data, style="|")
    return dumper.represent_scalar("tag:yaml.org,2002:str", data)


_OrderedDumper.add_representer(dict, _represent_dict)
_OrderedDumper.add_representer(type(None), _represent_none)
_OrderedDumper.add_representer(str, _represent_str)


def _split(entry):
    """A single-key mapping -> (name, value, extra).

    More keys than one means a dash is missing or the indentation is off.
    Homepage reads the first key and ignores the rest, and so does the editor,
    but the rest travels along as `extra` so that saving keeps it.
    """
    (name, value), *rest = entry.items()
    return str(name), value, dict(rest)


def _join(name, value, extra):
    """The reverse of _split()."""
    return {name: value, **{k: v for k, v in (extra or {}).items() if k != name}}


def _parse_groups(text, kind, read_item):
    """YAML text -> {"groups": [...]}, with each group's items under `kind`."""
    data = yaml.safe_load(text)
    groups = []
    for entry in data if isinstance(data, list) else []:
        if not isinstance(entry, dict) or not entry:
            continue
        name, value, extra = _split(entry)
        items = [item for item in value if item] if isinstance(value, list) else None
        if items is not None and all(isinstance(item, dict) for item in items):
            group = {"name": name, "type": kind, kind: [_read(item, read_item) for item in items]}
        else:
            # Group-level settings or unexpected shape: preserve verbatim.
            group = {"name": name, "type": "raw", "raw": value}
        if extra:
            group["extra"] = extra
        groups.append(group)
    return {"groups": groups}


def _read(entry, read_item):
    name, value, extra = _split(entry)
    item = {"name": name, **read_item(value)}
    if extra:
        item["extra"] = extra
    return item


def parse(text):
    """services.yaml text -> editable model: {"groups": [...]}."""
    return _parse_groups(text, "services", lambda value: {"config": {} if value is None else value})


def parse_bookmarks(text):
    """bookmarks.yaml text -> editable model: {"groups": [...]}.

    Each bookmark's value is a list holding exactly one config mapping
    (Homepage's format); we unwrap that on the way in and re-wrap it on the
    way out, so the rest of the model — and the UI — looks just like a
    services group. A value of any other shape also travels as "raw", so
    _bookmark_value() can put back what was written by hand.
    """
    return _parse_groups(text, "bookmarks", _read_bookmark)


def _read_bookmark(value):
    config = _bookmark_config(value)
    return {"config": config} if value == [config] else {"config": config, "raw": value}


def _bookmark_config(val):
    """The editable mapping inside a bookmark's value, or {} if it has none."""
    if isinstance(val, list) and val:
        val = val[0]
    return val if isinstance(val, dict) else {}


def _bookmark_value(bookmark):
    """What to write under a bookmark's name: normally a list of one mapping.

    A value that arrived in another shape is written back untouched until the
    bookmark is edited, and extra list items are kept even then.
    """
    original = bookmark.get("config") or {}
    cfg = _order_config(original, BOOKMARKS_COMMON_FIELDS)
    if "raw" not in bookmark:
        return [cfg]
    raw = bookmark["raw"]
    if original == _bookmark_config(raw):
        return raw
    if isinstance(raw, list):
        return [cfg] + (raw[1:] if raw and isinstance(raw[0], dict) else raw)
    return [cfg]


def _order_config(cfg, fields=COMMON_FIELDS):
    """Emit common fields first in Homepage's conventional order, then the rest."""
    if not isinstance(cfg, dict):
        return cfg
    ordered = {}
    for key in fields:
        if key in cfg:
            ordered[key] = cfg[key]
    for key, val in cfg.items():
        if key not in ordered:
            ordered[key] = val
    return ordered


def _dump(out):
    return yaml.dump(
        out,
        Dumper=_OrderedDumper,
        default_flow_style=False,
        allow_unicode=True,
        sort_keys=False,
        width=4096,
    )


def _build_groups(model, kind, item_value):
    """The reverse of _parse_groups(): editable model -> plain YAML data."""
    out = []
    for g in model.get("groups", []):
        if g.get("type") == "raw":
            value = g.get("raw")
        else:
            value = [
                _join(item.get("name", ""), item_value(item), item.get("extra")) for item in g.get(kind, [])
            ]
        out.append(_join(g.get("name", ""), value, g.get("extra")))
    return out


def serialize(model):
    """Editable model -> services.yaml text (with Homepage header comment)."""
    return HEADER + _dump(_build_groups(model, "services", lambda s: _order_config(s.get("config") or {})))


def serialize_bookmarks(model):
    """Editable model -> bookmarks.yaml text (with Homepage header comment)."""
    out = _build_groups(model, "bookmarks", _bookmark_value)
    # No groups at all -> the bare "---" Homepage itself writes for an empty
    # bookmarks.yaml, rather than a literal "[]".
    return BOOKMARKS_HEADER + (_dump(out) if out else "")


def validate(text):
    """Ensure generated text re-parses. Returns (ok, error)."""
    try:
        yaml.safe_load(text)
        return True, None
    except yaml.YAMLError as exc:
        return False, str(exc)
