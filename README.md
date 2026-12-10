# Tiles

A self-hosted dashboard for your services and bookmarks, and a drag-and-drop
editor for them. It works on the same files as
[Homepage](https://gethomepage.dev), so use it to edit the Homepage you have, or
on its own in Homepage's place. It runs in one container, behind a sign-in you
set up on first start.

Tiles was called Homepage GUI until version 2. If you have that, see
[Coming from Homepage GUI](docs/DOCUMENTATION.md#coming-from-homepage-gui).

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue.svg)](LICENSE)
[![Docker Image](https://img.shields.io/docker/v/hyprlab/tiles?label=docker%20hub&sort=semver)](https://hub.docker.com/r/hyprlab/tiles)
[![Docker Pulls](https://img.shields.io/docker/pulls/hyprlab/tiles)](https://hub.docker.com/r/hyprlab/tiles)

![The dashboard, with services as cards](https://raw.githubusercontent.com/hyprlab/tiles/main/assets/dashboard.png)

![Customizing the dashboard, with the Glass look](https://raw.githubusercontent.com/hyprlab/tiles/main/assets/dashboard-glass.jpg)

![Editing a service](https://raw.githubusercontent.com/hyprlab/tiles/main/assets/screenshot.png)

## What it does

Homepage's `services.yaml` and `bookmarks.yaml` are hand-edited YAML: lists of
sections or categories, each with entries that carry fields like `icon`,
`href`, `description` and, for services, `ping` and widgets. Tiles edits both
files in the browser, on any device on your LAN, and writes back to the same
files Homepage reads, with a backup before every save. Homepage reloads them by
itself, so changes appear at once.

Tiles also shows those files as a dashboard of its own. It doesn't have everything
Homepage has: live widgets on a single service, such as Plex's streams, are the
main thing missing ([what is and isn't shown](docs/DOCUMENTATION.md#homepages-files)).

## The dashboard

- **Up or down at a glance:** services are checked by `ping`, `siteMonitor` or
  `container`. The count of what is down is at the top; press it to see only those.
- **The server and the day:** CPU, memory, disk, the time and the weather, each of
  which can be turned off.
- **Customize it while you look at it:** a list, cards or tiles, a card around each
  section, 22 colors or your own, transparency, blur, shadows, a picture behind it,
  fonts and your own CSS. Start from one of six looks.
- **Brings Homepage's looks along:** the theme, color, background, layout and more
  from `settings.yaml`, and your `custom.css`.
- **Full screen,** with the sidebar out of the way. Nothing can be changed by
  accident: editing is done in the editor.

## The editor

- **Laid out like your dashboard:** each section a column, in the order Homepage
  shows it. Or as a list, in light or dark, on a computer or a phone.
- **Edit in place:** click a service and change it in a panel beside the list.
  Widgets, `server`, `container` and any other keys are kept, and edited as YAML.
- **Drag and drop** services within a section, between sections, or onto a section
  in the sidebar. Drag whole sections by their headings.
- **Undo everything,** and see exactly which lines of the file will change before
  you save.
- **Bookmarks too,** with the same tools.
- **Icons:** search Dashboard Icons, Material Design Icons, Font Awesome and
  200,000 more at once, color the ones Homepage can recolor, or upload your own.
  Logos that match a service's name are offered as you type it, and a reminder
  restarts Homepage when it has to pick up an upload.
- **Safe saves:** validated, atomic, and backed up first. Compare or restore any
  backup from the app. A change made to the file elsewhere is never overwritten
  without asking.
- **Finds your config by itself:** setup scans every mounted folder for
  `services.yaml` and asks Docker where Homepage keeps its config.
- **Sign-in** with one admin account and optional Cloudflare Turnstile.

## Requirements

- Docker with Docker Compose v2.
- To edit an existing Homepage, one on the same host. You don't need to know where
  its config directory is; the setup wizard works that out. Without Homepage, the
  wizard starts a new `services.yaml` for you.
- Internet access in the browser for icon search and previews. Editing and
  saving work offline.

## Install with Docker Compose

```bash
git clone https://github.com/hyprlab/tiles.git
cd tiles
cp .env.example .env
```

The repository's `compose.yaml` pulls `hyprlab/tiles:latest`. Point
`.env` at your host paths:

```ini
HOST_CONFIG_DIR=/path/to/homepage/config   # folder containing services.yaml
HOST_ICONS_DIR=/path/to/homepage/icons     # shared custom-icons folder
HOST_PORT=5005                             # browse to http://<host>:5005
```

Only `HOST_CONFIG_DIR` has to be right, and a parent of your config directory
works as well as the directory itself. If you don't know the path, start it
anyway: the wizard asks Docker and prints the exact path and compose line to
add. `HOMEPAGE_CONTAINER` is detected during setup.

To use custom icon uploads, mount the same icons folder into Homepage too
([Custom icon uploads](docs/DOCUMENTATION.md#custom-icon-uploads)).

```bash
docker compose up -d
```

Open `http://<host>:5005`. The first visit runs a setup wizard:

1. **Create your account:** username and password (8 characters or more). This
   is the only account.
2. **Find your dashboard:** the files it found, each with why it turned up, its
   path on the host, and whether it's writable. The likeliest one is selected.
3. **Ready:** confirms the files it will write to, so a bad mount shows up here
   rather than on your first save.

## Updating

```bash
docker compose pull && docker compose up -d
```

To pin a version, set `IMAGE=hyprlab/tiles:2.0.0` in `.env`. Existing
installs keep their settings; the wizard only runs when there's no account yet.

## Documentation

- [Documentation](docs/DOCUMENTATION.md): finding `services.yaml`,
  configuration, the sign-in, the dashboard, backups, icons, and running from
  source.
- [Changelog](CHANGELOG.md), and the releases, linked in Settings > About.
- [Contributing](docs/CONTRIBUTING.md) and [releasing](docs/RELEASING.md).

## AI notice

Tiles is built by a human maintainer working with generative AI as a
development tool:

- **Code:** the large majority of the Python and JavaScript in this repository
  was written with Anthropic's Claude (via Claude Code), working from the
  maintainer's direction. The maintainer decides what gets built, reviews the
  results, tests every release, and signs off on everything that ships.
- **Text:** documentation, release notes, and in-app copy are largely
  AI-drafted and human-edited.
- **The app itself contains no AI.** Tiles has no AI features and makes no
  requests to AI services. AI was used to build the app, not to run it.

Bug reports and pull requests are welcome from humans and their AI tools
alike; everything merged gets the same human review.

## License

Licensed under the **GNU Affero General Public License v3.0**; see
[LICENSE](LICENSE). Because Tiles is network-served software, AGPL §13
requires that people who use a modified version over a network can get its
source. The app's links to its source and `SOURCE_URL` exist for this: point them
at your fork if you modify it.
