# Documentation

Configuring and running Tiles. Installing is in the
[README](../README.md#install-with-docker-compose).

## Finding your `services.yaml`

The wizard's **Connect to Homepage** step answers "which file am I editing?"
for you, so a new install doesn't hinge on getting a path right in `.env`
first. It looks in two places:

1. **Every folder mounted into the container.** Each one is walked for a
   `services.yaml`, and a match is ranked higher when Homepage's other config
   files (`settings.yaml`, `widgets.yaml`, `bookmarks.yaml`, ...) sit beside
   it. Mount your config directory anywhere you like; the scan finds it.
2. **Docker, if its socket is mounted.** The Engine API says which container
   is Homepage and which *host* directory it has bound to `/app/config`.
   Cross-referenced with the host directories bound into this container, that
   pins down the file exactly, and names your Homepage container for the
   **Restart Homepage** button at the same time.

Each candidate is listed with why it turned up, its path on the host, and
whether this container can write to it. Pick one, or type a path yourself. If
Homepage's config directory isn't shared with this container yet, the wizard
says so and prints the compose line to add:

```
Homepage's config lives at /srv/homepage/config on the host, but that folder
isn't mounted into this container yet.

  volumes:
    - /srv/homepage/config:/config
```

Put that path in `HOST_CONFIG_DIR`, run `docker compose up -d` again, and
press **Look again** in the wizard.

Your choice is saved in `DATA_DIR/settings.json` and takes precedence over
`SERVICES_PATH` and `HOMEPAGE_CONFIG_DIR`, so it survives container recreates
without an `.env` edit. To change it later, or if the file moves, use Settings >
Homepage > **Use a different file**, which reopens the same picker.

The scan only sees what's mounted into the container; it can't read the rest
of your host. That's the point of the Docker lookup: it can name a path the
container can't open, so you know what to mount.

## Configuration

These are set in `compose.yaml`'s `environment:` (container side) and `.env`
(host side). Verify the resolved config with `docker compose config`.

**Container environment variables**

| Variable | Default | What it does |
| --- | --- | --- |
| `HOMEPAGE_CONFIG_DIR` | `/config` | Directory (inside the container) holding `services.yaml` |
| `SERVICES_PATH` | `$HOMEPAGE_CONFIG_DIR/services.yaml` | Starting point for the file path; a file chosen in the app wins over it |
| `BOOKMARKS_PATH` | beside `services.yaml` | Where `bookmarks.yaml` is read and written; it follows the `services.yaml` chosen in the app unless this is set |
| `BACKUP_DIR` | beside `services.yaml` | Where backups are written; set it to pin them to one folder |
| `KEEP_BACKUPS` | `0` | The most backups to keep of each file (`0` is no limit) |
| `KEEP_BACKUP_DAYS` | `14` | Purge backups older than this many days (`0` keeps them forever) |
| `ICONS_DIR` | `/icons` | Where uploaded icons are stored (shared with Homepage) |
| `HOMEPAGE_CONTAINER` | `homepage` | Container restarted to load new icons (detected during setup) |
| `DOCKER_SOCK` | `/var/run/docker.sock` | Docker socket used for detection and the restart |
| `SOURCE_URL` | this repository | Source link shown in the app, and where it looks for releases if it's on GitHub; set it to your fork if you modify it |
| `PORT` | `5000` | Port inside the container (the host port is mapped in compose) |
| `DATA_DIR` | `$HOMEPAGE_CONFIG_DIR/.tiles` | Holds the account database, session key and `settings.json` |
| `SECRET_KEY` | generated in `DATA_DIR` | Session signing key |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | empty (off) | Cloudflare Turnstile on the sign-in; see [Turnstile](#cloudflare-turnstile) |
| `DATABASE_URL` | `sqlite:///$DATA_DIR/tiles.db` | Account database location |
| `ICON_CACHE_DIR` | `$DATA_DIR/icon-cache` | Disk cache for Iconify icons, search results and the dashboard-icons index |
| `ICON_CACHE_MAX` | `20000` | Cached icon bodies kept before the oldest are pruned (about 400 bytes each) |

**`.env` (host side, used by compose)**

| Variable | Example | What it does |
| --- | --- | --- |
| `HOST_CONFIG_DIR` | `/srv/homepage/config` | Host path mounted to `/config`; the wizard can tell you this one |
| `HOST_ICONS_DIR` | `/srv/homepage/icons` | Host path mounted to `/icons` |
| `HOST_PORT` | `5005` | Host port mapped to the container's `5000` |
| `HOMEPAGE_CONTAINER` | `homepage` | Passed through for the restart |
| `IMAGE` | `hyprlab/tiles:2.0.0` | Pin an image tag |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | `0x4AAA...` | Cloudflare Turnstile on the sign-in |
| `SECRET_KEY` | `a1b2c3...` | Pin the session signing key |

The container runs as `root` (`user: "0:0"`) so it can write a typically
root-owned `services.yaml`. Change `user:` if your config files are owned by a
different UID and GID.

## The sign-in

Tiles edits the file your dashboard runs on, so it has a sign-in. There
is one account, created by the setup wizard, and no registration page. Every
page and every `/api/*` route needs a session. Sign out from the button at
the foot of the sidebar.

The account database and the session signing key sit in `DATA_DIR`, which
defaults to `.tiles/` inside the config directory you already mount, so
they survive container recreates with no extra volume. To keep them out of
your Homepage config, point `DATA_DIR` at a named volume:

```yaml
    environment:
      - DATA_DIR=/data
    volumes:
      - tiles-data:/data
```

### Cloudflare Turnstile

If Tiles is reachable from the internet, you can put a Turnstile challenge on
the sign-in. Create a widget under Cloudflare dashboard > Turnstile, then put
the pair in `.env`:

```env
TURNSTILE_SITE_KEY=0x4AAAAAAA...
TURNSTILE_SECRET_KEY=0x4AAAAAAA...
```

The challenge is verified against Cloudflare before the password is checked.
Leave either value empty and the challenge is skipped. If Cloudflare can't be
reached, the sign-in fails rather than letting people through.

### Forgot the password

There's no reset link. Delete the account database and the next start runs the
setup wizard again:

```bash
docker compose down
sudo rm /path/to/homepage/config/.tiles/tiles.db
docker compose up -d
```

Your `services.yaml`, backups and uploaded icons are untouched.

### The session

- The session cookie is `HttpOnly` and `SameSite=Lax`, signed with
  `SECRET_KEY`, so sign-ins survive restarts.
- **Keep me signed in** issues a long-lived remember cookie; without it the
  session ends with the browser.
- Writes (`POST`, `PUT`, `PATCH`, `DELETE`) carry a per-session CSRF token: a
  hidden `_csrf` field in forms, or an `X-CSRF` header from the editor's API
  calls. To script against the API, read the token from the
  `<meta name="csrf">` tag on any page and send it in that header with the same
  cookie jar.
- `/api/health` answers without a session for container health checks, and
  reports nothing beyond `{"ok": true}` until you sign in.
- Beyond your LAN, put Tiles behind HTTPS: over plain HTTP the session cookie
  travels in the clear.

## Using the app

- **Services and Bookmarks** are the two files, at the top of the sidebar. Below
  them are the sections (or categories) of the one you're looking at.
- **Edit:** click a service. It opens in a panel beside the list, and changes
  show as you type.
- **Add:** the **Add** button puts one in the section you're looking at; the `+`
  by a section's name puts it there. As you type its name, matching app logos
  are offered.
- **Order:** each section is a column, and reads from the top down as it does on
  the dashboard. If your `settings.yaml` has a `layout`, Homepage takes the order
  and shape of the sections from there instead.
- **Move:** drag a service to a new place, or onto a section in the sidebar. The
  panel's **Section** field does the same.
- **Sections:** type over a name to rename it, drag one by its heading or in the
  sidebar to put them in order, and use the `...` menu to sort or delete one.
- **Find:** press `/` and type part of a name, address or description.
- **Undo:** everything, deleting included, with the arrow at the top or
  `Ctrl/Cmd+Z`.
- **Saving:** what you change in the panel shows as you type, and is written when
  you press **Save** at the foot of the panel (or `Ctrl/Cmd+S`); **Discard** puts it
  back. Everything else saves itself a moment later: dragging, sorting, deleting,
  duplicating and undoing. Yellow squares mark what isn't saved yet, and the bar says
  **Not saved** if the panel was left with changes in it. Click that to go back.
- **Widgets and other settings:** at the foot of the panel, as YAML.
- **Settings**, at the foot of the sidebar: which files are edited, restarting
  Homepage, backups, light or dark, the keyboard shortcuts, and checking for
  updates. GitHub is asked only when you press the button.

The dashboard has a section of its own, below.

If something else changes a file while you have it open, the page loads the new
version when you come back to it. If you change something before that, it asks whose
version to use. Yours is then behind Undo, or theirs in Backups.

## The dashboard

Open it at the top of the sidebar, or with the first button of the three at the
top right. The address `/?view=dashboard` opens it directly, and the app
opens on it again if it was the last thing you looked at.

- **Find:** press `/` and type. `Enter` opens the first match. With a search
  engine chosen in Settings > Dashboard, `Enter` searches the web when nothing
  matches.
- **Edit:** point at a service or bookmark and click the pencil in its corner, or
  press `E` when it has the focus. The panel opens beside the dashboard, which shows
  the change as you make it, until you press **Save** in the panel. To add and arrange things, go to
  Services or Bookmarks. What is in a group inside a group has no pencil: it can only be
  edited in the file.
- **Full screen:** the button at the top right, or `F`. After three seconds
  without the mouse or the keyboard, the bar and the pointer go away.
- **What is down:** the count is at the top. Press it to see only those, and again
  for everything.
- **Sidebar:** it slides out of the way, and the button at the top left brings it
  back. To keep it, turn on Settings > Dashboard > **Always show the sidebar**.
  That choice is kept in your browser.
- **On a wall:** tick **Remember me** when you sign in there. The dashboard
  follows changes to the files by itself.

What stands at the top is chosen in Settings > Dashboard: the title, how many
services are down, the time, the server's CPU, memory and disk, and the weather.

### How it looks

The palette button at the top right opens **Customize** beside the dashboard.
Everything changes as you touch it, and is kept for everyone who opens this
dashboard. The sidebar, the windows and the editor keep the app's own look.

- **Start from** one of six looks, then change what you like. **Undo** in the
  message brings the last one back, and **Reset** returns to how Homepage's files
  say it should look.
- **Layout:** services as a list, as cards or as tiles; sections side by side; the
  size of everything; whether a service shows its response time, words, a dot or
  nothing.
- **Surfaces:** a card around each section, opacity, blur, shadows, corners and
  outlines. Transparency shows best over a background.
- **Colors:** one of Homepage's 22, or your own for the page, the text, the accent,
  the cards and the sections. The text turns light or dark to suit the page.
- **Background:** plain, a glow in the accent color, or a picture by its address or
  from your computer (8 MB at most, kept in `DATA_DIR`). A picture can be blurred,
  dimmed or drained of color, and blurred again behind the cards.
- **Your own CSS** applies to the dashboard alone. The parts carry Homepage's class
  names, such as `.service-card`, `.service-name` and `.services-group`, and a
  service's `id`.

### Homepage's files

What it takes from them, which it only reads:

| File | What is used |
| --- | --- |
| `services.yaml` | Everything the editor shows, groups inside groups, `target`, and the checks `ping`, `siteMonitor`, and `container` with `server` |
| `bookmarks.yaml` | All of it |
| `settings.yaml` | `title`, `target`, and from `layout` the order of the groups, `style: row`, `columns`, `header`, `icon` and `iconsOnly` |
| `settings.yaml`, for the looks | `theme`, `color`, `background` with its filters, `cardBlur`, `cardStyle`, `headerStyle`, `statusStyle`, `bookmarksStyle`, `font`, `fullWidth`, `useEqualHeights`, `maxGroupColumns`, `fiveColumns` |
| `custom.css` | All of it, on the dashboard only. Rules for parts this app doesn't have do nothing |
| `widgets.yaml` | `resources` (CPU, memory, disks), `datetime`, `search`, and the place in `openmeteo`, `openweathermap` or `weatherapi` |
| `docker.yaml` | Where the containers are, by `socket` or `host` |

What you choose in the app is kept there and wins over those files. A picture at
`/images/...` is inside Homepage's container, so upload it here instead. The weather comes from Open-Meteo, whichever service `widgets.yaml` names.

Not shown: the `widget` of a single service (Plex's streams, Pi-hole's counts and
so on), container statistics, Kubernetes and Proxmox, services found through
Docker labels, tabs, collapsing sections, and `custom.js`. Those settings stay in
your files untouched.

**Without Homepage:** nothing here needs it. Leave `HOST_CONFIG_DIR` at its
default, let the setup wizard start a new `services.yaml`, and add your services.
The dashboard is behind the same sign-in as the editor.

## Custom icon uploads

Homepage serves local icons from `/app/public/icons`, referenced as
`/icons/<file>`. For uploads to appear in Homepage, the same host folder must
be mounted into both containers. Add this volume to your Homepage
`compose.yaml` and recreate Homepage once:

```yaml
services:
  homepage:
    volumes:
      - /path/to/homepage/config:/app/config
      - /path/to/homepage/icons:/app/public/icons   # matches HOST_ICONS_DIR
```

The icon chooser takes PNG and SVG files, from its **Upload** button or dropped
anywhere on the results, and keeps them under **Your uploads**. Homepage only
reads `public/icons` at startup, so a new upload needs a Homepage restart. A tile
at the foot of the sidebar offers one for as long as there are icons waiting for
it, and goes away once Homepage has restarted, from here or any other way. You
can also restart it in Settings > Homepage.

The Docker socket mount does two jobs: it lets the app restart Homepage, and
it lets the setup wizard identify your Homepage container and its config
directory. Without it everything else still works, but you restart Homepage
yourself and the wizard can only search the folders you've mounted.

## Coming from Homepage GUI

Tiles is the same app under a new name, and your account, settings and backups
stay where they are: `.homepage-gui/` and `.homepage-gui-backups/` go on being
used wherever they exist. Only new installs get `.tiles/` and `.tiles-backups/`.

If you cloned the repository, the container has a new name too, so take the old
one away as you update, or it keeps the port:

```bash
git pull
docker compose pull && docker compose up -d --remove-orphans
```

If you wrote your own compose file, change the image to `hyprlab/tiles`. Nothing
else in it has to change.

## Backups

Before a round of changes is written, and before a restore, a timestamped copy goes
to a `.tiles-backups/` folder beside your `services.yaml` (Homepage ignores
dot-folders). Set `BACKUP_DIR` to pin them to one place; otherwise they follow
the file if you change it.

A round ends after a minute without a change, and one that goes on is backed up every
ten minutes. A file that something else wrote is always backed up before it is
replaced. Writing the file leaves out comments added by hand, except Homepage's own at
the top; the page says so when that happens.

Backups are kept for 14 days from when they were made, then purged by themselves, every
hour and whether or not anyone opens the app. `KEEP_BACKUP_DAYS` changes that, and
`KEEP_BACKUPS` can limit how many there are as well.

`services.yaml` and `bookmarks.yaml` backups share that folder but are named
`services-<timestamp>.yaml` and `bookmarks-<timestamp>.yaml`, so the two never
mix: Settings > Backups lists, compares and restores each file's own, and
`KEEP_BACKUPS`/`KEEP_BACKUP_DAYS` are enforced separately for each.

## How icons render

Icon previews and search use the Iconify API and jsDelivr, the same CDNs
Homepage uses, so the browser you edit from needs internet access for them.
Editing and saving work offline.

## Limitations

- Comments in `services.yaml` and `bookmarks.yaml`, other than the standard
  header, are not kept: the file is regenerated from the parsed structure.
  The previous version is always backed up first.
- Group-level settings (a section or category whose value is a mapping rather
  than a list of entries) are shown read-only and kept verbatim. So is a
  bookmark category with entries the editor can't read.

## Running from source

Build and run the image locally with `docker compose up -d --build`, or
`tools/redeploy.sh`, which also waits for the app to answer.

To run Flask directly:

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
HOMEPAGE_CONFIG_DIR=/path/to/homepage/config \
ICONS_DIR=/path/to/homepage/icons \
DATA_DIR=./devdata \
.venv/bin/python app.py            # http://localhost:5000
```

The first run opens the setup wizard. `DATA_DIR` keeps the development account
out of your real config directory; delete it to start over.

**Stack:** Flask, Flask-Login, SQLAlchemy, PyYAML and gunicorn on the server;
plain JavaScript modules in the browser, with SortableJS, js-yaml and
[Inter](https://rsms.me/inter/) bundled. There is no build step, and the only database
is a single-table SQLite file holding the admin account.
