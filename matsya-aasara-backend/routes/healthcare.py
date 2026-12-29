import hmac
import json
import os
import re
from datetime import datetime, timezone

from flask import Blueprint, g, jsonify, request

from database import SessionLocal
from models import CareCall, CareDependent
from services.auth_service import require_auth
from services.care_questions import CHECKIN_QUESTIONS
from services.care_reporting import dashboard_totals, utc_iso
from services.omnidimension_service import OmniDimensionError, config_status, dispatch_checkin
from services.sms_service import send_sms

healthcare_bp = Blueprint("healthcare", __name__)
PHONE_RE = re.compile(r"^(?:\+91)?[6-9]\d{9}$")


def _valid_phone(value):
    return isinstance(value, str) and bool(PHONE_RE.fullmatch(re.sub(r"[\s()-]", "", value)))


def _dependent_json(d):
    return {
        "id": d.id, "full_name": d.full_name, "age": d.age, "details": d.details,
        "parent_phone": d.parent_phone, "address": d.address, "location_lat": d.location_lat,
        "location_lng": d.location_lng, "guardian_name": d.guardian_name,
        "guardian_phone": d.guardian_phone, "relationship": d.relationship or "child", "asha_phone": d.asha_phone,
        "schedule_frequency": d.schedule_frequency, "schedule_time": d.schedule_time,
        "language": d.language, "custom_questions": json.loads(d.custom_questions_json or "[]"),
        "consent_type": d.consent_type, "asha_sharing_authorized": d.asha_sharing_authorized,
        "schedule_status": d.schedule_status,
    }


def _owned(db, dependent_id):
    return db.query(CareDependent).filter_by(id=dependent_id, owner_user_id=g.current_user_id).first()


@healthcare_bp.route("/status", methods=["GET"])
def healthcare_status():
    """Report non-sensitive OmniDimension configuration flags."""
    return jsonify({"success": True, "omnidimension": config_status()})


@healthcare_bp.route("/dependents", methods=["GET", "POST"])
@require_auth
def dependents():
    db = SessionLocal()
    try:
        if request.method == "GET":
            rows = db.query(CareDependent).filter_by(owner_user_id=g.current_user_id).order_by(CareDependent.created_at.desc()).all()
            return jsonify({"success": True, "dependents": [_dependent_json(x) for x in rows]})
        data = request.get_json(silent=True) or {}
        required = ("full_name", "age", "parent_phone", "address", "guardian_name", "guardian_phone", "consent_type", "relationship")
        if any(not str(data.get(k, "")).strip() for k in required):
            return jsonify({"success": False, "error": "Complete all required fields and record consent."}), 400
        if not _valid_phone(data["parent_phone"]) or not _valid_phone(data["guardian_phone"]) or (data.get("asha_phone") and not _valid_phone(data["asha_phone"])):
            return jsonify({"success": False, "error": "Enter valid Indian mobile numbers."}), 400
        try:
            age = int(data["age"])
            lat = float(data["location_lat"]) if data.get("location_lat") is not None else None
            lng = float(data["location_lng"]) if data.get("location_lng") is not None else None
        except (ValueError, TypeError):
            return jsonify({"success": False, "error": "Age and map coordinates must be valid numbers."}), 400
        if age < 1 or age > 120 or ((lat is None) != (lng is None)) or (lat is not None and (not -90 <= lat <= 90 or not -180 <= lng <= 180)):
            return jsonify({"success": False, "error": "Age or location is outside the accepted range."}), 400
        frequency = data.get("schedule_frequency", "weekly")
        language = data.get("language", "Telugu")
        time_value = data.get("schedule_time", "09:00")
        if frequency not in ("daily", "weekly") or language not in ("Telugu", "English") or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", str(time_value)):
            return jsonify({"success": False, "error": "Choose a valid schedule and language."}), 400
        consent_type = data["consent_type"]
        if consent_type not in ("parent", "representative"):
            return jsonify({"success": False, "error": "Consent must be recorded from the parent or an authorized representative."}), 400
        if data.get("consent_acknowledged") is not True:
            return jsonify({"success": False, "error": "Confirm that the check-in and guardian sharing consent was explained and recorded."}), 400
        if data.get("asha_sharing_authorized") and not data.get("asha_phone"):
            return jsonify({"success": False, "error": "Add an ASHA worker contact before recording sharing authorization."}), 400
        custom = data.get("custom_questions", [])
        if not isinstance(custom, list) or len(custom) > 10 or any(not isinstance(q, str) or len(q.strip()) > 240 for q in custom):
            return jsonify({"success": False, "error": "Custom questions must be up to 10 short text questions."}), 400
        d = CareDependent(owner_user_id=g.current_user_id, full_name=data["full_name"].strip(), age=age,
            details=(data.get("details") or "").strip() or None, parent_phone=data["parent_phone"].strip(),
            address=data["address"].strip(), location_lat=lat, location_lng=lng,
            guardian_name=data["guardian_name"].strip(), guardian_phone=data["guardian_phone"].strip(),
            relationship=data["relationship"].strip()[:50],
            asha_phone=(data.get("asha_phone") or "").strip() or None,
            schedule_frequency=frequency, schedule_time=time_value, language=language,
            custom_questions_json=json.dumps([q.strip() for q in custom]), consent_type=consent_type,
            consent_recorded_at=datetime.now(timezone.utc),
            asha_sharing_authorized=bool(data.get("asha_sharing_authorized", False)))
        db.add(d); db.commit(); db.refresh(d)
        return jsonify({"success": True, "dependent": _dependent_json(d)}), 201
    except Exception:
        db.rollback()
        return jsonify({"success": False, "error": "Could not save the care profile."}), 500
    finally:
        db.close()


