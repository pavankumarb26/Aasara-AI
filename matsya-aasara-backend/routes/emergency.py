import json
import os
import re
import uuid
from datetime import datetime, timezone

from flask import Blueprint, g, jsonify, request
from sqlalchemy.exc import IntegrityError

from database import SessionLocal
from models import (
    FamilyEmergencyContact,
    LocationPing,
    SosAlert,
    SosNotification,
    TrackingAccess,
    TrackingSession,
    User,
)
from services.auth_service import require_auth
from services.sms_service import (
    get_sms_provider_info,
    normalize_phone_e164,
    phone_match_key,
    send_sms,
)

emergency_bp = Blueprint("emergency", __name__)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HELPLINES_FILE = os.path.join(BASE_DIR, "data", "emergency_contacts.json")
INSTRUCTIONS_FILE = os.path.join(BASE_DIR, "data", "emergency_instructions.json")

EMERGENCY_TYPES = {
    "boat_accident": "Boat accident",
    "cyclone_weather": "Cyclone or severe weather",
    "engine_failure": "Boat engine failure",
    "flooding": "Flooding or water entering the boat",
    "medical_emergency": "Medical emergency",
    "stranded_at_sea": "Fisherman stranded at sea",
    "other": "Other emergency",
}

PHONE_DIGITS_RE = re.compile(r"^\+?[0-9\s\-]{8,16}$")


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


def _valid_phone(raw):
    if not isinstance(raw, str):
        return False
    stripped = raw.strip()
    if not PHONE_DIGITS_RE.match(stripped):
        return False
    digits = "".join(ch for ch in stripped if ch.isdigit())
    return 10 <= len(digits) <= 15


def _parse_coord(val, min_v, max_v):
    if val is None or val == "":
        return None, None
    try:
        n = float(val)
    except (TypeError, ValueError):
        return None, "invalid number"
    if n < min_v or n > max_v:
        return None, f"must be between {min_v} and {max_v}"
    return n, None


def _contact_to_dict(c: FamilyEmergencyContact):
    return {
        "id": c.id,
        "name": c.name,
        "phone": c.phone,
        "relationship": c.relationship_label,
        "is_primary": bool(c.is_primary),
        "created_at": _ensure_utc(c.created_at).isoformat() if c.created_at else None,
        "updated_at": _ensure_utc(c.updated_at).isoformat() if c.updated_at else None,
    }


def _notif_to_dict(n: SosNotification):
    return {
        "id": n.id,
        "sos_alert_id": n.sos_alert_id,
        "contact_id": n.contact_id,
        "recipient_name": n.recipient_name,
        "recipient_phone": n.recipient_phone,
        "notification_kind": n.notification_kind,
        "channel": n.channel,
        "provider": n.provider,
        "provider_message_id": n.provider_message_id,
        "status": n.status,
        "error_message": n.error_message,
        "retry_count": n.retry_count,
        "is_read": bool(n.is_read),
        "last_attempt_at": _ensure_utc(n.last_attempt_at).isoformat() if n.last_attempt_at else None,
        "created_at": _ensure_utc(n.created_at).isoformat() if n.created_at else None,
    }


def _alert_to_dict(db, alert: SosAlert, include_notifications=True, viewer_is_owner=True):
    fisherman = db.query(User).filter(User.id == alert.fisherman_user_id).first()
    data = {
        "id": alert.id,
        "reference": alert.reference,
        "is_owner": viewer_is_owner,
        "fisherman_user_id": alert.fisherman_user_id,
        "fisherman_name": fisherman.name if fisherman else "Unknown",
        "fisherman_phone": fisherman.phone if fisherman else None,
        "fisherman_village": fisherman.village if fisherman else None,
        "fisherman_district": fisherman.district if fisherman else None,
        "tracking_session_id": alert.tracking_session_id,
        "emergency_type": alert.emergency_type,
        "emergency_label": EMERGENCY_TYPES.get(alert.emergency_type, alert.emergency_type),
        "notes": alert.notes,
        "status": alert.status,
        "lat": alert.lat,
        "lng": alert.lng,
        "accuracy_m": alert.accuracy_m,
        "location_source": alert.location_source,
        "location_recorded_at": _ensure_utc(alert.location_recorded_at).isoformat()
        if alert.location_recorded_at
        else None,
        "google_maps_url": (
            f"https://www.google.com/maps?q={alert.lat},{alert.lng}"
            if alert.lat is not None and alert.lng is not None
            else None
        ),
        "cancellation_reason": alert.cancellation_reason,
        "cancelled_at": _ensure_utc(alert.cancelled_at).isoformat() if alert.cancelled_at else None,
        "resolved_at": _ensure_utc(alert.resolved_at).isoformat() if alert.resolved_at else None,
        "created_at": _ensure_utc(alert.created_at).isoformat() if alert.created_at else None,
        "authorities_notified": False,
        "authority_notice": (
            "Matsya Aasara notifies your registered family contacts. "
            "It does NOT automatically notify Coast Guard, Marine Police, or 112 — please call them directly."
        ),
    }

    if include_notifications:
        rows = (
            db.query(SosNotification)
            .filter(SosNotification.sos_alert_id == alert.id)
            .order_by(SosNotification.id.asc())
            .all()
        )
        data["notifications"] = [_notif_to_dict(r) for r in rows]

    return data


