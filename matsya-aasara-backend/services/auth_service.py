import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone
from functools import wraps

from flask import g, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash

from database import SessionLocal
from models import AuthSession, User


def hash_password(password: str) -> str:
    return generate_password_hash(password, method="scrypt")


def verify_password(password_hash: str, password: str) -> bool:
    if not password_hash or not password:
        return False
    return check_password_hash(password_hash, password)


def normalize_phone_number(value: str | None) -> str | None:
    """Return Indian phone numbers in one E.164 form for storage and lookup."""
    if not isinstance(value, str) or not value.strip():
        return None
    digits = re.sub(r"\D", "", value)
    if digits.startswith("0091") and len(digits) == 14:
        digits = digits[4:]
    elif digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    elif digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]
    if len(digits) != 10:
        return None
    return f"+91{digits}"


def generate_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_auth_session(db, user_id: int, days: int = 30) -> tuple[str, AuthSession]:
    raw_token = generate_token()
    expires_at = datetime.now(timezone.utc) + timedelta(days=days)
    session = AuthSession(
        user_id=user_id,
        token_hash=hash_token(raw_token),
        expires_at=expires_at,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return raw_token, session


def extract_bearer_token() -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    token = auth_header[7:].strip()
    return token or None


def get_authenticated_user(db) -> tuple[User | None, AuthSession | None]:
    raw_token = extract_bearer_token()
    if not raw_token:
        return None, None

    token_digest = hash_token(raw_token)
    session = (
        db.query(AuthSession)
        .filter(AuthSession.token_hash == token_digest)
        .first()
    )
    if not session:
        return None, None

    now = datetime.now(timezone.utc)
    expires_at = session.expires_at
    if expires_at is not None and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at is not None and expires_at < now:
        db.delete(session)
        db.commit()
        return None, None

    user = db.query(User).filter(User.id == session.user_id).first()
    if not user:
        return None, None

    return user, session


def serialize_user(user: User, include_private: bool = True) -> dict:
    data = {
        "id": user.id,
        "name": user.name,
        "username": user.username,
        "village": user.village,
        "district": user.district,
        "preferred_language": user.preferred_language,
        "consent_to_memory": bool(user.consent_to_memory),
        "role": user.role or "family",
        "has_password": bool(user.password_hash),
    }
    if include_private:
        data["phone"] = user.phone
        data["emergency_contact_name"] = user.emergency_contact_name
        data["emergency_contact_phone"] = user.emergency_contact_phone
    return data


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        db = SessionLocal()
        try:
            user, session = get_authenticated_user(db)
            if not user or not session:
                return jsonify({
                    "success": False,
                    "error": "Authentication required. Please sign in to continue.",
                }), 401
            # Detach safe attributes onto g
            g.current_user_id = user.id
            g.current_user_role = user.role or "family"
            g.current_session_id = session.id
        finally:
            db.close()

        return fn(*args, **kwargs)

    return wrapper


def get_optional_user_id() -> int | None:
    db = SessionLocal()
    try:
        user, _ = get_authenticated_user(db)
        return user.id if user else None
    finally:
        db.close()
