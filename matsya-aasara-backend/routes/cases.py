
import os
import uuid
from datetime import datetime

from flask import Blueprint, request, jsonify
from werkzeug.utils import secure_filename

from database import SessionLocal
from models import Case, Document, FollowUp, User

cases_bp = Blueprint("cases", __name__)

ALLOWED_TYPES = {
    "missing_fisherman",
    "fishing_accident",
    "injury",
    "other"
}

ALLOWED_STATUSES = {
    "Recorded - Prototype",
    "Under review",
    "Action needed",
    "Resolved",
    "Closed"
}

ALLOWED_EXTENSIONS = {"pdf", "png", "jpg", "jpeg"}
MAX_FILE_SIZE = 5 * 1024 * 1024


def case_to_dict(case):
    return {
        "case_reference": case.case_reference,
        "user_id": case.user_id,
        "fisherman_name": case.fisherman_name,
        "incident_type": case.incident_type,
        "description": case.description,
        "incident_date": case.incident_date,
        "location": case.location,
        "status": case.status,
        "created_at": (
            case.created_at.isoformat()
            if case.created_at else None
        ),
        "documents": [
            {
                "id": doc.id,
                "name": doc.document_name,
                "verification_status": doc.verification_status
            }
            for doc in case.documents
        ],
        "followups": [
            {
                "id": item.id,
                "action": item.action,
                "status": item.status,
                "due_date": (
                    item.due_date.isoformat()
                    if item.due_date else None
                )
            }
            for item in case.followups
        ]
    }


# CREATE INCIDENT
@cases_bp.route("", methods=["POST"])
def create_case():
    data = request.get_json(silent=True) or {}

    required = [
        "fisherman_name",
        "incident_type",
        "description",
        "location"
    ]

    missing = [
        field for field in required
        if not isinstance(data.get(field), str)
        or not data[field].strip()
    ]

    if missing:
        return jsonify({
            "success": False,
            "error": "Missing required fields",
            "fields": missing
        }), 400

    incident_type = data["incident_type"].strip().lower()

    if incident_type not in ALLOWED_TYPES:
        return jsonify({
            "success": False,
            "error": "Invalid incident type",
            "allowed_types": sorted(ALLOWED_TYPES)
        }), 400

    user_id = data.get("user_id")

    if user_id is not None:
        try:
            user_id = int(user_id)
        except (ValueError, TypeError):
            return jsonify({
                "success": False,
                "error": "Invalid user ID"
            }), 400

    db = SessionLocal()

    try:
        if user_id is not None:
            user = db.query(User).filter(
                User.id == user_id
            ).first()

            if not user:
                return jsonify({
                    "success": False,
                    "error": "User not found"
                }), 404

        reference = (
            "MA-"
            + datetime.now().strftime("%Y%m%d")
            + "-"
            + uuid.uuid4().hex[:6].upper()
        )

        case = Case(
            case_reference=reference,
            user_id=user_id,
            fisherman_name=data["fisherman_name"].strip(),
            incident_type=incident_type,
            description=data["description"].strip(),
            incident_date=data.get("incident_date"),
            location=data["location"].strip(),
            status="Recorded - Prototype"
        )

        db.add(case)
        db.commit()
        db.refresh(case)

        return jsonify({
            "success": True,
            "message": "Incident recorded in prototype system",
            "case": case_to_dict(case)
        }), 201

    except Exception as e:
        db.rollback()
        print("Create case error:", str(e))

        return jsonify({
            "success": False,
            "error": "Could not create incident"
        }), 500

    finally:
        db.close()


# LIST ALL INCIDENTS
@cases_bp.route("", methods=["GET"])
def list_cases():
    db = SessionLocal()

    try:
        cases = (
            db.query(Case)
            .order_by(Case.id.desc())
            .all()
        )

        return jsonify({
            "success": True,
            "count": len(cases),
            "cases": [
                case_to_dict(case)
                for case in cases
            ]
        })

    except Exception as e:
        print("List cases error:", str(e))

        return jsonify({
            "success": False,
            "error": "Could not retrieve incidents"
        }), 500

    finally:
        db.close()


# GET INCIDENT DETAILS
@cases_bp.route("/<reference>", methods=["GET"])
def get_case(reference):
    db = SessionLocal()

    try:
        case = db.query(Case).filter(
            Case.case_reference == reference
        ).first()

        if not case:
            return jsonify({
                "success": False,
                "error": "Incident not found"
            }), 404

        return jsonify({
            "success": True,
            "case": case_to_dict(case)
        })

    except Exception as e:
        print("Get case error:", str(e))

        return jsonify({
            "success": False,
            "error": "Could not retrieve incident"
        }), 500

    finally:
        db.close()


