"""Finding services.yaml among the folders the container can see."""

import discovery


def test_the_config_folder_is_walked_before_a_big_mount(tmp_path, monkeypatch):
    config = tmp_path / "somewhere" / "deep" / "config"
    (config / "other").mkdir(parents=True)
    (config / "other" / "services.yaml").write_text("---\n")
    big = tmp_path / "big"
    for n in range(30):
        (big / str(n)).mkdir(parents=True)
    monkeypatch.setenv("HOMEPAGE_CONFIG_DIR", str(config))
    monkeypatch.setattr(discovery, "_real_mount_points", lambda: [str(big), str(config)])
    monkeypatch.setattr(discovery, "MAX_DIRS", 10)
    found = discovery.scan_for_services(discovery.scan_roots())
    assert [path for path, _ in found] == [str(config / "other" / "services.yaml")]


def test_a_mount_inside_another_is_walked_once(tmp_path, monkeypatch):
    config = tmp_path / "config"
    (config / "inner").mkdir(parents=True)
    monkeypatch.setenv("HOMEPAGE_CONFIG_DIR", str(config))
    monkeypatch.setattr(discovery, "_real_mount_points", lambda: [str(config / "inner"), str(tmp_path)])
    ours = [root for root in discovery.scan_roots() if root.startswith(str(tmp_path))]
    assert ours == [str(config), str(tmp_path)]