def _find_matching_user_by_phone(db, raw_phone: str):
    key = phone_match_key(raw_phone)
    if not key:
        return None
    users = db.query(User).filter(User.phone.isnot(None)).all()
    for u in users:
        if phone_match_key(u.phone) == key:
            return u
    return None


def _build_sos_sms_body(fisherman: User, alert: SosAlert, is_cancel=False, is_resolved=False):
    base_url = os.getenv("APP_PUBLIC_URL", "http://localhost:5173").rstrip("/")
    details_url = f"{base_url}/emergency?ref={alert.reference}"
    time_str = _ensure_utc(alert.created_at or _utc_now()).strftime("%d %b %Y, %I:%M %p UTC")
    em_label = EMERGENCY_TYPES.get(alert.emergency_type, alert.emergency_type)

    if is_cancel:
        reason = f" Reason: {alert.cancellation_reason}" if alert.cancellation_reason else ""
        return (
            f"SOS CANCELLED - Matsya Aasara AI\n\n"
            f"{fisherman.name} has marked SOS alert {alert.reference} ({em_label}) as "
            f"{'FALSE ALARM' if alert.status == 'false_alarm' else 'CANCELLED'}.{reason}\n\n"
            f"Details: {details_url}\n"
            f"Please call {fisherman.phone or 'them'} to confirm they are safe."
        )

    if is_resolved:
        return (
            f"SAFE UPDATE - Matsya Aasara AI\n\n"
            f"{fisherman.name} has marked SOS alert {alert.reference} ({em_label}) as RESOLVED (safe).\n\n"
            f"Details: {details_url}"
        )

    if alert.lat is not None and alert.lng is not None:
        loc_line = f"Last known location: https://www.google.com/maps?q={alert.lat:.6f},{alert.lng:.6f}"
    else:
        loc_line = "Last known location: Unavailable (GPS or signal offline)"

    phone_line = f"Fisherman phone: {fisherman.phone}" if fisherman.phone else "Fisherman phone: Not on file"

    return (
        f"EMERGENCY ALERT - Matsya Aasara AI\n\n"
        f"Your family member {fisherman.name} has activated an emergency SOS ({alert.reference}).\n\n"
        f"Emergency: {em_label}\n"
        f"Time: {time_str}\n"
        f"{loc_line}\n"
        f"{phone_line}\n"
        f"Details (sign in required): {details_url}\n\n"
        f"Please contact the fisherman and Coast Guard (1554), Marine Police (1093), or 112 immediately."
    )


def _user_can_access_alert(db, alert: SosAlert, user_id: int) -> tuple[bool, bool]:
    if alert.fisherman_user_id == user_id:
        return True, True

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        return False, False

    # Check direct notification recipient link
    direct_notif = (
        db.query(SosNotification)
        .filter(
            SosNotification.sos_alert_id == alert.id,
            SosNotification.recipient_user_id == user_id,
        )
        .first()
    )
    if direct_notif:
        return True, False

    # Check phone match against alert's SMS recipients
    if user.phone:
        my_key = phone_match_key(user.phone)
        if my_key:
            recipients = (
                db.query(SosNotification)
                .filter(SosNotification.sos_alert_id == alert.id)
                .all()
            )
            for n in recipients:
                if phone_match_key(n.recipient_phone) == my_key:
                    return True, False

    # Check linked tracking session viewer access
    if alert.tracking_session_id:
        grant = (
            db.query(TrackingAccess)
            .filter(
                TrackingAccess.session_id == alert.tracking_session_id,
                TrackingAccess.viewer_user_id == user_id,
            )
            .first()
        )
        if grant:
            return True, False

    return False, False


