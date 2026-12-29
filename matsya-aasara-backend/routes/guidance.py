import json
import math
import os

from flask import Blueprint, g, jsonify, request

from database import SessionLocal
from models import DocumentChecklistProgress
from services.auth_service import require_auth

guidance_bp = Blueprint("guidance", __name__)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GUIDES_FILE = os.path.join(BASE_DIR, "data", "document_guides.json")
OFFICES_FILE = os.path.join(BASE_DIR, "data", "government_offices.json")


def _load_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def _haversine_km(lat1, lng1, lat2, lng2):
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 1)


def _parse_float(value):
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _decorate_office(office, user_lat=None, user_lng=None):
    item = dict(office)
    if user_lat is not None and user_lng is not None and item.get("lat") is not None and item.get("lng") is not None:
        item["distance_km"] = _haversine_km(user_lat, user_lng, item["lat"], item["lng"])
    else:
        item["distance_km"] = None

    if item.get("phone"):
        item["contact_display"] = item["phone"]
        item["dial_number"] = "".join(ch for ch in str(item["phone"]) if ch.isdigit() or ch == "+")
    else:
        item["contact_display"] = "Contact information unavailable – please verify with the department."
        item["dial_number"] = None

    lat = item.get("lat")
    lng = item.get("lng")
    if lat is not None and lng is not None:
        item["directions_url"] = (
            f"https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=%3B{lat}%2C{lng}"
        )
        item["google_maps_url"] = (
            f"https://www.google.com/maps/dir/?api=1&destination={lat},{lng}"
        )
    else:
        item["directions_url"] = None
        item["google_maps_url"] = None
    return item


@guidance_bp.route("/guides", methods=["GET"])
def list_guides():
    try:
        data = _load_json(GUIDES_FILE)
        return jsonify({"success": True, "data": data})
    except (FileNotFoundError, json.JSONDecodeError) as e:
        print("Load guides error:", str(e))
        return jsonify({"success": False, "error": "Document guides unavailable."}), 500


@guidance_bp.route("/guides/<problem_type>", methods=["GET"])
def get_guide(problem_type):
    try:
        guides_data = _load_json(GUIDES_FILE)
        guide = next(
            (g_item for g_item in guides_data.get("guides", []) if g_item["id"] == problem_type),
            None,
        )
        if not guide:
            return jsonify({"success": False, "error": "Problem guide not found."}), 404

        offices_data = _load_json(OFFICES_FILE)
        rec_types = set(guide.get("recommended_office_types", []))
        user_lat = _parse_float(request.args.get("lat"))
        user_lng = _parse_float(request.args.get("lng"))
        district = (request.args.get("district") or "").strip().lower()

        recommended = []
        for office in offices_data.get("offices", []):
            if rec_types and office.get("office_type") not in rec_types:
                continue
            if district and office.get("office_type") == "fisheries_district":
                if district not in str(office.get("district", "")).lower():
                    continue
            recommended.append(_decorate_office(office, user_lat, user_lng))

        if user_lat is not None and user_lng is not None:
            recommended.sort(key=lambda o: o["distance_km"] if o["distance_km"] is not None else 99999)

        return jsonify({
            "success": True,
            "guide": guide,
            "recommended_offices": recommended,
            "last_verified": guides_data.get("last_verified"),
        })
    except (FileNotFoundError, json.JSONDecodeError) as e:
        print("Get guide error:", str(e))
        return jsonify({"success": False, "error": "Could not load document guide."}), 500