@healthcare_bp.route("/dependents/<int:dependent_id>", methods=["PATCH", "DELETE"])
@require_auth
def dependent_detail(dependent_id):
    db = SessionLocal()
    try:
        d = _owned(db, dependent_id)
        if not d:
            return jsonify({"success": False, "error": "Dependent not found."}), 404
        if request.method == "DELETE":
            db.query(CareCall).filter_by(dependent_id=d.id).delete()
            db.delete(d); db.commit()
            return jsonify({"success": True})
        data = request.get_json(silent=True) or {}
        status = data.get("schedule_status")
        if status not in ("active", "paused", "cancelled"):
            return jsonify({"success": False, "error": "Schedule status must be active, paused or cancelled."}), 400
        d.schedule_status = status
        db.commit()
        return jsonify({"success": True, "dependent": _dependent_json(d)})
    finally:
        db.close()


@healthcare_bp.route("/calls", methods=["GET"])
@require_auth
def calls():
    db = SessionLocal()
    try:
        rows = (db.query(CareCall).join(CareDependent).filter(CareDependent.owner_user_id == g.current_user_id)
                .order_by(CareCall.scheduled_for.desc()).limit(100).all())
        result = []
        for c in rows:
            d = db.query(CareDependent).filter_by(id=c.dependent_id).first()
            report = json.loads(c.report_json) if c.report_json else None
            result.append({"id": c.id, "dependent_id": c.dependent_id, "dependent_name": d.full_name,
                "scheduled_for": utc_iso(c.scheduled_for), "executed_at": utc_iso(c.executed_at),
                "created_at": utc_iso(c.created_at), "status": c.status, "provider": c.provider,
                "failure_reason": (report or {}).get("dispatch_error") or (report or {}).get("failure_reason"),
                "report": report})
        return jsonify({"success": True, "calls": result, "questions": CHECKIN_QUESTIONS,
                        "totals": dashboard_totals(db, g.current_user_id)})
    finally:
        db.close()


@healthcare_bp.route("/dependents/<int:dependent_id>/check-ins", methods=["POST"])
@require_auth
def dispatch_care_checkin(dependent_id):
    """Manually dispatch a check-in; disabled accounts only receive mock results."""
    db = SessionLocal()
    try:
        d = _owned(db, dependent_id)
        if not d:
            return jsonify({"success": False, "error": "Dependent not found."}), 404
        if d.schedule_status != "active" or not d.consent_recorded_at:
            return jsonify({"success": False, "error": "An active schedule and recorded consent are required."}), 409
        dispatch_key = request.headers.get("Idempotency-Key", "").strip()
        if not dispatch_key:
            return jsonify({"success": False, "error": "Idempotency-Key header is required."}), 400
        if len(dispatch_key) > 80:
            return jsonify({"success": False, "error": "Idempotency-Key is too long."}), 400
        existing = db.query(CareCall).filter_by(dispatch_key=dispatch_key).first()
        if existing:
            if existing.dependent_id != d.id:
                return jsonify({"success": False, "error": "Idempotency-Key was already used."}), 409
            return jsonify({"success": True, "call": {"id": existing.id, "status": existing.status, "provider": existing.provider}, "duplicate": True})

        now = datetime.now(timezone.utc)
        call = CareCall(dependent_id=d.id, dispatch_key=dispatch_key, scheduled_for=now,
                        status="dispatching", provider="omnidimension")
        db.add(call)
        try:
            db.commit()
        except Exception:
            db.rollback()
            existing = db.query(CareCall).filter_by(dispatch_key=dispatch_key).first()
            if existing and existing.dependent_id == d.id:
                return jsonify({"success": True, "call": {"id": existing.id, "status": existing.status, "provider": existing.provider}, "duplicate": True})
            raise
        db.refresh(call)
        try:
            call.executed_at = datetime.now(timezone.utc)
            db.commit()
            result = dispatch_checkin(d, call.id, CHECKIN_QUESTIONS + json.loads(d.custom_questions_json or "[]"))
            call.provider = result["provider"]
            call.status = result["status"]
            call.provider_call_id = result.get("provider_call_id")
            call.provider_request_id = result.get("provider_request_id")
            db.commit()
            return jsonify({"success": True, "call": {"id": call.id, "status": call.status,
                "provider": call.provider, "request_id": call.provider_request_id,
                "mock": result.get("mock", False)}}), 202
        except OmniDimensionError as exc:
            call.executed_at = call.executed_at or datetime.now(timezone.utc)
            call.status = "failed"
            call.provider = "omnidimension"
            call.report_json = json.dumps({"dispatch_error": str(exc)})
            db.commit()
            return jsonify({"success": False, "error": str(exc), "call_id": call.id}), 502
    finally:
        db.close()