# UPDATE INCIDENT STATUS
@cases_bp.route("/<reference>/status", methods=["PATCH"])
def update_case_status(reference):
    data = request.get_json(silent=True) or {}
    status = data.get("status")

    if status not in ALLOWED_STATUSES:
        return jsonify({
            "success": False,
            "error": "Invalid status",
            "allowed_statuses": sorted(ALLOWED_STATUSES)
        }), 400

    db = SessionLocal()

    try:
        case = db.query(Case).filter(
            Case.case_reference == reference
        ).first()

        if not case:
            return jsonify({
                "success": False,
                "error": "Incident not found"
            }), 404

        case.status = status
        db.commit()
        db.refresh(case)

        return jsonify({
            "success": True,
            "message": "Prototype case status updated",
            "case": case_to_dict(case)
        })

    except Exception as e:
        db.rollback()
        print("Update status error:", str(e))

        return jsonify({
            "success": False,
            "error": "Could not update status"
        }), 500

    finally:
        db.close()


# ADD FOLLOW-UP
@cases_bp.route("/<reference>/followups", methods=["POST"])
def add_followup(reference):
    data = request.get_json(silent=True) or {}
    action = data.get("action")

    if not isinstance(action, str) or not action.strip():
        return jsonify({
            "success": False,
            "error": "Follow-up action is required"
        }), 400

    due_date = None

    if data.get("due_date"):
        try:
            due_date = datetime.fromisoformat(
                data["due_date"]
            )
        except (ValueError, TypeError):
            return jsonify({
                "success": False,
                "error": "Invalid due date"
            }), 400

    db = SessionLocal()

    try:
        case = db.query(Case).filter(
            Case.case_reference == reference
        ).first()

        if not case:
            return jsonify({
                "success": False,
                "error": "Incident not found"
            }), 404

        followup = FollowUp(
            case_id=case.id,
            action=action.strip(),
            status="Pending",
            due_date=due_date
        )

        db.add(followup)
        db.commit()
        db.refresh(followup)

        return jsonify({
            "success": True,
            "followup": {
                "id": followup.id,
                "action": followup.action,
                "status": followup.status,
                "due_date": (
                    followup.due_date.isoformat()
                    if followup.due_date else None
                )
            }
        }), 201

    except Exception as e:
        db.rollback()
        print("Add follow-up error:", str(e))

        return jsonify({
            "success": False,
            "error": "Could not add follow-up"
        }), 500

    finally:
        db.close()


# UPLOAD DOCUMENT
@cases_bp.route("/<reference>/documents", methods=["POST"])
def upload_document(reference):
    if "file" not in request.files:
        return jsonify({
            "success": False,
            "error": "File is required"
        }), 400

    uploaded_file = request.files["file"]

    if not uploaded_file.filename:
        return jsonify({
            "success": False,
            "error": "Select a file"
        }), 400

    filename = secure_filename(uploaded_file.filename)

    if "." not in filename:
        return jsonify({
            "success": False,
            "error": "Invalid file type"
        }), 400

    extension = filename.rsplit(".", 1)[1].lower()

    if extension not in ALLOWED_EXTENSIONS:
        return jsonify({
            "success": False,
            "error": "Only PDF, PNG, JPG and JPEG files are allowed"
        }), 400

    content = uploaded_file.read(MAX_FILE_SIZE + 1)

    if len(content) > MAX_FILE_SIZE:
        return jsonify({
            "success": False,
            "error": "Maximum file size is 5 MB"
        }), 413

    if not content:
        return jsonify({
            "success": False,
            "error": "Empty file"
        }), 400

    db = SessionLocal()
    saved_path = None

    try:
        case = db.query(Case).filter(
            Case.case_reference == reference
        ).first()

        if not case:
            return jsonify({
                "success": False,
                "error": "Incident not found"
            }), 404

        folder = os.path.join(
            "uploads",
            "cases",
            str(case.id)
        )

        os.makedirs(folder, exist_ok=True)

        stored_name = str(uuid.uuid4()) + "." + extension
        saved_path = os.path.join(folder, stored_name)

        with open(saved_path, "wb") as file:
            file.write(content)

        document = Document(
            case_id=case.id,
            document_name=filename,
            file_path=saved_path,
            verification_status="Pending"
        )

        db.add(document)
        db.commit()
        db.refresh(document)

        return jsonify({
            "success": True,
            "message": "Document stored successfully",
            "document": {
                "id": document.id,
                "name": document.document_name,
                "verification_status": document.verification_status
            }
        }), 201

    except Exception as e:
        db.rollback()

        if saved_path and os.path.exists(saved_path):
            os.remove(saved_path)

        print("Document upload error:", str(e))

        return jsonify({
            "success": False,
            "error": "Could not upload document"
        }), 500

    finally:
        db.close()