def _dispatch_notifications(db, alert: SosAlert, fisherman: User, kind="sos_alert"):
    contacts = (
        db.query(FamilyEmergencyContact)
        .filter(FamilyEmergencyContact.user_id == fisherman.id)
        .order_by(FamilyEmergencyContact.is_primary.desc(), FamilyEmergencyContact.id.asc())
        .all()
    )
    if not contacts:
        return []

    body = _build_sos_sms_body(
        fisherman,
        alert,
        is_cancel=(kind == "sos_cancelled"),
        is_resolved=(kind == "sos_resolved"),
    )
    created = []
    now = _utc_now()

    for contact in contacts:
        matched_user = _find_matching_user_by_phone(db, contact.phone)

        # 1. SMS notification (honest status from provider)
        sms_result = send_sms(contact.phone, body)
        sms_notif = SosNotification(
            sos_alert_id=alert.id,
            contact_id=contact.id,
            recipient_user_id=matched_user.id if matched_user else None,
            recipient_name=contact.name,
            recipient_phone=contact.phone,
            notification_kind=kind,
            channel="sms",
            provider=sms_result["provider"],
            provider_message_id=sms_result["provider_message_id"],
            message_body=body,
            status=sms_result["status"],
            error_message=sms_result["error_message"],
            retry_count=0,
            is_read=False,
            last_attempt_at=now,
        )
        db.add(sms_notif)
        created.append(sms_notif)

        # 2. In-app notification for registered family member accounts
        if matched_user:
            in_app = SosNotification(
                sos_alert_id=alert.id,
                contact_id=contact.id,
                recipient_user_id=matched_user.id,
                recipient_name=contact.name,
                recipient_phone=contact.phone,
                notification_kind=kind,
                channel="in_app",
                provider="internal",
                provider_message_id=None,
                message_body=body,
                status="delivered",
                error_message=None,
                retry_count=0,
                is_read=False,
                last_attempt_at=now,
            )
            db.add(in_app)
            created.append(in_app)

    db.commit()
    return created


# --- Public verified helplines & instructions ---

