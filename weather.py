"""
Open-Meteo wrapper for the daily brief.

No API key. Single function get_today() returns today's forecast or None
on any failure — the brief should never block on weather.
"""
import os
from typing import Optional

import requests
from dotenv import load_dotenv

import logging_config

load_dotenv()
log = logging_config.setup("casper.weather", "casper.log")


# WMO weather interpretation codes -> short human strings.
# https://open-meteo.com/en/docs (see "weather_code" section).
_WMO = {
    0: "clear",
    1: "mostly clear",
    2: "partly cloudy",
    3: "overcast",
    45: "foggy",
    48: "freezing fog",
    51: "light drizzle",
    53: "drizzle",
    55: "heavy drizzle",
    56: "freezing drizzle",
    57: "heavy freezing drizzle",
    61: "light rain",
    63: "rain",
    65: "heavy rain",
    66: "freezing rain",
    67: "heavy freezing rain",
    71: "light snow",
    73: "snow",
    75: "heavy snow",
    77: "snow grains",
    80: "rain showers",
    81: "heavy rain showers",
    82: "violent rain showers",
    85: "snow showers",
    86: "heavy snow showers",
    95: "thunderstorms",
    96: "thunderstorms with hail",
    99: "severe thunderstorms with hail",
}

_SEVERE_CODES = {65, 75, 82, 86, 95, 96, 99}


def _condition(code: Optional[int]) -> str:
    if code is None:
        return "unknown"
    return _WMO.get(int(code), f"code {code}")


def get_today(lat: Optional[float] = None, lon: Optional[float] = None) -> Optional[dict]:
    """
    Return today's forecast as a dict, or None if disabled / on error.

    {condition, high_c, low_c, precip_chance, alert}
    alert is a string when conditions look notable (severe code, heavy precip),
    otherwise None.
    """
    if lat is None:
        lat_env = os.getenv("HOME_LAT")
        if not lat_env:
            return None
        try:
            lat = float(lat_env)
        except ValueError:
            log.warning("HOME_LAT is not a number: %r", lat_env)
            return None
    if lon is None:
        lon_env = os.getenv("HOME_LON")
        if not lon_env:
            return None
        try:
            lon = float(lon_env)
        except ValueError:
            log.warning("HOME_LON is not a number: %r", lon_env)
            return None

    url = "https://api.open-meteo.com/v1/forecast"
    params = {
        "latitude": lat,
        "longitude": lon,
        "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
        "timezone": "auto",
        "forecast_days": 1,
    }

    try:
        resp = requests.get(url, params=params, timeout=5)
        resp.raise_for_status()
        data = resp.json()
    except Exception as e:
        log.warning("weather fetch failed: %s", e)
        return None

    daily = data.get("daily") or {}
    try:
        code = (daily.get("weather_code") or [None])[0]
        high_c = (daily.get("temperature_2m_max") or [None])[0]
        low_c = (daily.get("temperature_2m_min") or [None])[0]
        precip_chance = (daily.get("precipitation_probability_max") or [None])[0]
    except Exception as e:
        log.warning("weather parse failed: %s", e)
        return None

    alert = None
    if code in _SEVERE_CODES:
        alert = f"severe weather: {_condition(code)}"
    elif precip_chance is not None and precip_chance >= 70:
        alert = f"high chance of precipitation ({precip_chance}%)"

    return {
        "condition": _condition(code),
        "high_c": high_c,
        "low_c": low_c,
        "precip_chance": precip_chance,
        "alert": alert,
    }
