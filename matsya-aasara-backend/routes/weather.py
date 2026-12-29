from flask import Blueprint, jsonify, request

from services.weather_service import (
    get_weather_bundle,
    load_coastal_config,
    resolve_location,
)

weather_bp = Blueprint("weather", __name__)


def _resolve_request_location():
    location_id = request.args.get("location") or request.args.get("location_id")
    lat = request.args.get("lat")
    lng = request.args.get("lng")
    force = str(request.args.get("refresh", "")).lower() in {"1", "true", "yes"}
    loc, err = resolve_location(location_id=location_id, lat=lat, lng=lng)
    return loc, force, err


@weather_bp.route("/locations", methods=["GET"])
def list_locations():
    config = load_coastal_config()
    return jsonify({
        "success": True,
        "state": config.get("state", "Andhra Pradesh"),
        "note": config.get("note", ""),
        "locations": config.get("locations", []),
        "official_warning_sources": config.get("official_warning_sources", []),
    })


@weather_bp.route("/current", methods=["GET"])
def get_current():
    loc, force, err = _resolve_request_location()
    if err:
        return jsonify({"success": False, "error": err}), 400

    bundle = get_weather_bundle(loc, force_refresh=force)
    if not bundle.get("current") and not bundle.get("marine"):
        return jsonify({
            "success": False,
            "error": "Live weather data is temporarily unavailable from Open-Meteo.",
            "details": bundle.get("errors", []),
            "official_warning_sources": bundle.get("official_warning_sources", []),
        }), 502

    return jsonify({
        "success": True,
        "location": bundle["location"],
        "fetched_at": bundle["fetched_at"],
        "cached": bundle["cached"],
        "sources": bundle["sources"],
        "errors": bundle["errors"],
        "current": bundle["current"],
        "marine": bundle["marine"],
        "safety": bundle["safety"],
        "official_warning_sources": bundle["official_warning_sources"],
    })


@weather_bp.route("/marine", methods=["GET"])
def get_marine():
    loc, force, err = _resolve_request_location()
    if err:
        return jsonify({"success": False, "error": err}), 400

    bundle = get_weather_bundle(loc, force_refresh=force)
    return jsonify({
        "success": True,
        "location": bundle["location"],
        "fetched_at": bundle["fetched_at"],
        "cached": bundle["cached"],
        "source": bundle["sources"]["marine_forecast"],
        "errors": bundle["errors"],
        "marine": bundle["marine"],
        "hourly_24h": [
            {
                "time": h["time"],
                "wave_height_m": h.get("wave_height_m"),
                "wave_period_s": h.get("wave_period_s"),
                "sea_surface_temp_c": h.get("sea_surface_temp_c"),
            }
            for h in bundle.get("hourly_24h", [])
        ],
        "daily_7d": [
            {
                "date": d["date"],
                "wave_height_max_m": d.get("wave_height_max_m"),
                "wave_period_max_s": d.get("wave_period_max_s"),
            }
            for d in bundle.get("daily_7d", [])
        ],
        "safety": bundle["safety"],
    })


@weather_bp.route("/forecast", methods=["GET"])
def get_forecast():
    loc, force, err = _resolve_request_location()
    if err:
        return jsonify({"success": False, "error": err}), 400

    bundle = get_weather_bundle(loc, force_refresh=force)
    if not bundle.get("hourly_24h") and not bundle.get("daily_7d"):
        return jsonify({
            "success": False,
            "error": "Forecast data is temporarily unavailable from Open-Meteo.",
            "details": bundle.get("errors", []),
        }), 502

    return jsonify({
        "success": True,
        "location": bundle["location"],
        "fetched_at": bundle["fetched_at"],
        "cached": bundle["cached"],
        "sources": bundle["sources"],
        "errors": bundle["errors"],
        "hourly_24h": bundle["hourly_24h"],
        "daily_7d": bundle["daily_7d"],
    })


@weather_bp.route("/alerts", methods=["GET"])
def get_alerts():
    loc, force, err = _resolve_request_location()
    if err:
        return jsonify({"success": False, "error": err}), 400

    bundle = get_weather_bundle(loc, force_refresh=force)
    return jsonify({
        "success": True,
        "location": bundle["location"],
        "fetched_at": bundle["fetched_at"],
        "cached": bundle["cached"],
        "sources": bundle["sources"],
        "errors": bundle["errors"],
        "safety": bundle["safety"],
        "alerts": bundle["alerts"],
        "official_warning_sources": bundle["official_warning_sources"],
    })
