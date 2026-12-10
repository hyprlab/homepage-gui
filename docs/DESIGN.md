# Design

How the interface is put together and the rules it follows. Read it before
adding to the UI, and reuse what is here before making something new.

It is the Hyprlab design system's structure (Inter, true neutral greys, a
sidebar, one settings window) with this app's own two colors.

## Principles

- **The services are the page.** Each section is a column read from the top
  down, with up to four side by side, which is how Homepage sets them out: the
  order here is the order there. No boxes around them. Icons carry the look.
- **Two colors, two meanings.** Both come from the app's mark. Blue is what is
  selected, and the one main action. Yellow is what couldn't be saved,
  shown on the very tile, section and file it belongs to. Nothing else is
  colored, except red for what destroys and what is down.
- **An edit is an edit.** Every keystroke in the panel is already the change,
  shown on the page at once, and the panel's Save writes it (`drafts.js`).
  Arranging, deleting and undoing need no Save: `save.js` writes them a moment
  later, and the bar says "Saved".
- **Undo instead of "Are you sure?"** A question is kept for what can't be taken
  back: replacing a file on disk, deleting an upload.
- **The panel stands beside the board, never over it.** What is being edited
  stays in view and Undo stays in reach at every width but a phone's. It slides
  in and out, and the tile that was clicked doesn't move while it does.
- **Motion never waits for layout.** `glide.js` lays the new arrangement out once
  and animates only `transform` and `opacity` from the old one. Never animate a
  width or a margin beside the board.
- **Nothing written is the last word.** The file as it was before a round of
  changes is in Backups. What another program wrote is never replaced without
  asking, and a dropped comment is said.
- **The dashboard is for looking.** No menus, no dragging. A pencil shows on
  what is pointed at, and opens the same panel beside it; Undo is there only
  while something is being changed. What is fine stays quiet, so what is down is
  the only thing that stands out. Names and descriptions wrap and are never cut
  short, and a heading that wraps leaves the columns level (`level.js`). How it
  looks is its owner's business: these rules are for how it starts out, and for
  everything around it.
- **Errors say what happened and what to do.** Success is mostly silent: the
  result is on the screen.
- **Plain words.** Sentence case, no all-capitals labels, no jargon the
  dashboard's owner doesn't already use.

## Tokens

In `static/css/tokens.css`, per theme on `html[data-theme]`.

| Token | Use |
| --- | --- |
| `--accent`, `--accent-ink`, `--accent-wash` | Blue, text on it, and the ring around a focused field |
| `--fresh`, `--fresh-ink` | Yellow: changed, and couldn't be saved |
| `--bg`, `--panel`, `--surface`, `--field` | The page, the sidebar and rails, windows and the panel, inputs |
| `--ink`, `--muted`, `--faint` | Text, in three strengths, each readable on every surface |
| `--line`, `--line-strong` | Rules, and the borders of controls |
| `--hover`, `--pressed`, `--raised` | A row under the pointer, the chosen row, the chosen side of a switch |
| `--plate`, `--plate-pale`, `--plate-dark` | Behind an icon, and behind a logo that would vanish on the usual plate |
| `--gutter` | From a rail's edge to its rows; the blue bar of the chosen one sits halfway |
| `--r-lg`, `--r-md`, `--r-sm` | Corners: windows, tiles and menus, controls |

## Stylesheets

Linked by `templates/base.html` in this order; each may override the ones
before it.

| File | What is in it |
| --- | --- |
| `tokens` | The font and every token |
| `base` | The reset, icons, buttons, fields, switches, the yellow square |
| `layout` | The shell, the sidebar, the bar, and how they fold up |
| `board` | Sections, tiles, the list layout, plates, dragging, empty states |
| `dashboard` | The dashboard: its top, its links, every look it can have, and the bar over it |
| `inspector`, `styler` | The panels: a service's, and Customize |
| `overlays` | Windows, the review, menus, messages |
| `chooser`, `settings`, `pages` | The icon chooser; settings and the file finder; sign-in and setup |

## JavaScript

Native modules in `static/js/`, no build step. `store.js` holds what the page is
showing; a module changes it there and redraws when `onChange` tells it to.

| Module | Its job |
| --- | --- |
| `kinds` | What differs between services and bookmarks |
| `doc`, `compare` | One file being edited: its history, and what has changed |
| `store`, `actions` | The page's state, and everything that can be done to it |
| `board`, `drag`, `glide`, `sidebar`, `group-menu` | The arrangement, and moving between two of them |
| `views` | The dashboard or the editor, the sidebar as a drawer, full screen |
| `dashboard-config`, `dashboard`, `dash-tile`, `live`, `dashboard-settings` | What the server says of the dashboard, drawing it and each link on it, what moves on it by itself, and what is on it |
| `styler`, `dashboard-style`, `palettes`, `presets` | Customize, and dressing the dashboard in what was chosen |
| `panel` | Sliding either panel in and out |
| `inspector`, `icon-field` | The panel |
| `chooser`, `icon-sources`, `uploads`, `icon-model`, `icon-render` | Icons |
| `topbar`, `save`, `review`, `diff` | Finding, saving, seeing the file and comparing versions of it |
| `restart` | Restarting Homepage, and the tile that says when to |
| `settings`, `homepage`, `backups`, `updates`, `finder` | The settings window |
| `api`, `dom`, `toast`, `menu`, `windows`, `keyboard`, `preferences` | Shared parts |

Elements are made with `h()` from `dom.js`, never from strings, so what a person
typed is always text. Every call to the server goes through `api()`.

## The dashboard's looks

`dashboard_style.py` lists every option, what it may be and what Homepage calls it.
`dashboard-style.js` turns the chosen ones into custom properties, `data-` attributes
and `has-` classes on `#main` and `#dashboard`, and `dashboard.css` uses them. A new
option needs a line in the first, a control in `templates/partials/styler.html` (a
test checks that each has one), and its effect in one of the other two.

Colors go through the tokens above, set again on `#main`, so nothing outside it
changes. `data-tone` gives a part of the page the other theme.

## Keyboard and phones

Every action has a key, listed in Settings > Shortcuts; add a new one there too.
Focus is always visible. Under 1000px the sidebar folds into a drawer, as it does beside the
dashboard at any width unless it is asked to stay (`has-drawer`, `views.js`). Under
760px the panel takes the whole screen. The bar drops controls by the room it
has, not by the window's width, since the panel may be open beside it.
