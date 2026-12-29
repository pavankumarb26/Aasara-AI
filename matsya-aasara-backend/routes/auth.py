import re
from flask import Blueprint, g, jsonify, request
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError

from database import SessionLocal
from models import AuthSession, User
from services.auth_service import (
    create_auth_session,
    hash_password,
    normalize_phone_number,
    require_auth,
    serialize_user,
    verify_password,
)

auth_bp = Blueprint("auth", __name__)

ALLOWED_ROLES = {"family", "fisherman"}
ALLOWED_LANGUAGES = {"Telugu", "English"}
USERNAME_RE = re.compile(r"^[a-zA-Z0-9._-]{3,40}$")


def _clean_optional_str(value, max_len=200):
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    return cleaned[:max_len]


def _phone_match(phone_number):
    """Match canonical numbers and common legacy formatting without a migration."""
    digits = phone_number[3:]
    compact = User.phone
    for character in (" ", "-", "(", ")", "+", "."):
        compact = func.replace(compact, character, "")
    return or_(
        User.phone == phone_number,
        compact.in_((digits, f"91{digits}", f"0{digits}", f"0091{digits}")),
    )


@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}

    name = _clean_optional_str(data.get("name"), 100)
    submitted_phone = _clean_optional_str(data.get("phone"), 30)
    phone = normalize_phone_number(submitted_phone) if submitted_phone else None
    username = _clean_optional_str(data.get("username"), 60)
    password = data.get("password")

    if not name:
        return jsonify({"success": False, "error": "Name is required."}), 400

    if not phone and not username:
        return jsonify({
            "success": False,
            "error": "Please provide a phone number or a username.",
        }), 400

    if submitted_phone and not phone:
        return jsonify({
            "success": False,
            "error": "Enter a valid Indian phone number with 10 digits.",
        }), 400

    if username:
        username = username.lower()
        if not USERNAME_RE.match(username):
            return jsonify({
                "success": False,
                "error": "Username must be 3-40 characters (letters, numbers, dot, underscore, hyphen).",
            }), 400

    if not isinstance(password, str) or len(password) < 6:
        return jsonify({
            "success": False,
            "error": "Password must be at least 6 characters long.",
        }), 400

    role = str(data.get("role", "family")).strip().lower()
    if role not in ALLOWED_ROLES:
        role = "family"

    preferred_language = data.get("preferred_language", "Telugu")
    if preferred_language not in ALLOWED_LANGUAGES:
        preferred_language = "Telugu"

    db = SessionLocal()
    try:
        if phone and db.query(User.id).filter(_phone_match(phone)).first():
            return jsonify({
                "success": False,
                "error": "This phone number or username is already registered.",
            }), 409
        user = User(
            name=name,
            phone=phone,
            username=username,
            password_hash=hash_password(password),
            role=role,
            village=_clean_optional_str(data.get("village"), 100),
            district=_clean_optional_str(data.get("district"), 100),
            preferred_language=preferred_language,
            consent_to_memory=bool(data.get("consent_to_memory", False)),
            emergency_contact_name=_clean_optional_str(data.get("emergency_contact_name"), 100),
            emergency_contact_phone=_clean_optional_str(data.get("emergency_contact_phone"), 20),
        )
        db.add(user)
        db.commit()
        db.refresh(user)

        token, session = create_auth_session(db, user.id)
        return jsonify({
            "success": True,
            "token": token,
            "expires_at": session.expires_at.isoformat(),
            "user": serialize_user(user),
        }), 201

    except IntegrityError:
        db.rollback()
        return jsonify({
            "success": False,
            "error": "This phone number or username is already registered.",
        }), 409

    except Exception as e:
        db.rollback()
        print("Register error:", str(e))
        return jsonify({"success": False, "error": "Could not register account."}), 500

    finally:
        db.close()


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}

    identifier = (
        _clean_optional_str(data.get("identifier"), 60)
        or _clean_optional_str(data.get("phone"), 60)
        or _clean_optional_str(data.get("username"), 60)
    )
    password = data.get("password")

    if not identifier or not isinstance(password, str) or not password:
        return jsonify({
            "success": False,
            "error": "Phone number/username and password are required.",
        }), 400

    db = SessionLocal()
    try:
        normalized_phone = normalize_phone_number(identifier)
        if normalized_phone:
            # Prefer the canonical row so a historic formatting collision does
            # not make a newly normalized account appear to have a bad password.
            user = db.query(User).filter(User.phone == normalized_phone).first()
        else:
            user = None
        if not user:
            identity_filter = [
                User.username == identifier.lower(),
                User.phone == identifier,
            ]
            if normalized_phone:
                identity_filter.append(_phone_match(normalized_phone))
            user = db.query(User).filter(or_(*identity_filter)).first()

        if not user or not user.password_hash:
            return jsonify({
                "success": False,
                "error": "Invalid phone number/username or password.",
            }), 401

        if not verify_password(user.password_hash, password):
            return jsonify({
                "success": False,
                "error": "Invalid phone number/username or password.",
            }), 401

        token, session = create_auth_session(db, user.id)
        return jsonify({
            "success": True,
            "token": token,
            "expires_at": session.expires_at.isoformat(),
            "user": serialize_user(user),
        })

    except Exception as e:
        print("Login error:", str(e))
        return jsonify({"success": False, "error": "Could not sign in."}), 500

    finally:
        db.close()


@auth_bp.route("/logout", methods=["POST"])
@require_auth
def logout():
    db = SessionLocal()
    try:
        session = (
            db.query(AuthSession)
            .filter(AuthSession.id == g.current_session_id)
            .first()
        )
        if session:
            db.delete(session)
            db.commit()
        return jsonify({"success": True, "message": "Signed out successfully."})
    finally:
        db.close()


@auth_bp.route("/me", methods=["GET"])
@require_auth
def get_me():
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == g.current_user_id).first()
        if not user:
            return jsonify({"success": False, "error": "User not found."}), 404
        return jsonify({"success": True, "user": serialize_user(user)})
    finally:
        db.close()


@auth_bp.route("/me", methods=["PATCH"])
@require_auth
def update_me():
    data = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == g.current_user_id).first()
        if not user:
            return jsonify({"success": False, "error": "User not found."}), 404

        if "name" in data:
            cleaned = _clean_optional_str(data.get("name"), 100)
            if not cleaned:
                return jsonify({"success": False, "error": "Name cannot be empty."}), 400
            user.name = cleaned

        if "village" in data:
            user.village = _clean_optional_str(data.get("village"), 100)
        if "district" in data:
            user.district = _clean_optional_str(data.get("district"), 100)
        if "preferred_language" in data and data.get("preferred_language") in ALLOWED_LANGUAGES:
            user.preferred_language = data["preferred_language"]
        if "consent_to_memory" in data:
            user.consent_to_memory = bool(data.get("consent_to_memory"))
        if "role" in data and str(data.get("role", "")).lower() in ALLOWED_ROLES:
            user.role = str(data["role"]).lower()
        if "emergency_contact_name" in data:
            user.emergency_contact_name = _clean_optional_str(
                data.get("emergency_contact_name"), 100
            )
        if "emergency_contact_phone" in data:
            user.emergency_contact_phone = _clean_optional_str(
                data.get("emergency_contact_phone"), 20
            )

        db.commit()
        db.refresh(user)
        return jsonify({"success": True, "user": serialize_user(user)})

    except Exception as e:
        db.rollback()
        print("Update me error:", str(e))
        return jsonify({"success": False, "error": "Could not update profile."}), 500

    finally:
        db.close()
