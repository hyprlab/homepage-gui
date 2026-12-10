"""How busy this machine is. Linux reports the host's CPU and memory inside a
container too; a disk is whatever is mounted at the path, as in Homepage."""

import os
import threading
import time

_lock = threading.Lock()
_last = None  # the CPU counters when they were last read


def _counters() -> tuple[int, int]:
    """(all time, idle time) since the machine started, in ticks."""
    with open("/proc/stat", encoding="ascii") as fh:
        ticks = [int(n) for n in fh.readline().split()[1:9]]
    return sum(ticks), ticks[3] + ticks[4]


def cpu() -> float:
    """Percent busy since the last time this was asked."""
    global _last
    with _lock:
        if _last is None:
            _last = _counters()
            time.sleep(0.2)
        now = _counters()
        total, idle = now[0] - _last[0], now[1] - _last[1]
        if total > 0:
            _last = now
        return round(100 * (1 - idle / total), 1) if total > 0 else 0.0


def memory() -> dict:
    with open("/proc/meminfo", encoding="ascii") as fh:
        found = {line.split(":")[0]: int(line.split()[1]) * 1024 for line in fh}
    return {"total": found["MemTotal"], "free": found["MemAvailable"]}


def disk(path: str) -> dict | None:
    try:
        stat = os.statvfs(path)
    except OSError:
        return None
    return {"path": path, "total": stat.f_blocks * stat.f_frsize, "free": stat.f_bavail * stat.f_frsize}


def read(wanted: dict) -> dict:
    """{"cpu", "memory", "disks"}, each only if asked for and there to read."""
    result = {"disks": [found for path in wanted.get("disks", []) if (found := disk(path))]}
    try:
        if wanted.get("cpu"):
            result["cpu"] = cpu()
        if wanted.get("memory"):
            result["memory"] = memory()
    except (OSError, KeyError, ValueError):
        pass  # not Linux, or /proc is hidden: the rest still stands
    return result