@emergency_bp.route("/helplines", methods=["GET"])
def get_helplines():
    try:
        with open(HELPLINES_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        category = (request.args.get("category") or "").strip().lower()
        contacts = data.get("contacts", [])
        if category:
            contacts = [c for c in contacts if str(c.get("category", "")).lower() == category]
        return jsonify({
            "success": True,
            "data": {
                "last_verified": data.get("last_verified"),
                "state": data.get("state"),
                "disclaimer": data.get("disclaimer"),
                "contacts": contacts,
            },
        })
    except (FileNotFoundError, json.JSONDecodeError) as e:
        print("Helplines error:", str(e))
        return jsonify({"success": False, "error": "Helplines unavailable."}), 500


@emergency_bp.route("/instructions", methods=["GET"])
def get_instructions():
    try:
        with open(INSTRUCTIONS_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        return jsonify({"success": True, "data": data})
    except (FileNotFoundError, json.JSONDecodeError) as e:
        print("Instructions error:", str(e))
        return jsonify({"success": False, "error": "Emergency instructions unavailable."}), 500


@emergency_bp.route("/provider-status", methods=["GET"])
@require_auth
def provider_status():
    return jsonify({"success": True, **get_sms_provider_info()})


# --- Family emergency contacts management ---

@emergency_bp.route("/contacts", methods=["GET"])
@require_auth
def list_contacts():
    db = SessionLocal()
    try:
        rows = (
            db.query(FamilyEmergencyContact)
            .filter(FamilyEmergencyContact.user_id == g.current_user_id)
            .order_by(FamilyEmergencyContact.is_primary.desc(), FamilyEmergencyContact.id.asc())
            .all()
        )
        return jsonify({
            "success": True,
            "count": len(rows),
            "contacts": [_contact_to_dict(c) for c in rows],
        })
    finally:
        db.close()


@emergency_bp.route("/contacts", methods=["POST"])
@require_auth
def add_contact():
    data = request.get_json(silent=True) or {}
    name = _clean_str(data.get("name"), 100)
    raw_phone = _clean_str(data.get("phone"), 20)
    relationship = _clean_str(data.get("relationship"), 50)
    is_primary = bool(data.get("is_primary", False))

    if not name or not raw_phone or not relationship:
        return jsonify({
            "success": False,
            "error": "Name, phone number, and relationship are required.",
        }), 400

    if not _valid_phone(raw_phone):
        return jsonify({
            "success": False,
            "error": "Enter a valid phone number (10 to 15 digits).",
        }), 400

    normalized = normalize_phone_e164(raw_phone)
    db = SessionLocal()
    try:
        contact = FamilyEmergencyContact(
            user_id=g.current_user_id,
            name=name,
            phone=normalized,
            relationship_label=relationship,
            is_primary=is_primary,
        )
        db.add(contact)
        db.commit()
        db.refresh(contact)
        return jsonify({
            "success": True,
            "contact": _contact_to_dict(contact),
        }), 201
    except IntegrityError:
        db.rollback()
        return jsonify({
            "success": False,
            "error": "This phone number is already in your emergency contacts.",
        }), 409
    finally:
        db.close()


@emergency_bp.route("/contacts/<int:contact_id>", methods=["PATCH"])
@require_auth
def update_contact(contact_id):
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        contact = (
            db.query(FamilyEmergencyContact)
            .filter(
                FamilyEmergencyContact.id == contact_id,
                FamilyEmergencyContact.user_id == g.current_user_id,
            )
            .first()
        )
        if not contact:
            return jsonify({"success": False, "error": "Emergency contact not found."}), 404

        if "name" in data:
            cleaned = _clean_str(data.get("name"), 100)
            if not cleaned:
                return jsonify({"success": False, "error": "Name cannot be empty."}), 400
            contact.name = cleaned
        if "relationship" in data:
            cleaned = _clean_str(data.get("relationship"), 50)
            if not cleaned:
                return jsonify({"success": False, "error": "Relationship cannot be empty."}), 400
            contact.relationship_label = cleaned
        if "phone" in data:
            raw_phone = _clean_str(data.get("phone"), 20)
            if not raw_phone or not _valid_phone(raw_phone):
                return jsonify({"success": False, "error": "Invalid phone number."}), 400
            contact.phone = normalize_phone_e164(raw_phone)
        if "is_primary" in data:
            contact.is_primary = bool(data.get("is_primary"))

        db.commit()
        db.refresh(contact)
        return jsonify({"success": True, "contact": _contact_to_dict(contact)})
    except IntegrityError:
        db.rollback()
        return jsonify({
            "success": False,
            "error": "Another emergency contact already uses this phone number.",
        }), 409
    finally:
        db.close()


@emergency_bp.route("/contacts/<int:contact_id>", methods=["DELETE"])
@require_auth
def delete_contact(contact_id):
    db = SessionLocal()
    try:
        contact = (
            db.query(FamilyEmergencyContact)
            .filter(
                FamilyEmergencyContact.id == contact_id,
                FamilyEmergencyContact.user_id == g.current_user_id,
            )
            .first()
        )
        if not contact:
            return jsonify({"success": False, "error": "Emergency contact not found."}), 404
        db.delete(contact)
        db.commit()
        return jsonify({"success": True, "message": "Emergency contact removed."})
    finally:
        db.close()


# --- SOS activation & management ---

@emergency_bp.route("/sos", methods=["POST"])
@require_auth
def activate_sos():
    data = request.get_json(silent=True) or {}
    emergency_type = str(data.get("emergency_type", "other")).strip().lower()
    if emergency_type not in EMERGENCY_TYPES:
        return jsonify({
            "success": False,
            "error": "Invalid emergency type.",
            "allowed_types": sorted(EMERGENCY_TYPES.keys()),
        }), 400

    lat, lat_err = _parse_coord(data.get("lat"), -90, 90)
    lng, lng_err = _parse_coord(data.get("lng"), -180, 180)
    acc, acc_err = _parse_coord(data.get("accuracy_m"), 0, 50000)
    if lat_err or lng_err or acc_err:
        return jsonify({"success": False, "error": "Invalid GPS coordinates."}), 400

    db = SessionLocal()
    try:
        fisherman = db.query(User).filter(User.id == g.current_user_id).first()
        if not fisherman:
            return jsonify({"success": False, "error": "User not found."}), 404

        # Check active tracking session
        active_session = (
            db.query(TrackingSession)
            .filter(
                TrackingSession.fisherman_user_id == g.current_user_id,
                TrackingSession.is_active.is_(True),
            )
            .order_by(TrackingSession.id.desc())
            .first()
        )

        location_source = "unavailable"
        location_time = None
        if lat is not None and lng is not None:
            location_source = "gps_live"
            location_time = _utc_now()
            if data.get("location_recorded_at"):
                try:
                    location_time = _ensure_utc(
                        datetime.fromisoformat(str(data["location_recorded_at"]).replace("Z", "+00:00"))
                    )
                except ValueError:
                    pass
        elif active_session:
            last_ping = (
                db.query(LocationPing)
                .filter(LocationPing.session_id == active_session.id)
                .order_by(LocationPing.recorded_at.desc(), LocationPing.id.desc())
                .first()
            )
            if last_ping:
                lat = last_ping.lat
                lng = last_ping.lng
                acc = last_ping.accuracy_m
                location_source = "tracking_session"
                location_time = last_ping.recorded_at

        # Save live ping into active tracking session as well if provided
        if active_session and location_source == "gps_live" and lat is not None and lng is not None:
            db.add(
                LocationPing(
                    session_id=active_session.id,
                    lat=lat,
                    lng=lng,
                    accuracy_m=acc,
                    source="sos_activation",
                    recorded_at=location_time,
                )
            )
            active_session.last_ping_at = location_time

        reference = (
            "SOS-"
            + datetime.now().strftime("%Y%m%d")
            + "-"
            + uuid.uuid4().hex[:6].upper()
        )

        alert = SosAlert(
            reference=reference,
            fisherman_user_id=fisherman.id,
            tracking_session_id=active_session.id if active_session else None,
            emergency_type=emergency_type,
            notes=_clean_str(data.get("notes"), 1000),
            status="active",
            lat=lat,
            lng=lng,
            accuracy_m=acc,
            location_source=location_source,
            location_recorded_at=location_time,
        )
        db.add(alert)
        db.commit()
        db.refresh(alert)

        _dispatch_notifications(db, alert, fisherman, kind="sos_alert")

        return jsonify({
            "success": True,
            "message": "Emergency SOS recorded.",
            "alert": _alert_to_dict(db, alert, include_notifications=True, viewer_is_owner=True),
            "sms_provider": get_sms_provider_info(),
        }), 201

    except Exception as e:
        db.rollback()
        print("SOS activation error:", str(e))
        return jsonify({"success": False, "error": "Could not activate SOS."}), 500
    finally:
        db.close()


@emergency_bp.route("/sos", methods=["GET"])
@require_auth
def list_my_sos():
    db = SessionLocal()
    try:
        alerts = (
            db.query(SosAlert)
            .filter(SosAlert.fisherman_user_id == g.current_user_id)
            .order_by(SosAlert.created_at.desc(), SosAlert.id.desc())
            .all()
        )
        return jsonify({
            "success": True,
            "count": len(alerts),
            "alerts": [_alert_to_dict(db, a, include_notifications=True, viewer_is_owner=True) for a in alerts],
        })
    finally:
        db.close()


@emergency_bp.route("/sos/<reference>", methods=["GET"])
@require_auth
def get_sos_detail(reference):
    db = SessionLocal()
    try:
        alert = db.query(SosAlert).filter(SosAlert.reference == reference).first()
        if not alert:
            return jsonify({"success": False, "error": "SOS alert not found."}), 404

        allowed, is_owner = _user_can_access_alert(db, alert, g.current_user_id)
        if not allowed:
            return jsonify({
                "success": False,
                "error": "You are not authorized to view this emergency alert.",
            }), 403

        return jsonify({
            "success": True,
            "alert": _alert_to_dict(db, alert, include_notifications=True, viewer_is_owner=is_owner),
        })
    finally:
        db.close()


@emergency_bp.route("/sos/<reference>/location", methods=["POST"])
@require_auth
def update_sos_location(reference):
    data = request.get_json(silent=True) or {}
    lat, lat_err = _parse_coord(data.get("lat"), -90, 90)
    lng, lng_err = _parse_coord(data.get("lng"), -180, 180)
    acc, acc_err = _parse_coord(data.get("accuracy_m"), 0, 50000)
    if lat is None or lng is None or lat_err or lng_err or acc_err:
        return jsonify({"success": False, "error": "Valid latitude and longitude are required."}), 400

    db = SessionLocal()
    try:
        alert = db.query(SosAlert).filter(SosAlert.reference == reference).first()
        if not alert:
            return jsonify({"success": False, "error": "SOS alert not found."}), 404
        if alert.fisherman_user_id != g.current_user_id:
            return jsonify({"success": False, "error": "Only the SOS owner can update location."}), 403

        now = _utc_now()
        alert.lat = lat
        alert.lng = lng
        alert.accuracy_m = acc
        alert.location_source = "gps_live"
        alert.location_recorded_at = now

        if alert.tracking_session_id:
            db.add(
                LocationPing(
                    session_id=alert.tracking_session_id,
                    lat=lat,
                    lng=lng,
                    accuracy_m=acc,
                    source="sos_update",
                    recorded_at=now,
                )
            )
            sess = db.query(TrackingSession).filter(TrackingSession.id == alert.tracking_session_id).first()
            if sess:
                sess.last_ping_at = now

        db.commit()
        return jsonify({
            "success": True,
            "alert": _alert_to_dict(db, alert, include_notifications=True, viewer_is_owner=True),
        })
    finally:
        db.close()


@emergency_bp.route("/sos/<reference>/cancel", methods=["POST"])
@require_auth
def cancel_sos(reference):
    data = request.get_json(silent=True) or {}
    reason = _clean_str(data.get("reason"), 500)
    is_false_alarm = bool(data.get("false_alarm", False))

    db = SessionLocal()
    try:
        alert = db.query(SosAlert).filter(SosAlert.reference == reference).first()
        if not alert:
            return jsonify({"success": False, "error": "SOS alert not found."}), 404
        if alert.fisherman_user_id != g.current_user_id:
            return jsonify({"success": False, "error": "Only the SOS owner can cancel this alert."}), 403

        alert.status = "false_alarm" if is_false_alarm else "cancelled"
        alert.cancellation_reason = reason
        alert.cancelled_at = _utc_now()
        db.commit()
        db.refresh(alert)

        fisherman = db.query(User).filter(User.id == alert.fisherman_user_id).first()
        if fisherman:
            _dispatch_notifications(db, alert, fisherman, kind="sos_cancelled")

        return jsonify({
            "success": True,
            "message": "SOS alert cancelled and family notified (history preserved).",
            "alert": _alert_to_dict(db, alert, include_notifications=True, viewer_is_owner=True),
        })
    finally:
        db.close()


@emergency_bp.route("/sos/<reference>/resolve", methods=["POST"])
@require_auth
def resolve_sos(reference):
    db = SessionLocal()
    try:
        alert = db.query(SosAlert).filter(SosAlert.reference == reference).first()
        if not alert:
            return jsonify({"success": False, "error": "SOS alert not found."}), 404
        if alert.fisherman_user_id != g.current_user_id:
            return jsonify({"success": False, "error": "Only the SOS owner can resolve this alert."}), 403

        alert.status = "resolved"
        alert.resolved_at = _utc_now()
        db.commit()
        db.refresh(alert)

        fisherman = db.query(User).filter(User.id == alert.fisherman_user_id).first()
        if fisherman:
            _dispatch_notifications(db, alert, fisherman, kind="sos_resolved")

        return jsonify({
            "success": True,
            "message": "SOS marked as resolved (safe).",
            "alert": _alert_to_dict(db, alert, include_notifications=True, viewer_is_owner=True),
        })
    finally:
        db.close()


@emergency_bp.route("/sos/<reference>/notifications/<int:notif_id>/retry", methods=["POST"])
@require_auth
def retry_notification(reference, notif_id):
    db = SessionLocal()
    try:
        alert = db.query(SosAlert).filter(SosAlert.reference == reference).first()
        if not alert:
            return jsonify({"success": False, "error": "SOS alert not found."}), 404
        if alert.fisherman_user_id != g.current_user_id:
            return jsonify({"success": False, "error": "Only the SOS owner can retry SMS."}), 403

        notif = (
            db.query(SosNotification)
            .filter(
                SosNotification.id == notif_id,
                SosNotification.sos_alert_id == alert.id,
                SosNotification.channel == "sms",
            )
            .first()
        )
        if not notif:
            return jsonify({"success": False, "error": "SMS notification not found."}), 404

        res = send_sms(notif.recipient_phone, notif.message_body)
        notif.provider = res["provider"]
        notif.provider_message_id = res["provider_message_id"]
        notif.status = res["status"]
        notif.error_message = res["error_message"]
        notif.retry_count = (notif.retry_count or 0) + 1
        notif.last_attempt_at = _utc_now()
        db.commit()
        db.refresh(notif)

        return jsonify({
            "success": True,
            "notification": _notif_to_dict(notif),
        })
    finally:
        db.close()


# --- Family Emergency Dashboard ---

@emergency_bp.route("/family/alerts", methods=["GET"])
@require_auth
def family_alerts():
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == g.current_user_id).first()
        if not user:
            return jsonify({"success": False, "error": "User not found."}), 404

        my_key = phone_match_key(user.phone) if user.phone else ""
        alert_ids = set()
        unread_count = 0

        # Direct user match or phone match in notifications
        all_notifs = db.query(SosNotification).all()
        for n in all_notifs:
            matched = n.recipient_user_id == user.id or (
                my_key and phone_match_key(n.recipient_phone) == my_key
            )
            if matched:
                alert_ids.add(n.sos_alert_id)
                if n.channel == "in_app" and not n.is_read:
                    unread_count += 1

        # Linked tracking session viewer access
        viewer_session_ids = [
            row.session_id
            for row in db.query(TrackingAccess)
            .filter(TrackingAccess.viewer_user_id == user.id)
            .all()
        ]
        if viewer_session_ids:
            for a in db.query(SosAlert).filter(SosAlert.tracking_session_id.in_(viewer_session_ids)).all():
                alert_ids.add(a.id)

        alerts = []
        if alert_ids:
            rows = (
                db.query(SosAlert)
                .filter(SosAlert.id.in_(alert_ids))
                .order_by(SosAlert.created_at.desc(), SosAlert.id.desc())
                .all()
            )
            alerts = [
                _alert_to_dict(
                    db,
                    a,
                    include_notifications=True,
                    viewer_is_owner=(a.fisherman_user_id == user.id),
                )
                for a in rows
            ]

        return jsonify({
            "success": True,
            "unread_count": unread_count,
            "count": len(alerts),
            "alerts": alerts,
        })
    finally:
        db.close()


@emergency_bp.route("/family/notifications/<int:notif_id>/read", methods=["POST"])
@require_auth
def mark_notification_read(notif_id):
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == g.current_user_id).first()
        notif = db.query(SosNotification).filter(SosNotification.id == notif_id).first()
        if not notif:
            return jsonify({"success": False, "error": "Notification not found."}), 404

        my_key = phone_match_key(user.phone) if user and user.phone else ""
        allowed = notif.recipient_user_id == g.current_user_id or (
            my_key and phone_match_key(notif.recipient_phone) == my_key
        )
        if not allowed:
            return jsonify({"success": False, "error": "Unauthorized."}), 403

        notif.is_read = True
        db.commit()
        return jsonify({"success": True})
    finally:
        db.close()


# --- Optional Twilio Delivery Status Webhook ---

@emergency_bp.route("/sms-webhook/twilio", methods=["POST"])
def twilio_status_webhook():
    message_sid = (request.form.get("MessageSid") or "").strip()
    message_status = (request.form.get("MessageStatus") or "").strip().lower()
    if not message_sid or not message_status:
        return jsonify({"success": False, "error": "Missing parameters"}), 400

    status_map = {
        "queued": "pending",
        "sending": "pending",
        "sent": "sent_to_provider",
        "delivered": "delivered",
        "undelivered": "failed",
        "failed": "failed",
    }
    mapped = status_map.get(message_status)
    if not mapped:
        return jsonify({"success": True, "ignored": message_status})

    db = SessionLocal()
    try:
        notif = (
            db.query(SosNotification)
            .filter(
                SosNotification.provider == "twilio",
                SosNotification.provider_message_id == message_sid,
            )
            .first()
        )
        if notif:
            notif.status = mapped
            if mapped == "failed":
                notif.error_message = f"Twilio reported status: {message_status}"
            db.commit()
        return jsonify({"success": True})
    finally:
        db.close()
