"""The weather, from Open-Meteo, which needs no account or key. It is asked only
once a place has been chosen, and then at most every quarter of an hour."""

import threading
import time

import requests

FORECAST = "https://api.open-meteo.com/v1/forecast"
PLACES = "https://geocoding-api.open-meteo.com/v1/search"
FRESH = 15 * 60

# The WMO's codes, up to and including each number: words, and an icon.
CODES = (
    (0, "Clear", "sun"),
    (1, "Mostly clear", "sun"),
    (2, "Partly cloudy", "cloud"),
    (3, "Cloudy", "cloud"),
    (48, "Fog", "fog"),
    (57, "Drizzle", "rain"),
    (67, "Rain", "rain"),
    (77, "Snow", "snow"),
    (82, "Showers", "rain"),
    (86, "Snow showers", "snow"),
    (99, "Thunderstorm", "storm"),
)

_lock = threading.Lock()
_last = {}


def describe(code: int, day: bool) -> tuple[str, str]:
    words, icon = next(((words, icon) for last, words, icon in CODES if code <= last), ("", "cloud"))
    return words, "moon" if icon == "sun" and not day else icon


def _forecast(place: dict) -> dict:
    metric = place.get("units") != "imperial"
    resp = requests.get(
        FORECAST,
        params={
            "latitude": place["latitude"],
            "longitude": place["longitude"],
            "current": "temperature_2m,weather_code,is_day",
            "daily": "temperature_2m_max,temperature_2m_min",
            "temperature_unit": "celsius" if metric else "fahrenheit",
            "timezone": "auto",
            "forecast_days": 1,
        },
        timeout=8,
    )
    resp.raise_for_status()
    data = resp.json()
    now, today = data["current"], data["daily"]
    words, icon = describe(now["weather_code"], bool(now["is_day"]))
    return {
        "place": place.get("name") or "",
        "temperature": round(now["temperature_2m"]),
        "high": round(today["temperature_2m_max"][0]),
        "low": round(today["temperature_2m_min"][0]),
        "words": words,
        "icon": icon,
    }


def now_at(place: dict) -> dict | None:
    """What it's like there, the last known if Open-Meteo doesn't answer."""
    key = repr(sorted(place.items()))
    with _lock:
        at, known = _last.get(key, (0.0, None))
        if not known or time.monotonic() - at > FRESH:
            try:
                known = _forecast(place)
            except (requests.RequestException, KeyError, IndexError, TypeError, ValueError):
                return known
            _last.clear()
            _last[key] = (time.monotonic(), known)
        return known


def find(name: str) -> list[dict]:
    """Places by that name. Raises requests.RequestException."""
    resp = requests.get(PLACES, params={"name": name, "count": 6}, timeout=8)
    resp.raise_for_status()
    return [
        {
            "name": ", ".join(
                dict.fromkeys(filter(None, (each["name"], each.get("admin1"), each.get("country"))))
            ),
            "latitude": each["latitude"],
            "longitude": each["longitude"],
        }
        for each in resp.json().get("results", [])
    ]