@guidance_bp.route("/offices", methods=["GET"])
def list_offices():
    try:
        data = _load_json(OFFICES_FILE)
        offices = data.get("offices", [])

        district = (request.args.get("district") or "").strip().lower()
        department = (request.args.get("department") or "").strip().lower()
        office_type = (request.args.get("office_type") or "").strip().lower()
        problem_type = (request.args.get("problem_type") or "").strip().lower()
        search = (request.args.get("q") or "").strip().lower()
        user_lat = _parse_float(request.args.get("lat"))
        user_lng = _parse_float(request.args.get("lng"))

        allowed_types = None
        if problem_type:
            guides_data = _load_json(GUIDES_FILE)
            guide = next(
                (g_item for g_item in guides_data.get("guides", []) if g_item["id"] == problem_type),
                None,
            )
            if guide:
                allowed_types = set(guide.get("recommended_office_types", []))

        results = []
        for office in offices:
            if allowed_types is not None and office.get("office_type") not in allowed_types:
                continue
            if office_type and office.get("office_type", "").lower() != office_type:
                continue
            if district and district not in str(office.get("district", "")).lower():
                continue
            if department and department not in str(office.get("department", "")).lower():
                continue
            if search:
                haystack = " ".join([
                    str(office.get("name", "")),
                    str(office.get("name_te", "")),
                    str(office.get("district", "")),
                    str(office.get("mandal", "")),
                    str(office.get("address", "")),
                    str(office.get("department", "")),
                ]).lower()
                if search not in haystack:
                    continue
            results.append(_decorate_office(office, user_lat, user_lng))

        if user_lat is not None and user_lng is not None:
            results.sort(key=lambda o: o["distance_km"] if o["distance_km"] is not None else 99999)

        districts = sorted({o.get("district") for o in offices if o.get("district")})
        return jsonify({
            "success": True,
            "count": len(results),
            "last_verified": data.get("last_verified"),
            "location_disclaimer": data.get("location_disclaimer"),
            "districts": districts,
            "offices": results,
        })
    except (FileNotFoundError, json.JSONDecodeError) as e:
        print("List offices error:", str(e))
        return jsonify({"success": False, "error": "Government offices unavailable."}), 500


@guidance_bp.route("/checklist/<problem_type>", methods=["GET"])
@require_auth
def get_checklist_progress(problem_type):
    db = SessionLocal()
    try:
        rows = (
            db.query(DocumentChecklistProgress)
            .filter(
                DocumentChecklistProgress.user_id == g.current_user_id,
                DocumentChecklistProgress.problem_type == problem_type,
                DocumentChecklistProgress.collected.is_(True),
            )
            .all()
        )
        return jsonify({
            "success": True,
            "problem_type": problem_type,
            "collected_ids": [r.document_id for r in rows],
        })
    finally:
        db.close()


@guidance_bp.route("/checklist/<problem_type>", methods=["PUT"])
@require_auth
def save_checklist_progress(problem_type):
    data = request.get_json(silent=True) or {}
    collected_ids = data.get("collected_ids")
    if not isinstance(collected_ids, list):
        return jsonify({
            "success": False,
            "error": "collected_ids must be an array of document IDs.",
        }), 400

    clean_ids = {
        str(doc_id).strip()[:60]
        for doc_id in collected_ids
        if isinstance(doc_id, str) and doc_id.strip()
    }

    # Validate problem type exists
    guides_data = _load_json(GUIDES_FILE)
    guide = next(
        (g_item for g_item in guides_data.get("guides", []) if g_item["id"] == problem_type),
        None,
    )
    if not guide:
        return jsonify({"success": False, "error": "Unknown problem type."}), 404

    valid_doc_ids = {d["id"] for d in guide.get("documents", [])}
    clean_ids = clean_ids & valid_doc_ids

    db = SessionLocal()
    try:
        db.query(DocumentChecklistProgress).filter(
            DocumentChecklistProgress.user_id == g.current_user_id,
            DocumentChecklistProgress.problem_type == problem_type,
        ).delete(synchronize_session=False)

        for doc_id in sorted(clean_ids):
            db.add(
                DocumentChecklistProgress(
                    user_id=g.current_user_id,
                    problem_type=problem_type,
                    document_id=doc_id,
                    collected=True,
                )
            )
        db.commit()

        return jsonify({
            "success": True,
            "problem_type": problem_type,
            "collected_ids": sorted(clean_ids),
        })
    except Exception as e:
        db.rollback()
        print("Save checklist error:", str(e))
        return jsonify({"success": False, "error": "Could not save checklist progress."}), 500
    finally:
        db.close()