@healthcare_bp.route("/webhooks/call-result", methods=["POST"])
def call_result_webhook():
    secret = os.getenv("OMNIDIM_WEBHOOK_TOKEN", "").strip()
    supplied = request.args.get("key", "")
    if not secret:
        return jsonify({"success": False, "error": "Call provider webhook is not configured."}), 503
    if not supplied or not hmac.compare_digest(supplied, secret):
        return jsonify({"success": False, "error": "Invalid webhook token."}), 401
    if request.content_length and request.content_length > 1_000_000:
        return jsonify({"success": False, "error": "Webhook payload is too large."}), 413
    data = request.get_json(silent=True) or {}
    provider_call_id = data.get("call_id")
    metadata = data.get("metadata")
    if not isinstance(provider_call_id, (int, str)) or not str(provider_call_id).strip() or not isinstance(metadata, dict):
        return jsonify({"success": False, "error": "Payload must include call_id and call metadata."}), 400
    call_report = data.get("call_report")
    if not isinstance(call_report, dict):
        return jsonify({"success": False, "error": "Payload call_report must be an object."}), 400
    care_call_id = metadata.get("care_call_id")
    try:
        care_call_id = int(care_call_id)
    except (ValueError, TypeError):
        return jsonify({"success": False, "error": "Payload metadata is missing care_call_id."}), 400
    db = SessionLocal()
    try:
        call = db.query(CareCall).filter_by(id=care_call_id).first()
        if not call:
            return jsonify({"success": False, "error": "Call not found."}), 404
        if call.provider != "omnidimension" or (call.provider_request_id and str(data.get("call_request_id")) != call.provider_request_id):
            return jsonify({"success": False, "error": "Webhook does not match the dispatched call."}), 409
        if call.provider_call_id:
            if call.provider_call_id == str(provider_call_id):
                return jsonify({"success": True, "duplicate": True})
            return jsonify({"success": False, "error": "Call already has a different provider call ID."}), 409
        status_map = {"completed": "completed", "no-answer": "no_answer", "busy": "failed",
                      "failed": "failed", "voicemail_detected": "no_answer", "canceled": "cancelled"}
        provider_status = data.get("call_status")
        if provider_status not in status_map:
            return jsonify({"success": False, "error": "Unsupported provider call_status."}), 400
        call.provider_call_id = str(provider_call_id)
        call.status = status_map[provider_status]
        report = {
            "provider_call_id": str(provider_call_id), "call_request_id": data.get("call_request_id"),
            "call_status": provider_status, "call_date": data.get("call_date"),
            "failure_reason": data.get("hangup_reason") or data.get("failure_code"),
            "summary": call_report.get("summary"),
            "extracted_variables": call_report.get("extracted_variables", {}),
            "full_conversation": call_report.get("full_conversation"),
            "interactions": call_report.get("interactions", []),
            "recording_url": call_report.get("recording_url"),
        }
        call.report_json = json.dumps(report)
        db.commit()
        dep = db.query(CareDependent).filter_by(id=call.dependent_id).first()
        summary = str(report.get("summary") or "No summary was supplied.")[:500]
        delivery = send_sms(dep.guardian_phone, f"Aasara AI check-in for {dep.full_name}: {provider_status}. {summary} Please follow up as needed.")
        report["guardian_notification"] = {"status": delivery.get("status"), "provider": delivery.get("provider")}
        call.report_json = json.dumps(report)
        db.commit()
        return jsonify({"success": True, "notification_status": delivery.get("status")})
    finally:
        db.close()
