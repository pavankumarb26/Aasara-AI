import os
from datetime import date

from flask import Blueprint, jsonify, request

from database import SessionLocal
from models import MarketPriceRecord
from services.market_service import (
    convert_quantity_to_kg,
    get_provider_status,
    load_market_config,
    normalize_species,
    query_prices,
    record_to_dict,
    sync_data_gov_in,
    upsert_price_records,
)

market_prices_bp = Blueprint("market_prices", __name__)


def _parse_float(value):
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


@market_prices_bp.route("/sources", methods=["GET"])
def sources():
    return jsonify({"success": True, **get_provider_status()})


@market_prices_bp.route("/", methods=["GET"])
def list_prices():
    state = (request.args.get("state") or "Andhra Pradesh").strip()
    force_refresh = str(request.args.get("refresh", "")).lower() in {"1", "true", "yes"}

    sync_info = sync_data_gov_in(state=state, force=force_refresh)

    filters = {
        "state": request.args.get("state"),
        "district": request.args.get("district"),
        "market": request.args.get("market"),
        "fish": request.args.get("fish") or request.args.get("q"),
        "date": request.args.get("date"),
        "price_type": request.args.get("price_type"),
        "min_price": _parse_float(request.args.get("min_price")),
        "max_price": _parse_float(request.args.get("max_price")),
        "lat": _parse_float(request.args.get("lat")),
        "lng": _parse_float(request.args.get("lng")),
    }
    records = query_prices(filters)
    status = get_provider_status()

    return jsonify({
        "success": True,
        "count": len(records),
        "records": records,
        "sync": sync_info,
        "provider_status": status,
        "message": (
            None
            if records
            else "Price data currently unavailable. No verified market price records match the selected filters."
        ),
        "disclaimer": (
            "Reported prices are informational references only. Actual auction/selling prices depend on "
            "freshness, size, catch volume, buyer demand, and transport costs. Matsya Aasara does not sell fish or guarantee buyers."
        ),
    })


@market_prices_bp.route("/fish", methods=["GET"])
def list_fish():
    cfg = load_market_config()
    db = SessionLocal()
    try:
        rows = db.query(MarketPriceRecord).all()
        counts = {}
        for r in rows:
            counts[r.species_key] = counts.get(r.species_key, 0) + 1

        species_list = [
            {
                "key": s["key"],
                "name": s["name"],
                "name_te": s.get("name_te"),
                "category": s.get("category", "fish"),
                "record_count": counts.get(s["key"], 0),
            }
            for s in cfg.get("species", [])
        ]
        filter_key = request.args.get("fish")
        records = query_prices({"fish": filter_key}) if filter_key else []
        return jsonify({
            "success": True,
            "species": species_list,
            "records": records,
        })
    finally:
        db.close()


@market_prices_bp.route("/markets", methods=["GET"])
def list_markets():
    cfg = load_market_config()
    db = SessionLocal()
    try:
        rows = db.query(MarketPriceRecord).all()
        seen = {}
        for r in rows:
            k = (r.market.lower(), r.district.lower())
            if k not in seen:
                seen[k] = {
                    "market": r.market,
                    "district": r.district,
                    "state": r.state,
                    "lat": r.market_lat,
                    "lng": r.market_lng,
                    "record_count": 0,
                    "latest_date": r.price_date,
                }
            seen[k]["record_count"] += 1
            if r.price_date > seen[k]["latest_date"]:
                seen[k]["latest_date"] = r.price_date

        markets = sorted(seen.values(), key=lambda m: (m["district"], m["market"]))
        return jsonify({
            "success": True,
            "count": len(markets),
            "markets": markets,
            "reference_markets": cfg.get("reference_markets", []),
            "note": (
                "Opening hours are not verified here — please confirm market auction timings locally."
            ),
        })
    finally:
        db.close()


@market_prices_bp.route("/compare", methods=["GET"])
def compare_prices():
    fish = (request.args.get("fish") or "").strip()
    if not fish:
        return jsonify({"success": False, "error": "Please specify a fish species to compare."}), 400

    sp = normalize_species(fish)
    records = query_prices({
        "fish": sp["key"],
        "state": request.args.get("state"),
        "district": request.args.get("district"),
    })

    # Group by market using the latest record per market with compatible INR/kg unit
    by_market = {}
    for rec in records:
        if rec["price_unit"] != "INR/kg" or rec["reported_price"] is None:
            continue
        key = (rec["market"].lower(), rec["district"].lower())
        if key not in by_market or rec["price_date"] > by_market[key]["price_date"]:
            by_market[key] = rec

    comparable = list(by_market.values())
    if len(comparable) >= 2:
        dates = []
        for c in comparable:
            try:
                dates.append(date.fromisoformat(c["price_date"]))
            except ValueError:
                pass
        date_span_days = (max(dates) - min(dates)).days if len(dates) >= 2 else 0
        if date_span_days > 7:
            # Keep only records within 7 days of the newest record
            newest = max(dates)
            comparable = [
                c for c in comparable
                if (newest - date.fromisoformat(c["price_date"])).days <= 7
            ]
    else:
        date_span_days = 0

    comparable.sort(key=lambda r: r["reported_price"], reverse=True)

    highest = comparable[0] if comparable else None
    lowest = comparable[-1] if comparable else None
    diff = (
        round(highest["reported_price"] - lowest["reported_price"], 2)
        if highest and lowest and len(comparable) >= 2
        else None
    )

    return jsonify({
        "success": True,
        "species": sp,
        "unit": "INR/kg",
        "comparable_count": len(comparable),
        "markets": comparable,
        "highest": highest,
        "lowest": lowest,
        "price_difference": diff,
        "date_span_days": date_span_days,
        "disclaimer": (
            "Do not choose a market solely by highest reported price. Transport costs, freshness, "
            "catch quantity, demand, and local auction conditions can change your actual selling price."
        ),
    })


