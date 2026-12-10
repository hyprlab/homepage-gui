"""What is written by hand survives a trip through the editor."""

import json

import pytest
import yaml

import yaml_model

SERVICES = {
    "widgets and unknown keys": "- Media:\n  - Plex: {href: a, widget: {type: plex}, made-up: [1, 2]}\n",
    "two services under one dash": "- Media:\n  - Plex: {href: a}\n    Jellyfin: {href: b}\n",
    "settings indented too little": "- Media:\n  - Plex: {}\n    href: a\n    widget: {type: plex}\n",
    "two groups under one dash": "- Media:\n  - Plex: {href: a}\n  Tools:\n  - Git: {href: b}\n",
    "an entry that is only text": "- Media:\n  - Plex: {href: a}\n  - a note\n",
    "a nested group": "- Media:\n  - Video:\n    - Plex: {href: a}\n",
    "group-level settings": "- Media: {style: row}\n",
}
BOOKMARKS = {
    "the usual shape": "- Dev:\n  - GitHub:\n    - {abbr: GH, href: a, made-up: {b: 1}}\n",
    "a second list item": "- Dev:\n  - GitHub:\n    - {href: a}\n    - {href: b}\n",
    "a mapping without its list": "- Dev:\n  - GitHub: {href: a}\n",
    "text for a value": "- Dev:\n  - GitHub: https://github.com\n",
    "no value": "- Dev:\n  - GitHub:\n",
    "two bookmarks under one dash": "- Dev:\n  - A: [{href: a}]\n    B: [{href: b}]\n",
    "an entry that is only text": "- Dev:\n  - A: [{href: a}]\n  - a note\n",
}


def through_the_browser(model):
    return json.loads(json.dumps(model))


@pytest.mark.parametrize("text", SERVICES.values(), ids=SERVICES)
def test_services_round_trip(text):
    model = through_the_browser(yaml_model.parse(text))
    assert yaml.safe_load(yaml_model.serialize(model)) == yaml.safe_load(text)


@pytest.mark.parametrize("text", BOOKMARKS.values(), ids=BOOKMARKS)
def test_bookmarks_round_trip(text):
    model = through_the_browser(yaml_model.parse_bookmarks(text))
    assert yaml.safe_load(yaml_model.serialize_bookmarks(model)) == yaml.safe_load(text)


def test_the_editor_shows_what_homepage_reads():
    model = yaml_model.parse(SERVICES["two services under one dash"])
    assert [s["name"] for s in model["groups"][0]["services"]] == ["Plex"]


def test_editing_a_bookmark_keeps_its_other_list_items():
    model = yaml_model.parse_bookmarks(BOOKMARKS["a second list item"])
    model["groups"][0]["bookmarks"][0]["config"] = {"href": "new"}
    written = yaml.safe_load(yaml_model.serialize_bookmarks(model))
    assert written == [{"Dev": [{"GitHub": [{"href": "new"}, {"href": "b"}]}]}]


def test_renaming_to_a_key_already_under_the_dash_keeps_the_edited_one():
    model = yaml_model.parse(SERVICES["two services under one dash"])
    model["groups"][0]["services"][0]["name"] = "Jellyfin"
    assert yaml.safe_load(yaml_model.serialize(model)) == [{"Media": [{"Jellyfin": {"href": "a"}}]}]


def test_no_bookmarks_is_an_empty_document():
    assert yaml.safe_load(yaml_model.serialize_bookmarks({"groups": []})) is None
