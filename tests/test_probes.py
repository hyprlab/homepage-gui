"""Whether a service is up. Only this machine is asked."""

import http.server
import threading

import pytest
import yaml

import discovery
import probes

SERVICES = """
- Media:
  - Plex: {href: http://plex, ping: 127.0.0.1, container: plex, server: box}
  - Inner:
    - Deep: {siteMonitor: "http://deep"}
  - Again: {ping: 127.0.0.1}
  - Nothing:
"""


@pytest.fixture
def site():
    """A web server that answers the way its path says: /HEAD code/GET code."""

    class Handler(http.server.BaseHTTPRequestHandler):
        def answer(self, at):
            self.send_response(int(self.path.split("/")[at]))
            self.end_headers()

        def do_HEAD(self):
            self.answer(1)

        def do_GET(self):
            self.answer(2)

        def log_message(self, *args):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}"
    server.shutdown()


def test_ping():
    answer = probes.ping("127.0.0.1")
    if answer["up"] is None:
        pytest.skip("pings aren't allowed here")
    assert answer["up"] is True and answer["text"].endswith(" ms")
    assert probes.ping("http://127.0.0.1:8080/x")["up"] is True
    assert probes.ping("no-such-host.invalid") == {"up": False, "text": "No such host"}


@pytest.mark.parametrize(
    "path, up", [("/200/500", True), ("/401/500", True), ("/405/200", True), ("/502/502", False)]
)
def test_visit(site, path, up):
    answer = probes.visit(site + path)
    assert answer["up"] is up
    assert up or answer["text"] == "Error 502"


def test_visit_nothing_there():
    assert probes.visit("http://127.0.0.1:1")["up"] is False
    assert probes.visit("not a url")["up"] is False


@pytest.mark.parametrize(
    "state, up, text",
    [
        ({"Status": "running"}, True, "Running"),
        ({"Status": "running", "Health": {"Status": "healthy"}}, True, "Healthy"),
        ({"Status": "running", "Health": {"Status": "unhealthy"}}, False, "Unhealthy"),
        ({"Status": "exited"}, False, "Exited"),
    ],
)
def test_container(monkeypatch, state, up, text):
    monkeypatch.setattr(discovery.Docker, "get_json", lambda self, path: {"State": state})
    assert probes.container("plex", {}, "") == {"up": up, "text": text}


def test_container_without_docker(tmp_path):
    answer = probes.container("plex", {"socket": str(tmp_path / "none.sock")}, "")
    assert answer == {"up": None, "text": "Docker can't be asked"}


def test_a_round_asks_once_for_each_and_not_again_at_once(monkeypatch):
    asked = []

    def answer(*job):
        asked.append(job)
        return {"up": True, "text": "ok"}

    for name in ("ping", "visit", "container"):
        monkeypatch.setattr(probes, name, answer)
    rounds, box = probes.Rounds(), {"box": {"host": "10.0.0.2"}}
    ok = {"up": True, "text": "ok"}
    expected = {"ping": {"127.0.0.1": ok}, "site": {"http://deep": ok}, "container": {"box/plex": ok}}
    for _ in range(2):
        assert rounds.run(yaml.safe_load(SERVICES), box, "/config") == expected
    assert sorted(map(len, asked)) == [1, 1, 3] and ("plex", {"host": "10.0.0.2"}, "/config") in asked
    rounds.run(yaml.safe_load("- A:\n  - B: {ping: 127.0.0.1}\n"), {}, "")
    assert len(asked) == 4
