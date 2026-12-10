"""Restarting Homepage, and which uploaded icons are waiting for it.

Homepage looks for icons when it starts, so one uploaded since then is missing
from it until it starts again. When each was uploaded is kept in the settings,
and Docker is asked when Homepage last started: a restart counts wherever it was
made from.
"""

import os
import threading
import time
from datetime import datetime

from flask import Blueprint, jsonify

from discovery import DockerError


class HomepageRestart:
    def __init__(self, docker, container, settings, icons_dir):
        self.docker = docker
        self.container = container  # a function: another can be chosen in the app
        self.settings = settings
        self.icons_dir = icons_dir
        self._lock = threading.Lock()

    def blueprint(self):
        bp = Blueprint("homepage_restart", __name__)
        bp.add_url_rule("/api/homepage/waiting", "waiting", self.waiting, methods=["GET"])
        bp.add_url_rule("/api/homepage/waiting", "dismiss", self.dismiss, methods=["DELETE"])
        bp.add_url_rule("/api/homepage/restart", "restart", self.restart, methods=["POST"])
        return bp

    def _noted(self) -> dict:
        """{file name: when it was uploaded}"""
        return self.settings.get("icons_waiting", {})

    def _keep(self, wanted):
        """Forget every icon `wanted(name, uploaded)` says no to."""
        with self._lock:
            noted = self._noted()
            left = {name: at for name, at in noted.items() if wanted(name, at)}
            if left != noted:
                self.settings.set(icons_waiting=left or None)
        return left

    def added(self, name):
        with self._lock:
            self.settings.set(icons_waiting={**self._noted(), name: time.time()})

    def _started(self) -> float:
        """When Homepage last started; 0 if there is no telling."""
        try:
            state = self.docker.inspect(self.container())["State"]
            return datetime.fromisoformat(state["StartedAt"]).timestamp()
        except (DockerError, KeyError, TypeError, ValueError, OverflowError):
            return 0.0

    def waiting(self):
        left = self._noted()
        if left:
            started = self._started()
            left = self._keep(
                lambda name, at: at > started and os.path.isfile(os.path.join(self.icons_dir, name))
            )
        newest_first = sorted(left, key=left.get, reverse=True)
        return jsonify(icons=["/icons/%s" % name for name in newest_first], can_restart=self.docker.available)

    def dismiss(self):
        self._keep(lambda name, at: False)
        return self.waiting()

    def restart(self):
        before = self._noted()
        try:
            self.docker.restart(self.container())
        except DockerError as exc:
            return jsonify(error=str(exc)), 503
        # One uploaded while it was restarting may have come too late.
        self._keep(lambda name, at: name not in before)
        return self.waiting()
