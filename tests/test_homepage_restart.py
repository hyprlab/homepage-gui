"""Uploaded icons wait until Homepage has started again."""

import io
from datetime import UTC, datetime, timedelta

import pytest

from discovery import DockerError


class FakeDocker:
    available = True

    def __init__(self):
        self.started = datetime.now(UTC) - timedelta(days=1)
        self.missing = False

    def inspect(self, name):
        if self.missing:
            raise DockerError("gone")
        # Docker writes nanoseconds.
        return {"State": {"StartedAt": self.started.strftime("%Y-%m-%dT%H:%M:%S.%f") + "123Z"}}

    def restart(self, name):
        if self.missing:
            raise DockerError("There is no container called '%s'." % name)
        self.started = datetime.now(UTC)


@pytest.fixture
def docker(app, client, monkeypatch):
    fake = FakeDocker()
    monkeypatch.setattr(app.homepage_restart, "docker", fake)
    client.delete("/api/homepage/waiting")
    return fake


def upload(client, name):
    answer = client.post("/api/icons", data={"file": (io.BytesIO(b"<svg/>"), name)})
    assert answer.status_code == 200
    return answer.json["ref"]


def waiting(client):
    return client.get("/api/homepage/waiting").json["icons"]


def test_new_icons_wait_for_a_restart(client, docker):
    assert waiting(client) == []
    first, second = upload(client, "a.svg"), upload(client, "b.svg")
    assert waiting(client) == [second, first]
    answer = client.post("/api/homepage/restart")
    assert answer.json == {"icons": [], "can_restart": True}
    assert waiting(client) == []


def test_a_restart_made_elsewhere_counts(client, docker):
    upload(client, "a.svg")
    docker.started = datetime.now(UTC) + timedelta(seconds=1)
    assert waiting(client) == []
    docker.started -= timedelta(days=1)  # it has been forgotten, not just left out
    assert waiting(client) == []


def test_a_failed_restart_leaves_them_waiting(client, docker):
    icon = upload(client, "a.svg")
    docker.missing = True
    answer = client.post("/api/homepage/restart")
    assert answer.status_code == 503 and "no container" in answer.json["error"]
    assert waiting(client) == [icon]


def test_a_deleted_icon_no_longer_waits(client, docker):
    icon = upload(client, "a.svg")
    assert client.delete("/api" + icon).status_code == 200
    assert waiting(client) == []


def test_without_docker_it_can_only_be_dismissed(client, docker):
    docker.available, docker.missing = False, True
    icon = upload(client, "a.svg")
    assert client.get("/api/homepage/waiting").json == {"icons": [icon], "can_restart": False}
    assert client.delete("/api/homepage/waiting").json["icons"] == []