@market_prices_bp.route("/history", methods=["GET"])
def price_history():
    fish = (request.args.get("fish") or "").strip()
    if not fish:
        return jsonify({"success": False, "error": "Fish species is required."}), 400
    market = request.args.get("market")
    records = query_prices({"fish": fish, "market": market})
    records.sort(key=lambda r: r["price_date"])
    return jsonify({
        "success": True,
        "count": len(records),
        "points": [
            {
                "date": r["price_date"],
                "market": r["market"],
                "district": r["district"],
                "reported_price": r["reported_price"],
                "min_price": r["min_price"],
                "max_price": r["max_price"],
                "price_unit": r["price_unit"],
                "source_name": r["source_name"],
            }
            for r in records
        ],
    })


@market_prices_bp.route("/estimate", methods=["POST"])
def estimate_value():
    data = request.get_json(silent=True) or {}
    fish = str(data.get("fish") or "").strip()
    unit = str(data.get("unit") or "kg").strip()
    qty_raw = _parse_float(data.get("quantity"))

    if not fish:
        return jsonify({"success": False, "error": "Fish species is required."}), 400
    if qty_raw is None or qty_raw <= 0:
        return jsonify({"success": False, "error": "Quantity must be a positive number."}), 400

    qty_kg, unit_err = convert_quantity_to_kg(qty_raw, unit)
    if unit_err:
        return jsonify({"success": False, "error": unit_err}), 400

    user_lat = _parse_float(data.get("lat"))
    user_lng = _parse_float(data.get("lng"))
    max_dist_km = _parse_float(data.get("max_distance_km"))
    district = data.get("district") or None

    records = query_prices({
        "fish": fish,
        "district": district,
        "lat": user_lat,
        "lng": user_lng,
    })

    # Deduplicate to latest INR/kg record per market
    latest_by_market = {}
    for rec in records:
        if rec["price_unit"] != "INR/kg" or rec["reported_price"] is None:
            continue
        if max_dist_km is not None and rec["distance_km"] is not None and rec["distance_km"] > max_dist_km:
            continue
        k = (rec["market"].lower(), rec["district"].lower())
        if k not in latest_by_market or rec["price_date"] > latest_by_market[k]["price_date"]:
            latest_by_market[k] = rec

    estimates = []
    for rec in latest_by_market.values():
        gross = round(qty_kg * rec["reported_price"], 2)
        estimates.append({
            "market": rec["market"],
            "district": rec["district"],
            "distance_km": rec["distance_km"],
            "reported_price_per_kg": rec["reported_price"],
            "price_unit": rec["price_unit"],
            "estimated_gross_value_inr": gross,
            "price_date": rec["price_date"],
            "freshness": rec["freshness"],
            "source_name": rec["source_name"],
            "price_type": rec["price_type"],
        })

    estimates.sort(key=lambda e: e["estimated_gross_value_inr"], reverse=True)
    return jsonify({
        "success": True,
        "species": normalize_species(fish),
        "input_quantity": qty_raw,
        "input_unit": unit,
        "quantity_kg": round(qty_kg, 3),
        "count": len(estimates),
        "estimates": estimates,
        "message": (
            None
            if estimates
            else "No verified INR/kg price records are available for this fish species to calculate an estimate."
        ),
        "disclaimer": (
            "ESTIMATE ONLY — gross value (quantity × reported price) is NOT a guaranteed sale amount. "
            "Actual auction prices, transport expenses, freshness, and demand affect final earnings. "
            "Matsya Aasara cannot sell fish, contact buyers, or guarantee a buyer."
        ),
    })


@market_prices_bp.route("/import", methods=["POST"])
def import_verified_records():
    """Protected endpoint for importing verified dated market price records via X-Import-Key."""
    configured_key = os.getenv("MARKET_IMPORT_KEY", "").strip()
    if not configured_key:
        return jsonify({
            "success": False,
            "error": "MARKET_IMPORT_KEY is not configured on the server.",
        }), 403

    provided_key = (request.headers.get("X-Import-Key") or "").strip()
    if provided_key != configured_key:
        return jsonify({"success": False, "error": "Invalid import authorization key."}), 401

    data = request.get_json(silent=True) or {}
    records = data.get("records")
    if not isinstance(records, list) or not records:
        return jsonify({"success": False, "error": "records must be a non-empty array."}), 400

    try:
        result = upsert_price_records(records)
        return jsonify({"success": True, **result}), 201
    except Exception as e:
        print("Market import error:", str(e))
        return jsonify({"success": False, "error": "Could not import market price records."}), 500
