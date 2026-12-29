import json
import os
import uuid
from datetime import datetime, timezone

from flask import Blueprint, g, jsonify, request
from sqlalchemy import or_

from database import SessionLocal
from models import Case, LocationPing, TrackingAccess, TrackingSession, User
from services.auth_service import require_auth

tracking_bp = Blueprint("tracking", __name__)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EMERGENCY_CONTACTS_FILE = os.path.join(BASE_DIR, "data", "emergency_contacts.json")

STALE_AFTER_SECONDS = 10 * 60  # 10 minutes without a GPS ping
CONSENT_TEXT_VERSION = "v1-2026-12"


def _utc_now():
    return datetime.now(timezone.utc)


def _ensure_utc(dt):
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _clean_str(val, max_len=200):
    if not isinstance(val, str):
        return None
    cleaned = val.strip()
    return cleaned[:max_len] if cleaned else None


def _parse_float_range(value, min_val, max_val):
    if value is None or value == "":
        return None, None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None, "must be a valid number"
    if num < min_val or num > max_val:
        return None, f"must be between {min_val} and {max_val}"
    return num, None


def _compute_tracking_status(session: TrackingSession):
    if session.status == "missing_reported":
        return "missing_reported"
    if not session.is_active or session.status == "stopped":
        return "stopped"
    last_ping = _ensure_utc(session.last_ping_at)
    if last_ping is None:
        return "awaiting_first_location"
    age_seconds = (_utc_now() - last_ping).total_seconds()
    if age_seconds > STALE_AFTER_SECONDS:
        return "stale_no_recent_update"
    return "active_sharing"


def _ping_to_dict(ping: LocationPing | None):
    if not ping:
        return None
    return {
        "id": ping.id,
        "lat": ping.lat,
        "lng": ping.lng,
        "accuracy_m": ping.accuracy_m,
        "heading": ping.heading,
        "speed_mps": ping.speed_mps,
        "battery_pct": ping.battery_pct,
        "source": ping.source,
        "recorded_at": _ensure_utc(ping.recorded_at).isoformat() if ping.recorded_at else None,
        "received_at": _ensure_utc(ping.received_at).isoformat() if ping.received_at else None,
    }


def _session_to_dict(db, session: TrackingSession, is_owner: bool, include_history: bool = False):
    last_ping = (
        db.query(LocationPing)
        .filter(LocationPing.session_id == session.id)
        .order_by(LocationPing.recorded_at.desc(), LocationPing.id.desc())
        .first()
    )
    ping_count = (
        db.query(LocationPing)
        .filter(LocationPing.session_id == session.id)
        .count()
    )
    fisherman = db.query(User).filter(User.id == session.fisherman_user_id).first()
    linked_case = (
        db.query(Case).filter(Case.id == session.case_id).first()
        if session.case_id
        else None
    )

    data = {
        "id": session.id,
        "share_code": session.share_code,
        "is_owner": is_owner,
        "fisherman_user_id": session.fisherman_user_id,
        "fisherman_name": fisherman.name if fisherman else "Unknown",
        "fisherman_phone": fisherman.phone if fisherman else None,
        "fisherman_village": fisherman.village if fisherman else None,
        "fisherman_district": fisherman.district if fisherman else None,
        "emergency_contact_name": fisherman.emergency_contact_name if fisherman else None,
        "emergency_contact_phone": fisherman.emergency_contact_phone if fisherman else None,
        "label": session.label,
        "boat_name": session.boat_name,
        "boat_registration": session.boat_registration,
        "fishing_area": session.fishing_area,
        "device_note": session.device_note,
        "consent_given": bool(session.consent_given),
        "consent_text_version": session.consent_text_version,
        "consent_timestamp": _ensure_utc(session.consent_timestamp).isoformat()
        if session.consent_timestamp
        else None,
        "is_active": bool(session.is_active),
        "status": session.status,
        "tracking_status": _compute_tracking_status(session),
        "last_ping_at": _ensure_utc(session.last_ping_at).isoformat()
        if session.last_ping_at
        else None,
        "stopped_at": _ensure_utc(session.stopped_at).isoformat()
        if session.stopped_at
        else None,
        "created_at": _ensure_utc(session.created_at).isoformat()
        if session.created_at
        else None,
        "last_ping": _ping_to_dict(last_ping),
        "ping_count": ping_count,
        "linked_case_reference": linked_case.case_reference if linked_case else None,
        "honest_notice": (
            "Location updates only arrive while the fisherman's phone is powered on, "
            "has mobile/internet coverage, and browser location permission stays enabled."
        ),
    }

    if is_owner:
        grants = (
            db.query(TrackingAccess)
            .filter(TrackingAccess.session_id == session.id)
            .all()
        )
        viewers = []
        for grant in grants:
            viewer = db.query(User).filter(User.id == grant.viewer_user_id).first()
            if viewer:
                viewers.append({
                    "user_id": viewer.id,
                    "name": viewer.name,
                    "username": viewer.username,
                    "phone": viewer.phone,
                    "granted_at": _ensure_utc(grant.created_at).isoformat()
                    if grant.created_at
                    else None,
                })
        data["authorized_viewers"] = viewers

    if include_history:
        pings = (
            db.query(LocationPing)
            .filter(LocationPing.session_id == session.id)
            .order_by(LocationPing.recorded_at.desc(), LocationPing.id.desc())
            .limit(200)
            .all()
        )
        data["history"] = [_ping_to_dict(p) for p in pings]

    return data


