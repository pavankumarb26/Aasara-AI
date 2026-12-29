import json
import os
from datetime import datetime, timedelta, timezone

import requests

from database import SessionLocal
from models import WeatherCache

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COASTAL_LOCATIONS_FILE = os.path.join(BASE_DIR, "data", "coastal_locations.json")

OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_MARINE_URL = "https://marine-api.open-meteo.com/v1/marine"

CACHE_TTL_SECONDS = 15 * 60  # 15 minutes
REQUEST_TIMEOUT_SECONDS = 18

WMO_CODE_LABELS = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    71: "Light snow",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
}

THUNDERSTORM_CODES = {95, 96, 99}
HEAVY_RAIN_CODES = {63, 65, 81, 82}

# Documented conservative thresholds for small coastal fishing boats
THRESHOLDS = {
    "wave_caution_m": 1.5,
    "wave_danger_m": 2.5,
    "wind_caution_kmh": 30.0,
    "wind_danger_kmh": 45.0,
    "gust_caution_kmh": 45.0,
    "gust_danger_kmh": 60.0,
    "rain_caution_mm": 5.0,
    "rain_danger_mm": 15.0,
}


def load_coastal_config():
    try:
        with open(COASTAL_LOCATIONS_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {"locations": [], "official_warning_sources": []}


def resolve_location(location_id=None, lat=None, lng=None):
    config = load_coastal_config()
    locations = config.get("locations", [])

    if location_id:
        match = next((l for l in locations if l["id"] == str(location_id).strip().lower()), None)
        if not match:
            return None, f"Unknown coastal location ID: {location_id}"
        return {
            "id": match["id"],
            "name": match["name"],
            "name_te": match.get("name_te", match["name"]),
            "district": match.get("district"),
            "lat": float(match["lat"]),
            "lng": float(match["lng"]),
            "source": "preset",
        }, None

    if lat is not None and lng is not None:
        try:
            lat_f = float(lat)
            lng_f = float(lng)
        except (TypeError, ValueError):
            return None, "Latitude and longitude must be valid numbers."
        if lat_f < -90 or lat_f > 90 or lng_f < -180 or lng_f > 180:
            return None, "Latitude must be -90..90 and longitude must be -180..180."
        return {
            "id": f"custom_{round(lat_f, 2)}_{round(lng_f, 2)}",
            "name": f"Selected Location ({lat_f:.2f}°N, {lng_f:.2f}°E)",
            "name_te": f"ఎంచుకున్న ప్రాంతం ({lat_f:.2f}°N, {lng_f:.2f}°E)",
            "district": None,
            "lat": round(lat_f, 4),
            "lng": round(lng_f, 4),
            "source": "gps_or_custom",
        }, None

    # Default to Visakhapatnam coast if nothing provided
    if locations:
        d = locations[0]
        return {
            "id": d["id"],
            "name": d["name"],
            "name_te": d.get("name_te", d["name"]),
            "district": d.get("district"),
            "lat": float(d["lat"]),
            "lng": float(d["lng"]),
            "source": "default",
        }, None
    return None, "No location configured."


def _degrees_to_compass(deg):
    if deg is None:
        return None
    dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
    idx = int(((deg % 360) + 22.5) // 45) % 8
    return dirs[idx]


def _get_cached(cache_key: str):
    db = SessionLocal()
    try:
        row = db.query(WeatherCache).filter(WeatherCache.cache_key == cache_key).first()
        if not row:
            return None, None
        fetched = row.fetched_at
        if fetched.tzinfo is None:
            fetched = fetched.replace(tzinfo=timezone.utc)
        age = (datetime.now(timezone.utc) - fetched).total_seconds()
        if age > CACHE_TTL_SECONDS:
            return None, None
        return json.loads(row.payload_json), fetched.isoformat()
    except Exception:
        return None, None
    finally:
        db.close()


def _set_cached(cache_key: str, payload: dict):
    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)
        existing = db.query(WeatherCache).filter(WeatherCache.cache_key == cache_key).first()
        serialized = json.dumps(payload, ensure_ascii=False)
        if existing:
            existing.payload_json = serialized
            existing.fetched_at = now
        else:
            db.add(WeatherCache(cache_key=cache_key, payload_json=serialized, fetched_at=now))
        db.commit()
    except Exception as e:
        db.rollback()
        print("Weather cache write error:", str(e))
    finally:
        db.close()


def assess_sea_safety(current_weather: dict | None, current_marine: dict | None):
    """
    Conservative forecast-based indicator derived from Open-Meteo values.
    NEVER guarantees fishing safety or replaces official IMD/INCOIS warnings.
    """
    reasons = []
    level = "safe"

    def elevate(next_level):
        nonlocal level
        order = {"unknown": 0, "safe": 1, "caution": 2, "dangerous": 3}
        if order.get(next_level, 0) > order.get(level, 0):
            level = next_level

    has_any = False
    if current_weather:
        wind = current_weather.get("wind_speed_kmh")
        gust = current_weather.get("wind_gusts_kmh")
        precip = current_weather.get("precipitation_mm")
        code = current_weather.get("weather_code")

        if wind is not None:
            has_any = True
            if wind >= THRESHOLDS["wind_danger_kmh"]:
                elevate("dangerous")
                reasons.append(f"Strong winds forecast ({wind:.1f} km/h ≥ {THRESHOLDS['wind_danger_kmh']:.0f} km/h threshold).")
            elif wind >= THRESHOLDS["wind_caution_kmh"]:
                elevate("caution")
                reasons.append(f"Moderate-to-fresh winds forecast ({wind:.1f} km/h ≥ {THRESHOLDS['wind_caution_kmh']:.0f} km/h threshold).")

        if gust is not None:
            has_any = True
            if gust >= THRESHOLDS["gust_danger_kmh"]:
                elevate("dangerous")
                reasons.append(f"High wind gusts forecast ({gust:.1f} km/h ≥ {THRESHOLDS['gust_danger_kmh']:.0f} km/h threshold).")
            elif gust >= THRESHOLDS["gust_caution_kmh"]:
                elevate("caution")
                reasons.append(f"Elevated wind gusts forecast ({gust:.1f} km/h ≥ {THRESHOLDS['gust_caution_kmh']:.0f} km/h threshold).")

        if precip is not None:
            has_any = True
            if precip >= THRESHOLDS["rain_danger_mm"]:
                elevate("dangerous")
                reasons.append(f"Heavy rainfall forecast ({precip:.1f} mm/h).")
            elif precip >= THRESHOLDS["rain_caution_mm"]:
                elevate("caution")
                reasons.append(f"Noticeable rainfall forecast ({precip:.1f} mm/h).")

        if code in THUNDERSTORM_CODES:
            has_any = True
            elevate("dangerous")
            reasons.append(f"Thunderstorm conditions indicated ({WMO_CODE_LABELS.get(code, 'Storm')}).")
        elif code in HEAVY_RAIN_CODES:
            has_any = True
            elevate("caution")
            reasons.append(f"Rain/shower activity indicated ({WMO_CODE_LABELS.get(code, 'Rain')}).")

    if current_marine:
        wave = current_marine.get("wave_height_m")
        if wave is not None:
            has_any = True
            if wave >= THRESHOLDS["wave_danger_m"]:
                elevate("dangerous")
                reasons.append(f"High waves forecast ({wave:.2f} m ≥ {THRESHOLDS['wave_danger_m']:.1f} m threshold).")
            elif wave >= THRESHOLDS["wave_caution_m"]:
                elevate("caution")
                reasons.append(f"Moderate waves forecast ({wave:.2f} m ≥ {THRESHOLDS['wave_caution_m']:.1f} m threshold).")

    if not has_any:
        return {
            "level": "unknown",
            "label": "Data Unavailable",
            "reasons": ["Forecast variables are currently unavailable for this location."],
            "disclaimer": "Do not assume conditions are safe. Check official IMD/INCOIS warnings and local authorities.",
            "thresholds": THRESHOLDS,
        }

    if not reasons:
        reasons.append("Current forecast wind, rainfall, and wave values are below caution thresholds.")

    labels = {
        "safe": "Lower Forecast Risk (Check Official Warnings)",
        "caution": "Caution — Moderate Sea/Weather Risk",
        "dangerous": "Dangerous — Avoid Going to Sea",
    }

    return {
        "level": level,
        "label": labels[level],
        "reasons": reasons,
        "disclaimer": (
            "Based on automated Open-Meteo model forecast thresholds only. This is NOT a guarantee of safety "
            "and does NOT replace official IMD, INCOIS, or local port/fisheries warnings."
        ),
        "thresholds": THRESHOLDS,
    }


def _build_forecast_alerts(location: dict, hourly: list, current_weather: dict | None, current_marine: dict | None, fetched_at: str):
    """
    Generate transparent forecast-threshold advisories from the next 24h Open-Meteo data.
    NEVER presented as officially issued government cyclone warnings.
    """
    alerts = []
    next24 = hourly[:24] if hourly else []

    max_wave = max((h.get("wave_height_m") for h in next24 if h.get("wave_height_m") is not None), default=None)
    max_wind = max((h.get("wind_speed_kmh") for h in next24 if h.get("wind_speed_kmh") is not None), default=None)
    max_gust = max((h.get("wind_gusts_kmh") for h in next24 if h.get("wind_gusts_kmh") is not None), default=None)
    max_rain = max((h.get("precipitation_mm") for h in next24 if h.get("precipitation_mm") is not None), default=None)
    has_storm = any(h.get("weather_code") in THUNDERSTORM_CODES for h in next24)

    valid_until = (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat()

    if max_wave is not None and max_wave >= THRESHOLDS["wave_caution_m"]:
        sev = "high" if max_wave >= THRESHOLDS["wave_danger_m"] else "moderate"
        alerts.append({
            "id": "fc_wave",
            "title": "High Wave Forecast Advisory" if sev == "high" else "Moderate Wave Advisory",
            "location": location["name"],
            "severity": sev,
            "source_type": "forecast_threshold",
            "source": "Open-Meteo Marine Model (threshold check — not an official warning)",
            "issued_at": fetched_at,
            "valid_until": valid_until,
            "description": f"Peak wave height up to {max_wave:.2f} m forecast within the next 24 hours.",
            "recommended_action": (
                "Avoid venturing into the sea and verify INCOIS High Wave / Swell Surge alerts."
                if sev == "high"
                else "Small boats should exercise caution and monitor INCOIS updates."
            ),
        })

    if (max_wind is not None and max_wind >= THRESHOLDS["wind_caution_kmh"]) or (
        max_gust is not None and max_gust >= THRESHOLDS["gust_caution_kmh"]
    ):
        is_high = (max_wind is not None and max_wind >= THRESHOLDS["wind_danger_kmh"]) or (
            max_gust is not None and max_gust >= THRESHOLDS["gust_danger_kmh"]
        )
        alerts.append({
            "id": "fc_wind",
            "title": "Strong Wind Forecast Advisory" if is_high else "Elevated Wind Advisory",
            "location": location["name"],
            "severity": "high" if is_high else "moderate",
            "source_type": "forecast_threshold",
            "source": "Open-Meteo Weather Model (threshold check — not an official warning)",
            "issued_at": fetched_at,
            "valid_until": valid_until,
            "description": (
                f"Winds up to {max_wind:.1f} km/h"
                + (f" (gusts up to {max_gust:.1f} km/h)" if max_gust is not None else "")
                + " forecast in the next 24 hours."
            ),
            "recommended_action": (
                "Avoid going to sea. Confirm official IMD Fisherman Warnings before departure."
                if is_high
                else "Monitor wind conditions closely and avoid venturing far offshore."
            ),
        })

    if has_storm:
        alerts.append({
            "id": "fc_storm",
            "title": "Thunderstorm Forecast Advisory",
            "location": location["name"],
            "severity": "high",
            "source_type": "forecast_threshold",
            "source": "Open-Meteo Weather Model (threshold check — not an official warning)",
            "issued_at": fetched_at,
            "valid_until": valid_until,
            "description": "Thunderstorm weather codes appear in the next 24-hour forecast.",
            "recommended_action": "Avoid going to sea and seek safe shelter during lightning/squalls.",
        })

    if max_rain is not None and max_rain >= THRESHOLDS["rain_caution_mm"]:
        sev = "high" if max_rain >= THRESHOLDS["rain_danger_mm"] else "moderate"
        alerts.append({
            "id": "fc_rain",
            "title": "Heavy Rainfall Forecast Advisory" if sev == "high" else "Moderate Rainfall Advisory",
            "location": location["name"],
            "severity": sev,
            "source_type": "forecast_threshold",
            "source": "Open-Meteo Weather Model (threshold check — not an official warning)",
            "issued_at": fetched_at,
            "valid_until": valid_until,
            "description": f"Peak hourly rainfall up to {max_rain:.1f} mm/h forecast within the next 24 hours.",
            "recommended_action": "Expect reduced visibility at sea. Check IMD Visakhapatnam bulletins.",
        })

    return alerts


def get_weather_bundle(location: dict, force_refresh: bool = False):
    lat = round(float(location["lat"]), 2)
    lng = round(float(location["lng"]), 2)
    cache_key = f"om_bundle_{lat}_{lng}"

    if not force_refresh:
        cached, cached_at = _get_cached(cache_key)
        if cached:
            cached["cached"] = True
            cached["cache_fetched_at"] = cached_at
            return cached

    fetched_at = datetime.now(timezone.utc).isoformat()
    forecast_raw = None
    marine_raw = None
    errors = []

    try:
        r_fc = requests.get(
            OPEN_METEO_FORECAST_URL,
            params={
                "latitude": lat,
                "longitude": lng,
                "current": "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m",
                "hourly": "temperature_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m",
                "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max",
                "forecast_days": 7,
                "timezone": "Asia/Kolkata",
            },
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        if r_fc.status_code == 200:
            forecast_raw = r_fc.json()
        else:
            errors.append(f"Open-Meteo Forecast returned HTTP {r_fc.status_code}.")
    except Exception as e:
        errors.append(f"Open-Meteo Forecast unavailable: {str(e)[:120]}")

    try:
        r_mr = requests.get(
            OPEN_METEO_MARINE_URL,
            params={
                "latitude": lat,
                "longitude": lng,
                "current": "wave_height,wave_direction,wave_period,sea_surface_temperature",
                "hourly": "wave_height,wave_direction,wave_period,sea_surface_temperature",
                "daily": "wave_height_max,wave_period_max",
                "forecast_days": 7,
                "timezone": "Asia/Kolkata",
            },
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        if r_mr.status_code == 200:
            marine_raw = r_mr.json()
        else:
            errors.append(f"Open-Meteo Marine returned HTTP {r_mr.status_code}.")
    except Exception as e:
        errors.append(f"Open-Meteo Marine unavailable: {str(e)[:120]}")

    current_weather = None
    if forecast_raw and forecast_raw.get("current"):
        cw = forecast_raw["current"]
        code = cw.get("weather_code")
        wind_dir = cw.get("wind_direction_10m")
        current_weather = {
            "time": cw.get("time"),
            "temperature_c": cw.get("temperature_2m"),
            "humidity_pct": cw.get("relative_humidity_2m"),
            "precipitation_mm": cw.get("precipitation"),
            "wind_speed_kmh": cw.get("wind_speed_10m"),
            "wind_gusts_kmh": cw.get("wind_gusts_10m"),
            "wind_direction_deg": wind_dir,
            "wind_direction_compass": _degrees_to_compass(wind_dir),
            "weather_code": code,
            "condition": WMO_CODE_LABELS.get(code, "Unknown"),
        }

    current_marine = None
    if marine_raw and marine_raw.get("current"):
        cm = marine_raw["current"]
        wdir = cm.get("wave_direction")
        current_marine = {
            "time": cm.get("time"),
            "wave_height_m": cm.get("wave_height"),
            "wave_period_s": cm.get("wave_period"),
            "wave_direction_deg": wdir,
            "wave_direction_compass": _degrees_to_compass(wdir),
            "sea_surface_temp_c": cm.get("sea_surface_temperature"),
        }

    # Build hourly forecast (next 24h aligned by index)
    hourly_items = []
    if forecast_raw and forecast_raw.get("hourly"):
        fh = forecast_raw["hourly"]
        mh = (marine_raw or {}).get("hourly", {})
        times = fh.get("time", [])
        mh_map = {}
        for idx, t in enumerate(mh.get("time", [])):
            mh_map[t] = {
                "wave_height_m": mh.get("wave_height", [None] * (idx + 1))[idx] if idx < len(mh.get("wave_height", [])) else None,
                "wave_period_s": mh.get("wave_period", [None] * (idx + 1))[idx] if idx < len(mh.get("wave_period", [])) else None,
                "wave_direction_deg": mh.get("wave_direction", [None] * (idx + 1))[idx] if idx < len(mh.get("wave_direction", [])) else None,
                "sea_surface_temp_c": mh.get("sea_surface_temperature", [None] * (idx + 1))[idx] if idx < len(mh.get("sea_surface_temperature", [])) else None,
            }

        # Filter starting from current hour in IST if available
        cur_hour_prefix = (current_weather or {}).get("time", "")[:13]
        start_idx = 0
        if cur_hour_prefix:
            for idx, t in enumerate(times):
                if t[:13] >= cur_hour_prefix:
                    start_idx = idx
                    break

        for idx in range(start_idx, min(start_idx + 24, len(times))):
            t = times[idx]
            w_code = fh.get("weather_code", [])[idx] if idx < len(fh.get("weather_code", [])) else None
            m_vals = mh_map.get(t, {})
            hourly_items.append({
                "time": t,
                "temperature_c": fh.get("temperature_2m", [])[idx] if idx < len(fh.get("temperature_2m", [])) else None,
                "precipitation_mm": fh.get("precipitation", [])[idx] if idx < len(fh.get("precipitation", [])) else None,
                "wind_speed_kmh": fh.get("wind_speed_10m", [])[idx] if idx < len(fh.get("wind_speed_10m", [])) else None,
                "wind_gusts_kmh": fh.get("wind_gusts_10m", [])[idx] if idx < len(fh.get("wind_gusts_10m", [])) else None,
                "wind_direction_deg": fh.get("wind_direction_10m", [])[idx] if idx < len(fh.get("wind_direction_10m", [])) else None,
                "weather_code": w_code,
                "condition": WMO_CODE_LABELS.get(w_code, "Unknown"),
                "wave_height_m": m_vals.get("wave_height_m"),
                "wave_period_s": m_vals.get("wave_period_s"),
                "sea_surface_temp_c": m_vals.get("sea_surface_temp_c"),
            })

    # Build daily forecast (next 7 days)
    daily_items = []
    if forecast_raw and forecast_raw.get("daily"):
        fd = forecast_raw["daily"]
        md = (marine_raw or {}).get("daily", {})
        md_map = {}
        for idx, d in enumerate(md.get("time", [])):
            md_map[d] = {
                "wave_height_max_m": md.get("wave_height_max", [])[idx] if idx < len(md.get("wave_height_max", [])) else None,
                "wave_period_max_s": md.get("wave_period_max", [])[idx] if idx < len(md.get("wave_period_max", [])) else None,
            }

        for idx, d in enumerate(fd.get("time", [])):
            w_code = fd.get("weather_code", [])[idx] if idx < len(fd.get("weather_code", [])) else None
            m_vals = md_map.get(d, {})
            daily_items.append({
                "date": d,
                "weather_code": w_code,
                "condition": WMO_CODE_LABELS.get(w_code, "Unknown"),
                "temp_max_c": fd.get("temperature_2m_max", [])[idx] if idx < len(fd.get("temperature_2m_max", [])) else None,
                "temp_min_c": fd.get("temperature_2m_min", [])[idx] if idx < len(fd.get("temperature_2m_min", [])) else None,
                "precipitation_sum_mm": fd.get("precipitation_sum", [])[idx] if idx < len(fd.get("precipitation_sum", [])) else None,
                "wind_speed_max_kmh": fd.get("wind_speed_10m_max", [])[idx] if idx < len(fd.get("wind_speed_10m_max", [])) else None,
                "wind_gusts_max_kmh": fd.get("wind_gusts_10m_max", [])[idx] if idx < len(fd.get("wind_gusts_10m_max", [])) else None,
                "wave_height_max_m": m_vals.get("wave_height_max_m"),
                "wave_period_max_s": m_vals.get("wave_period_max_s"),
            })

    config = load_coastal_config()
    safety = assess_sea_safety(current_weather, current_marine)
    alerts = _build_forecast_alerts(location, hourly_items, current_weather, current_marine, fetched_at)

    bundle = {
        "location": location,
        "fetched_at": fetched_at,
        "cached": False,
        "sources": {
            "weather_forecast": "Open-Meteo Weather Forecast API (open-meteo.com)",
            "marine_forecast": "Open-Meteo Marine API (marine-api.open-meteo.com)",
            "official_warning_feed_integrated": False,
            "official_warning_limitation": (
                "Official IMD and INCOIS cyclone/high-wave bulletins do not provide an open CORS-free "
                "JSON API here. Automated advisories below are threshold checks derived ONLY from "
                "Open-Meteo forecast models — always verify official warnings at IMD/INCOIS portals."
            ),
        },
        "official_warning_sources": config.get("official_warning_sources", []),
        "errors": errors,
        "current": current_weather,
        "marine": current_marine,
        "safety": safety,
        "hourly_24h": hourly_items,
        "daily_7d": daily_items,
        "alerts": alerts,
    }

    if current_weather or current_marine:
        _set_cached(cache_key, bundle)

    return bundle


def find_location_in_text(text: str):
    low = (text or "").lower()
    config = load_coastal_config()
    for loc in config.get("locations", []):
        for kw in loc.get("keywords", []):
            if kw.lower() in low:
                return loc["id"]
    return None
