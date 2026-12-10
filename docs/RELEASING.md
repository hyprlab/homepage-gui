# Releasing

How versions are numbered, when releases happen, and the exact steps. The
policy is the one every Hyprlab app follows, settled in Hylki after a week of
twenty stable releases left users tired of update prompts, with one
difference: Tiles has no beta channel. It has one channel, stable
releases from `main`, plus urgent patches.

## Versions: strict SemVer

Every release follows [Semantic Versioning 2.0.0](https://semver.org/). For an
app, the "public API" is whatever an existing install and its users depend on:
the data in `DATA_DIR`, the configuration, the URLs, the way `services.yaml` is
written, and the features.

| Bump | When | Examples |
| --- | --- | --- |
| **MAJOR** `2.0.0` | Anything an existing install can't take without help | A removed feature or setting; a renamed or removed environment variable; a moved `DATA_DIR` file; a changed port or mount; `services.yaml` written in a way older Homepage versions can't read |
| **MINOR** `1.3.0` | New, backward-compatible functionality, or a deprecation | A new feature, dialog or icon source; a new optional environment variable |
| **PATCH** `1.2.1` | Backward-compatible fixes only | A bug fix, a performance fix, a security fix with no behavior change |

`tools/next-version.sh` reads the Conventional Commit types since the last
release and says which bump they call for: `!` or a `BREAKING CHANGE:` footer
is major, `feat` is minor, `fix`, `perf` and `revert` are patch.
`tools/prepare-release.sh` refuses a version that disagrees unless told
`FORCE_VERSION=1`. The tool cannot see everything, so read the commits too:
a `fix` that renames an environment variable is still MAJOR.

**Before any release, say plainly if the requested version does not fit** what
the commits since the last tag contain, and what SemVer calls for instead. The
maintainer decides; a mismatch has to be a decision, not an accident. A batch
with no features is a patch, not a minor.

A version never counts backwards, and a released version is never reused. The
version lives in one place, `APP_VERSION` in `app.py`, and the newest
`CHANGELOG.md` section must match it (`tools/check-docs.py`).

### The 1.x and 0.x numbers

The first releases were numbered 1.0.0 to 1.1.2 (June 2026). The line then
restarted at 0.1.3 and ran to 0.4.1. Their tags, releases and images all exist,
so numbering carried on from 1.2.0, above every number already used.
`tools/next-version.sh` bumps from the highest released version, so it gets
this right by itself. `check-docs.py` leaves the 1.x changelog sections where
they fall in time.

Commits before 1.2.0 predate these rules and are not Conventional Commits;
the tools only read commits since the last tag, so that doesn't matter.

## Channels and cadence

| | Branch | Version | Docker tags | GitHub release |
| --- | --- | --- | --- | --- |
| Development | `main` | the last release, plus `## Unreleased` in the changelog | none | none |
| Stable | `main` | `X.Y.Z` | `:X.Y.Z`, `:X.Y`, `:latest` | release |
| Urgent patch | `stable-X.Y` | `X.Y.Z+1` | as stable | release |

1. **Work lands on `main`.** Commits stay local until the maintainer says to
   push or ship. Every user-visible change adds a line under `## Unreleased`.
2. **Releases are roughly weekly, and only on request.** "Ship it" releases
   whatever `main` has gathered. There is no beta to ask about or promote, so
   a bare "ship it" always means a stable release.
3. **Patches between releases are for urgent fixes only:** a crash, a
   corrupted or lost `services.yaml`, a security hole, an instance that can't
   start or can't sign anyone in, when `main` holds unreleased work that isn't
   ready. See [Urgent patches](#urgent-patches). Otherwise a fix waits for the
   next release, which is a patch release if it carries no features.

## Before any release

- `python3 tools/check-docs.py` passes. A release does not go out while it fails.
- `tools/check.sh` passes (`prepare-release.sh` runs the docs check, and the
  tests on the release as it will be tagged).
- The changelog entries are written in the project's prose style
  ([CONTRIBUTING.md](CONTRIBUTING.md#prose-style)): what changed, from the
  user's side, factual, no marketing and no emoji.
- Every contributor in the release is in `data/CONTRIBUTORS` **before** the
  notes are generated, or `tools/release-notes.sh` strips their @.
- `git log origin/main..main --format=%B | grep -iE 'anthropic|claude'` prints
  nothing. The `pre-push` hook checks the same thing.

## Prepare

On `main`, with the changelog's `## Unreleased` section written:

```sh
tools/prepare-release.sh               # version from next-version.sh
```

That runs the docs check, turns `## Unreleased` into a dated `## [X.Y.Z]`
section, sets `APP_VERSION`, runs the tests, commits `chore(release): X.Y.Z`, tags it, and
stops. Nothing is pushed.

## Publish

Shipping is two separate steps: GitHub (commit, tag, release) and Docker Hub
(the image). Neither is done by CI.

```sh
git push origin main vX.Y.Z
tools/release-notes.sh X.Y.Z > /tmp/notes-X.Y.Z.md
# shorten every line in the notes file now: see "Release notes"
gh release create vX.Y.Z --title "vX.Y.Z" --notes-file /tmp/notes-X.Y.Z.md
tools/publish-image.sh X.Y.Z
docker compose pull && docker compose up -d     # the maintainer's own instance
```

The release title is the version and nothing else: no name, no tagline. The
body is short lists and a compare link, as in [Release notes](#release-notes);
never hand `CHANGELOG.md` itself to `gh release create`. There is no separate
release-notes file: the changelog is the single record.

Then reply to and close every issue the release fixes, and delete the
superseded release, if any (below).

## Urgent patches

Only for a crash, a corrupted or lost `services.yaml`, a security hole, or an
instance that can't start or can't sign anyone in, while `main` holds work
that can't ship yet.

1. Fix it on `main` first, in its own commit, so it cherry-picks cleanly.
2. Cut the branch lazily, from the last release tag, never from main:
   `git branch stable-X.Y vX.Y.Z` (skip if it exists).
3. `git checkout stable-X.Y && git cherry-pick <sha>`, add the changelog line
   under `## Unreleased`, then `tools/prepare-release.sh X.Y.Z+1`.
4. Publish as above, pushing `stable-X.Y` instead of `main`.
5. Merge `stable-X.Y` back into `main`, so the changelog entry survives.
6. Never delete a `stable-X.Y` branch: patch commits may exist only there.

## Release notes

`tools/release-notes.sh` prints a draft: the version's changelog section under
the release headings, and a compare link. Before `gh release create`, shorten
every line in the file to a few words and its issue. The changelog keeps its
full sentences; the release page does not repeat them.

```
### New features:

- Editor for bookmarks - (#12)
- Duplicate button on service cards - (#15)

### Changes:

- Icon sources in a sidebar

### Fixes:

- header running off narrow screens - (#18)

### Translations:

- Polish by [Name](https://github.com/login)

---

**Full changelog:** [v1.3.1...v1.4.0](https://github.com/hyprlab/tiles/compare/v1.3.1...v1.4.0)
```

- Features start with a capital; fixes are lower case and name the bug that
  is gone. The issue, if any, ends the line as ` - (#N)`.
- Drop a heading with nothing under it. No introduction, no closing line, and
  no bold except the `Full changelog:` label.
- No list of commits: the compare link shows them.
- An `@` only for people whose code, art or translation is in the release;
  translators are credited by a link on their name.

## The Releases page

Keep it short: the newest release of each `X.Y` line. When a patch supersedes
`X.Y.Z`, delete the superseded release and its tag, but only after the new one
is published, `releases/latest` points at it, and its notes were generated
(the notes diff against the previous tag). Before deleting a tag, check its
commit is reachable from a branch that stays. Docker image tags are never
deleted: someone may have pinned one.

## Docker images

`tools/publish-image.sh` builds from the tag with `git archive`, not from the
working tree, so the image is exactly what was released. It pushes
`linux/amd64` and `linux/arm64` to `hyprlab/tiles` on a
`docker-container` buildx builder (`tiles-builder`), creating it and the arm64
emulation on first use.

The same image also goes to `hyprlab/homepage-gui`, the name until 2.0.0, so
installs that still pull it keep getting updates. `FORMER_IMAGE=` in
front of the command leaves it out.