def _user_can_view(db, session: TrackingSession, user_id: int) -> tuple[bool, bool]:
    if session.fisherman_user_id == user_id:
        return True, True
    grant = (
        db.query(TrackingAccess)
        .filter(
            TrackingAccess.session_id == session.id,
            TrackingAccess.viewer_user_id == user_id,
        )
        .first()
    )
    return (grant is not None), False


@tracking_bp.route("/emergency-contacts", methods=["GET"])
def get_emergency_contacts():
    """Public endpoint so families can always view verified emergency numbers without login."""
    try:
        with open(EMERGENCY_CONTACTS_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        return jsonify({"success": True, "data": data})
    except (FileNotFoundError, json.JSONDecodeError) as e:
        print("Emergency contacts load error:", str(e))
        return jsonify({
            "success": False,
            "error": "Emergency contacts data is currently unavailable.",
        }), 500


@tracking_bp.route("/sessions", methods=["POST"])
@require_auth
def create_session():
    data = request.get_json(silent=True) or {}

    if data.get("consent_given") is not True:
        return jsonify({
            "success": False,
            "error": "Explicit location sharing consent is required before starting a session.",
        }), 400

    lat, lat_err = _parse_float_range(data.get("lat"), -90, 90)
    lng, lng_err = _parse_float_range(data.get("lng"), -180, 180)
    if lat_err or lng_err:
        return jsonify({
            "success": False,
            "error": f"Invalid initial coordinates: lat {lat_err or 'ok'}, lng {lng_err or 'ok'}",
        }), 400

    accuracy_m, acc_err = _parse_float_range(data.get("accuracy_m"), 0, 50000)
    if acc_err:
        return jsonify({"success": False, "error": f"Invalid accuracy_m: {acc_err}"}), 400

    db = SessionLocal()
    try:
        now = _utc_now()
        share_code = "TRK-" + uuid.uuid4().hex[:6].upper()
        session = TrackingSession(
            share_code=share_code,
            fisherman_user_id=g.current_user_id,
            label=_clean_str(data.get("label"), 120) or "Fishing Trip",
            boat_name=_clean_str(data.get("boat_name"), 100),
            boat_registration=_clean_str(data.get("boat_registration"), 100),
            fishing_area=_clean_str(data.get("fishing_area"), 200),
            device_note=_clean_str(data.get("device_note"), 200),
            consent_given=True,
            consent_text_version=CONSENT_TEXT_VERSION,
            consent_timestamp=now,
            is_active=True,
            status="active",
            last_ping_at=now if (lat is not None and lng is not None) else None,
        )
        db.add(session)
        db.flush()

        if lat is not None and lng is not None:
            ping = LocationPing(
                session_id=session.id,
                lat=lat,
                lng=lng,
                accuracy_m=accuracy_m,
                source=_clean_str(data.get("source"), 40) or "gps_browser",
                recorded_at=now,
            )
            db.add(ping)

        db.commit()
        db.refresh(session)

        return jsonify({
            "success": True,
            "message": "Consent-based location sharing enabled.",
            "session": _session_to_dict(db, session, is_owner=True, include_history=True),
        }), 201

    except Exception as e:
        db.rollback()
        print("Create tracking session error:", str(e))
        return jsonify({
            "success": False,
            "error": "Could not start location sharing session.",
        }), 500
    finally:
        db.close()


@tracking_bp.route("/sessions", methods=["GET"])
@require_auth
def list_sessions():
    db = SessionLocal()
    try:
        owned_rows = (
            db.query(TrackingSession)
            .filter(TrackingSession.fisherman_user_id == g.current_user_id)
            .order_by(TrackingSession.created_at.desc(), TrackingSession.id.desc())
            .all()
        )
        granted_session_ids = [
            row.session_id
            for row in db.query(TrackingAccess)
            .filter(TrackingAccess.viewer_user_id == g.current_user_id)
            .all()
        ]
        shared_rows = []
        if granted_session_ids:
            shared_rows = (
                db.query(TrackingSession)
                .filter(TrackingSession.id.in_(granted_session_ids))
                .order_by(TrackingSession.last_ping_at.desc(), TrackingSession.id.desc())
                .all()
            )

        return jsonify({
            "success": True,
            "owned": [
                _session_to_dict(db, s, is_owner=True, include_history=False)
                for s in owned_rows
            ],
            "shared_with_me": [
                _session_to_dict(db, s, is_owner=False, include_history=False)
                for s in shared_rows
            ],
        })
    finally:
        db.close()


@tracking_bp.route("/sessions/<int:session_id>", methods=["GET"])
@require_auth
def get_session(session_id):
    db = SessionLocal()
    try:
        session = (
            db.query(TrackingSession)
            .filter(TrackingSession.id == session_id)
            .first()
        )
        if not session:
            return jsonify({"success": False, "error": "Tracking session not found."}), 404

        allowed, is_owner = _user_can_view(db, session, g.current_user_id)
        if not allowed:
            return jsonify({
                "success": False,
                "error": "You are not authorized to view this location session.",
            }), 403

        return jsonify({
            "success": True,
            "session": _session_to_dict(db, session, is_owner=is_owner, include_history=True),
        })
    finally:
        db.close()


@tracking_bp.route("/sessions/<int:session_id>/ping", methods=["POST"])
@require_auth
def add_ping(session_id):
    data = request.get_json(silent=True) or {}

    lat, lat_err = _parse_float_range(data.get("lat"), -90, 90)
    lng, lng_err = _parse_float_range(data.get("lng"), -180, 180)
    if lat is None or lng is None or lat_err or lng_err:
        return jsonify({
            "success": False,
            "error": "Valid latitude (-90 to 90) and longitude (-180 to 180) are required.",
        }), 400

    accuracy_m, acc_err = _parse_float_range(data.get("accuracy_m"), 0, 50000)
    heading, hdg_err = _parse_float_range(data.get("heading"), 0, 360)
    speed_mps, spd_err = _parse_float_range(data.get("speed_mps"), 0, 200)
    if acc_err or hdg_err or spd_err:
        return jsonify({
            "success": False,
            "error": "Invalid optional GPS metadata value.",
        }), 400

    battery_pct = None
    if data.get("battery_pct") is not None:
        try:
            battery_pct = int(data["battery_pct"])
            if battery_pct < 0 or battery_pct > 100:
                raise ValueError()
        except (TypeError, ValueError):
            return jsonify({
                "success": False,
                "error": "battery_pct must be between 0 and 100.",
            }), 400

    recorded_at = _utc_now()
    if data.get("recorded_at"):
        try:
            parsed = datetime.fromisoformat(str(data["recorded_at"]).replace("Z", "+00:00"))
            recorded_at = _ensure_utc(parsed)
        except (TypeError, ValueError):
            recorded_at = _utc_now()

    db = SessionLocal()
    try:
        session = (
            db.query(TrackingSession)
            .filter(TrackingSession.id == session_id)
            .first()
        )
        if not session:
            return jsonify({"success": False, "error": "Tracking session not found."}), 404

        if session.fisherman_user_id != g.current_user_id:
            return jsonify({
                "success": False,
                "error": "Only the fisherman who owns this session can send location updates.",
            }), 403

        if not session.is_active:
            return jsonify({
                "success": False,
                "error": "Location sharing is stopped for this session.",
            }), 409

        ping = LocationPing(
            session_id=session.id,
            lat=lat,
            lng=lng,
            accuracy_m=accuracy_m,
            heading=heading,
            speed_mps=speed_mps,
            battery_pct=battery_pct,
            source=_clean_str(data.get("source"), 40) or "gps_browser",
            recorded_at=recorded_at,
        )
        db.add(ping)
        session.last_ping_at = recorded_at

        if session.case_id:
            linked_case = db.query(Case).filter(Case.id == session.case_id).first()
            if linked_case:
                linked_case.last_known_lat = lat
                linked_case.last_known_lng = lng
                linked_case.last_known_location_time = recorded_at

        db.commit()
        db.refresh(ping)

        return jsonify({
            "success": True,
            "ping": _ping_to_dict(ping),
            "last_ping_at": _ensure_utc(session.last_ping_at).isoformat(),
            "tracking_status": _compute_tracking_status(session),
        }), 201

    except Exception as e:
        db.rollback()
        print("Add ping error:", str(e))
        return jsonify({"success": False, "error": "Could not save location update."}), 500
    finally:
        db.close()


@tracking_bp.route("/sessions/<int:session_id>/stop", methods=["POST"])
@require_auth
def stop_session(session_id):
    db = SessionLocal()
    try:
        session = (
            db.query(TrackingSession)
            .filter(TrackingSession.id == session_id)
            .first()
        )
        if not session:
            return jsonify({"success": False, "error": "Tracking session not found."}), 404

        if session.fisherman_user_id != g.current_user_id:
            return jsonify({
                "success": False,
                "error": "Only the fisherman who owns this session can stop sharing.",
            }), 403

        session.is_active = False
        if session.status != "missing_reported":
            session.status = "stopped"
        session.stopped_at = _utc_now()
        db.commit()
        db.refresh(session)

        return jsonify({
            "success": True,
            "message": "Location sharing stopped.",
            "session": _session_to_dict(db, session, is_owner=True, include_history=False),
        })
    finally:
        db.close()


@tracking_bp.route("/sessions/<int:session_id>/authorize", methods=["POST"])
@require_auth
def authorize_viewer(session_id):
    data = request.get_json(silent=True) or {}
    identifier = _clean_str(data.get("identifier"), 60)
    if not identifier:
        return jsonify({
            "success": False,
            "error": "Enter the family member's registered phone number or username.",
        }), 400

    db = SessionLocal()
    try:
        session = (
            db.query(TrackingSession)
            .filter(TrackingSession.id == session_id)
            .first()
        )
        if not session:
            return jsonify({"success": False, "error": "Tracking session not found."}), 404

        if session.fisherman_user_id != g.current_user_id:
            return jsonify({
                "success": False,
                "error": "Only the session owner can authorize family viewers.",
            }), 403

        viewer = (
            db.query(User)
            .filter(
                or_(
                    User.phone == identifier,
                    User.username == identifier.lower(),
                )
            )
            .first()
        )
        if not viewer:
            return jsonify({
                "success": False,
                "error": "No registered family account found with that phone number or username.",
            }), 404

        if viewer.id == g.current_user_id:
            return jsonify({
                "success": False,
                "error": "You already own this tracking session.",
            }), 400

        existing = (
            db.query(TrackingAccess)
            .filter(
                TrackingAccess.session_id == session.id,
                TrackingAccess.viewer_user_id == viewer.id,
            )
            .first()
        )
        if existing:
            return jsonify({
                "success": False,
                "error": "This family member is already authorized to view this session.",
            }), 409

        grant = TrackingAccess(
            session_id=session.id,
            viewer_user_id=viewer.id,
            granted_by_user_id=g.current_user_id,
        )
        db.add(grant)
        db.commit()

        return jsonify({
            "success": True,
            "message": f"{viewer.name} can now view your shared location for this session.",
            "session": _session_to_dict(db, session, is_owner=True, include_history=False),
        }), 201

    except Exception as e:
        db.rollback()
        print("Authorize viewer error:", str(e))
        return jsonify({"success": False, "error": "Could not grant viewer access."}), 500
    finally:
        db.close()


@tracking_bp.route("/sessions/<int:session_id>/authorize/<int:viewer_user_id>", methods=["DELETE"])
@require_auth
def revoke_viewer(session_id, viewer_user_id):
    db = SessionLocal()
    try:
        session = (
            db.query(TrackingSession)
            .filter(TrackingSession.id == session_id)
            .first()
        )
        if not session:
            return jsonify({"success": False, "error": "Tracking session not found."}), 404

        if session.fisherman_user_id != g.current_user_id:
            return jsonify({
                "success": False,
                "error": "Only the session owner can revoke viewer access.",
            }), 403

        grant = (
            db.query(TrackingAccess)
            .filter(
                TrackingAccess.session_id == session.id,
                TrackingAccess.viewer_user_id == viewer_user_id,
            )
            .first()
        )
        if not grant:
            return jsonify({"success": False, "error": "Viewer access record not found."}), 404

        db.delete(grant)
        db.commit()

        return jsonify({
            "success": True,
            "message": "Viewer access revoked.",
            "session": _session_to_dict(db, session, is_owner=True, include_history=False),
        })
    finally:
        db.close()


@tracking_bp.route("/sessions/<int:session_id>/report-missing", methods=["POST"])
@require_auth
def report_missing_from_session(session_id):
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        session = (
            db.query(TrackingSession)
            .filter(TrackingSession.id == session_id)
            .first()
        )
        if not session:
            return jsonify({"success": False, "error": "Tracking session not found."}), 404

        allowed, _ = _user_can_view(db, session, g.current_user_id)
        if not allowed:
            return jsonify({
                "success": False,
                "error": "You are not authorized to report on this tracking session.",
            }), 403

        if session.case_id:
            existing_case = db.query(Case).filter(Case.id == session.case_id).first()
            if existing_case:
                return jsonify({
                    "success": True,
                    "message": "A missing-fisherman report is already linked to this session.",
                    "case_reference": existing_case.case_reference,
                })

        fisherman = db.query(User).filter(User.id == session.fisherman_user_id).first()
        last_ping = (
            db.query(LocationPing)
            .filter(LocationPing.session_id == session.id)
            .order_by(LocationPing.recorded_at.desc(), LocationPing.id.desc())
            .first()
        )

        reference = (
            "MA-"
            + datetime.now().strftime("%Y%m%d")
            + "-"
            + uuid.uuid4().hex[:6].upper()
        )

        location_text = (
            session.fishing_area
            or (f"{last_ping.lat:.5f}, {last_ping.lng:.5f}" if last_ping else None)
            or (fisherman.district if fisherman else None)
            or "Unspecified coastal location"
        )
        extra_note = _clean_str(data.get("description"), 1000)
        desc_parts = [
            f"Missing fisherman report initiated from tracking session {session.share_code}."
        ]
        if last_ping:
            desc_parts.append(
                f"Last recorded GPS: {last_ping.lat:.5f}, {last_ping.lng:.5f} "
                f"at {_ensure_utc(last_ping.recorded_at).isoformat()}."
            )
        else:
            desc_parts.append("No GPS location pings were recorded in this session.")
        if extra_note:
            desc_parts.append(extra_note)

        new_case = Case(
            case_reference=reference,
            user_id=g.current_user_id,
            fisherman_name=fisherman.name if fisherman else "Unknown Fisherman",
            fisherman_phone=fisherman.phone if fisherman else None,
            boat_name=session.boat_name,
            boat_registration=session.boat_registration,
            fishing_area=session.fishing_area,
            departure_time=_clean_str(data.get("departure_time"), 50)
            or (_ensure_utc(session.created_at).isoformat() if session.created_at else None),
            emergency_contact_name=_clean_str(data.get("emergency_contact_name"), 100)
            or (fisherman.emergency_contact_name if fisherman else None),
            emergency_contact_phone=_clean_str(data.get("emergency_contact_phone"), 20)
            or (fisherman.emergency_contact_phone if fisherman else None),
            last_known_lat=last_ping.lat if last_ping else None,
            last_known_lng=last_ping.lng if last_ping else None,
            last_known_location_time=last_ping.recorded_at if last_ping else None,
            incident_type="missing_fisherman",
            description=" ".join(desc_parts),
            incident_date=datetime.now().strftime("%Y-%m-%d"),
            location=location_text,
            status="Action needed",
        )
        db.add(new_case)
        db.flush()

        session.case_id = new_case.id
        session.status = "missing_reported"
        db.commit()
        db.refresh(new_case)

        return jsonify({
            "success": True,
            "message": (
                "Missing fisherman report recorded in Matsya Aasara. "
                "Please also call Coast Guard (1554), Coastal Security (1093), or 112 immediately — "
                "this app has NOT automatically contacted emergency services."
            ),
            "case_reference": new_case.case_reference,
            "emergency_services_contacted": False,
        }), 201

    except Exception as e:
        db.rollback()
        print("Report missing error:", str(e))
        return jsonify({
            "success": False,
            "error": "Could not create missing fisherman report.",
        }), 500
    finally:
        db.close()
