#!/usr/bin/env bash
# Everything CI checks, in the same order, so "it passes" means one thing.
#
#   tools/check.sh                  # all of it: static, tests, browser, image
#   tools/check.sh --fast           # static and tests: no browser, no Docker
#   tools/check.sh static tests     # just these stages
#
#   static   ruff (lint, format), check-code.py, check-docs.py, commit messages
#   tests    pytest without the browser
#   browser  the Playwright suite
#   image    docker build
#
# CI runs each stage in its own job (.github/workflows/ci.yml) by calling this
# script, so a check is defined here once. CHECK_BASE is the commit the
# message check starts from; it defaults to origin/main, else main.
# Stages run in order and stop at the first that fails.
set -euo pipefail
cd "$(dirname "$0")/.."

# PYTHON picks the interpreter; otherwise the project's venv, else python3.
if [ -n "${PYTHON:-}" ]; then py=$PYTHON; elif [ -x .venv/bin/python ]; then py=.venv/bin/python; else py=python3; fi

step() { printf '\n==> %s\n' "$*"; }

commit_messages() {
    local base="${CHECK_BASE:-}" status=0
    # A push that creates a branch reports a base of all zeros.
    if [ -z "$base" ] || [ -z "${base//0/}" ]; then
        base=$(git rev-parse -q --verify origin/main || git rev-parse -q --verify main || true)
    fi
    [ -n "$base" ] || { echo "no base to compare with; skipped"; return 0; }
    for sha in $(git rev-list --no-merges "$base..HEAD"); do
        git log -1 --format=%B "$sha" > "${TMPDIR:-/tmp}/check-msg-$$"
        if ! "$py" tools/git-hooks/commit-msg "${TMPDIR:-/tmp}/check-msg-$$"; then
            echo "    in $(git log -1 --format='%h %s' "$sha")" >&2
            status=1
        fi
    done
    rm -f "${TMPDIR:-/tmp}/check-msg-$$"
    return $status
}

static() {
    step "ruff check";            "$py" -m ruff check .
    step "ruff format --check";   "$py" -m ruff format --check .
    step "check-code";            "$py" tools/check-code.py
    step "check-docs";            "$py" tools/check-docs.py
    step "commit messages";       commit_messages
}

tests() {
    step "pytest";                "$py" -m pytest -q -m "not browser"
}

browser() {
    step "browser suite"
    # The suite skips itself without Playwright; here that is a failure.
    "$py" -c "import playwright.sync_api" 2>/dev/null || {
        echo "Playwright is not installed: pip install -r requirements-dev.txt," >&2
        echo "then $py -m playwright install chromium" >&2
        return 1
    }
    "$py" -m pytest -q -m browser
}

image() {
    step "docker build"
    docker build -q -t homepage-gui-check . >/dev/null && echo "built homepage-gui-check"
}

stages=("$@")
[ ${#stages[@]} -gt 0 ] || stages=(static tests browser image)
[ "${stages[0]}" != "--fast" ] || stages=(static tests)
for stage in "${stages[@]}"; do
    case "$stage" in
        static|tests|browser|image) "$stage" ;;
        *) echo "unknown stage: $stage (static, tests, browser, image, or --fast)" >&2; exit 2 ;;
    esac
done
step "all checks passed: ${stages[*]}"
