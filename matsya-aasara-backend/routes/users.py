
from flask import Blueprint, request, jsonify
from sqlalchemy.exc import IntegrityError
from database import SessionLocal
from models import User, Case

users_bp = Blueprint("users", __name__)


@users_bp.route("", methods=["POST"])
def create_user():
    data = request.get_json(silent=True) or {}

    name = data.get("name")
    phone = data.get("phone")

    if not isinstance(name, str) or not name.strip():
        return jsonify({"success": False, "error": "Name is required"}), 400

    db = SessionLocal()

    try:
        user = User(
            name=name.strip(),
            phone=phone.strip() if isinstance(phone, str) and phone.strip() else None,
            village=data.get("village"),
            district=data.get("district"),
            preferred_language=data.get("preferred_language", "Telugu"),
            consent_to_memory=bool(data.get("consent_to_memory", False))
        )

        db.add(user)
        db.commit()
        db.refresh(user)

        return jsonify({
            "success": True,
            "user": {
                "id": user.id,
                "name": user.name,
                "phone": user.phone,
                "village": user.village,
                "district": user.district,
                "preferred_language": user.preferred_language,
                "consent_to_memory": user.consent_to_memory
            }
        }), 201

    except IntegrityError:
        db.rollback()
        return jsonify({
            "success": False,
            "error": "This phone number is already registered"
        }), 409

    except Exception as e:
        db.rollback()
        print("Create user error:", str(e))
        return jsonify({"success": False, "error": "Could not create user"}), 500

    finally:
        db.close()


@users_bp.route("/<int:user_id>", methods=["GET"])
def get_user(user_id):
    db = SessionLocal()

    try:
        user = db.query(User).filter(User.id == user_id).first()

        if not user:
            return jsonify({"success": False, "error": "User not found"}), 404

        return jsonify({
            "success": True,
            "user": {
                "id": user.id,
                "name": user.name,
                "phone": user.phone,
                "village": user.village,
                "district": user.district,
                "preferred_language": user.preferred_language,
                "consent_to_memory": user.consent_to_memory
            }
        })

    finally:
        db.close()


@users_bp.route("/<int:user_id>/cases", methods=["GET"])
def get_user_cases(user_id):
    db = SessionLocal()

    try:
        user = db.query(User).filter(User.id == user_id).first()

        if not user:
            return jsonify({"success": False, "error": "User not found"}), 404

        cases = (
            db.query(Case)
            .filter(Case.user_id == user_id)
            .order_by(Case.id.desc())
            .all()
        )

        return jsonify({
            "success": True,
            "user_id": user_id,
            "count": len(cases),
            "cases": [
                {
                    "case_reference": case.case_reference,
                    "fisherman_name": case.fisherman_name,
                    "incident_type": case.incident_type,
                    "location": case.location,
                    "status": case.status
                }
                for case in cases
            ]
        })

    finally:
        db.close()
