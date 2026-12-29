from flask import Blueprint, jsonify, request
from services.ai_provider import get_providers_status
from services.knowledge_service import (
    evaluate_eligibility,
    get_scheme_by_id,
    get_schemes_kb,
    list_categories,
    search_schemes,
)

schemes_bp = Blueprint("schemes", __name__)


@schemes_bp.route("/categories", methods=["GET"])
def get_categories():
    return jsonify({
        "success": True,
        "categories": list_categories(),
    })


@schemes_bp.route("", methods=["GET"])
def list_schemes():
    category = request.args.get("category", "")
    department = request.args.get("department", "")
    government_level = request.args.get("government_level", "")
    query = request.args.get("q", "")

    kb = get_schemes_kb()
    schemes = search_schemes(
        category=category,
        department=department,
        government_level=government_level,
        query=query,
    )
    departments = sorted({s.get("department", "") for s in kb.get("schemes", []) if s.get("department")})
    gov_levels = sorted({s.get("government_level", "") for s in kb.get("schemes", []) if s.get("government_level")})

    return jsonify({
        "success": True,
        "count": len(schemes),
        "last_verified": kb.get("last_verified"),
        "disclaimer": kb.get("disclaimer"),
        "departments": departments,
        "government_levels": gov_levels,
        "schemes": schemes,
    })


@schemes_bp.route("/<scheme_id>", methods=["GET"])
def scheme_detail(scheme_id):
    scheme = get_scheme_by_id(scheme_id)
    if not scheme:
        return jsonify({"success": False, "error": "Scheme not found"}), 404
    return jsonify({"success": True, "scheme": scheme})


@schemes_bp.route("/<scheme_id>/eligibility", methods=["POST"])
def check_eligibility(scheme_id):
    facts = request.get_json(silent=True) or {}
    result = evaluate_eligibility(scheme_id, facts)
    if not result.get("found"):
        return jsonify({"success": False, "error": "Scheme not found"}), 404
    return jsonify({"success": True, "assessment": result})


@schemes_bp.route("/provider-status", methods=["GET"])
def provider_status():
    return jsonify({
        "success": True,
        "ai": get_providers_status(),
    })
