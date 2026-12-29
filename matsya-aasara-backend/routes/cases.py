import json
import os
import uuid
from datetime import datetime

from flask import Blueprint, request, jsonify, send_file
from werkzeug.utils import secure_filename

from database import SessionLocal
from models import Case, Document, FollowUp, User
from services.auth_service import get_optional_user_id
from services.ocr_service import extract_document_fields

cases_bp = Blueprint("cases", __name__)

ALLOWED_TYPES = {
    "missing_fisherman",
    "fishing_accident",
    "injury",
    "other",
    "education",
    "pensions",
    "assistance",
    "certificates",
    "policies",
    "fisheries",
}

ALLOWED_STATUSES = {
    "Recorded - Prototype",
    "Guidance Active",
    "Under review",
    "Action needed",
    "Resolved",
    "Closed"
}

ALLOWED_EXTENSIONS = {"pdf", "png", "jpg", "jpeg"}
PHOTO_EXTENSIONS = {"png", "jpg", "jpeg"}
MAX_FILE_SIZE = 5 * 1024 * 1024


def _clean_optional_str(value, max_len=200):
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    return cleaned[:max_len] if cleaned else None


def _parse_optional_coord(value, min_val, max_val):
    if value is None or value == "":
        return None, None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None, "invalid number"
    if num < min_val or num > max_val:
        return None, f"must be between {min_val} and {max_val}"
    return num, None


def case_to_dict(case, requester_user_id=None):
    is_owner = (
        requester_user_id is not None
        and case.user_id is not None
        and requester_user_id == case.user_id
    )
    return {
        "case_reference": case.case_reference,
        "user_id": case.user_id,
        "fisherman_name": case.fisherman_name,
        "fisherman_phone": case.fisherman_phone if is_owner else None,
        "boat_name": case.boat_name,
        "boat_registration": case.boat_registration,
        "departure_time": case.departure_time,
        "fishing_area": case.fishing_area,
        "emergency_contact_name": case.emergency_contact_name if is_owner else None,
        "emergency_contact_phone": case.emergency_contact_phone if is_owner else None,
        "last_known_lat": case.last_known_lat,
        "last_known_lng": case.last_known_lng,
        "last_known_location_time": (
            case.last_known_location_time.isoformat()
            if case.last_known_location_time else None
        ),
        "has_photo": bool(case.photo_path),
        "photo_url": (
            f"/api/cases/{case.case_reference}/photo"
            if case.photo_path else None
        ),
        "incident_type": case.incident_type,
        "category": case.category or "fisheries",
        "title": case.title or case.description[:80] if case.description else case.case_reference,
        "citizen_name": case.citizen_name or case.fisherman_name,
        "collected_facts": json.loads(case.collected_facts_json) if case.collected_facts_json else {},
        "recommended_schemes": json.loads(case.recommended_schemes_json) if case.recommended_schemes_json else [],
        "conversation_id": case.conversation_id,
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
                "document_type": doc.document_type,
                "verification_status": doc.verification_status,
                "citizen_confirmed": bool(doc.citizen_confirmed),
                "extracted_data": json.loads(doc.extracted_data_json) if doc.extracted_data_json else None,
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

    user_id = get_optional_user_id()
    if user_id is None:
        user_id = data.get("user_id")

    if user_id is not None:
        try:
            user_id = int(user_id)
        except (ValueError, TypeError):
            return jsonify({
                "success": False,
                "error": "Invalid user ID"
            }), 400

    last_lat, lat_err = _parse_optional_coord(data.get("last_known_lat"), -90, 90)
    last_lng, lng_err = _parse_optional_coord(data.get("last_known_lng"), -180, 180)
    if lat_err or lng_err:
        return jsonify({
            "success": False,
            "error": "Invalid last known coordinates"
        }), 400

    last_loc_time = None
    if data.get("last_known_location_time"):
        try:
            last_loc_time = datetime.fromisoformat(
                str(data["last_known_location_time"]).replace("Z", "+00:00")
            )
        except (ValueError, TypeError):
            last_loc_time = None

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
            fisherman_phone=_clean_optional_str(data.get("fisherman_phone"), 20),
            boat_name=_clean_optional_str(data.get("boat_name"), 100),
            boat_registration=_clean_optional_str(data.get("boat_registration"), 100),
            departure_time=_clean_optional_str(data.get("departure_time"), 50),
            fishing_area=_clean_optional_str(data.get("fishing_area"), 200),
            emergency_contact_name=_clean_optional_str(data.get("emergency_contact_name"), 100),
            emergency_contact_phone=_clean_optional_str(data.get("emergency_contact_phone"), 20),
            last_known_lat=last_lat,
            last_known_lng=last_lng,
            last_known_location_time=last_loc_time,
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
            "case": case_to_dict(case, requester_user_id=user_id)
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


# LIST ALL INCIDENTS (scoped to requester for privacy)
@cases_bp.route("", methods=["GET"])
def list_cases():
    requester_id = get_optional_user_id()
    db = SessionLocal()

    try:
        query = db.query(Case)
        if requester_id is not None:
            query = query.filter((Case.user_id == requester_id) | (Case.user_id.is_(None)))
        else:
            query = query.filter(Case.user_id.is_(None))
        cases = query.order_by(Case.id.desc()).all()

        return jsonify({
            "success": True,
            "count": len(cases),
            "cases": [
                case_to_dict(case, requester_user_id=requester_id)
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
    requester_id = get_optional_user_id()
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

        if case.user_id is not None and case.user_id != requester_id:
            return jsonify({
                "success": False,
                "error": "Access denied to this case"
            }), 403

        return jsonify({
            "success": True,
            "case": case_to_dict(case, requester_user_id=requester_id)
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

    requester_id = get_optional_user_id()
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
            "case": case_to_dict(case, requester_user_id=requester_id)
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

        ocr_result = extract_document_fields(content, extension, filename)

        document = Document(
            case_id=case.id,
            user_id=get_optional_user_id() or case.user_id,
            document_name=filename,
            document_type=ocr_result.get("detected_document_type"),
            file_path=saved_path,
            verification_status="Uploaded - OCR not confirmed",
            extracted_data_json=json.dumps(ocr_result, ensure_ascii=False),
            citizen_confirmed=False,
        )

        db.add(document)
        db.commit()
        db.refresh(document)

        return jsonify({
            "success": True,
            "message": "Document stored. Please confirm extracted details.",
            "document": {
                "id": document.id,
                "name": document.document_name,
                "document_type": document.document_type,
                "verification_status": document.verification_status,
                "citizen_confirmed": False,
                "extracted_data": ocr_result,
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


# UPLOAD FISHERMAN PHOTO
@cases_bp.route("/<reference>/photo", methods=["POST"])
def upload_case_photo(reference):
    if "file" not in request.files:
        return jsonify({"success": False, "error": "Photo file is required"}), 400

    uploaded = request.files["file"]
    if not uploaded.filename:
        return jsonify({"success": False, "error": "Select an image file"}), 400

    filename = secure_filename(uploaded.filename)
    if "." not in filename:
        return jsonify({"success": False, "error": "Invalid image file"}), 400

    ext = filename.rsplit(".", 1)[1].lower()
    if ext not in PHOTO_EXTENSIONS:
        return jsonify({
            "success": False,
            "error": "Only PNG, JPG, and JPEG images are allowed"
        }), 400

    content = uploaded.read(MAX_FILE_SIZE + 1)
    if len(content) > MAX_FILE_SIZE:
        return jsonify({"success": False, "error": "Maximum photo size is 5 MB"}), 413
    if not content:
        return jsonify({"success": False, "error": "Empty file"}), 400

    db = SessionLocal()
    saved_path = None
    try:
        case = db.query(Case).filter(Case.case_reference == reference).first()
        if not case:
            return jsonify({"success": False, "error": "Incident not found"}), 404

        folder = os.path.join("uploads", "cases", str(case.id))
        os.makedirs(folder, exist_ok=True)
        stored_name = f"photo_{uuid.uuid4().hex}.{ext}"
        saved_path = os.path.join(folder, stored_name)

        with open(saved_path, "wb") as f:
            f.write(content)

        case.photo_path = saved_path
        db.commit()

        return jsonify({
            "success": True,
            "message": "Fisherman photo uploaded successfully",
            "photo_url": f"/api/cases/{case.case_reference}/photo"
        }), 201

    except Exception as e:
        db.rollback()
        if saved_path and os.path.exists(saved_path):
            os.remove(saved_path)
        print("Photo upload error:", str(e))
        return jsonify({"success": False, "error": "Could not upload photo"}), 500
    finally:
        db.close()


# GET FISHERMAN PHOTO
@cases_bp.route("/<reference>/photo", methods=["GET"])
def get_case_photo(reference):
    db = SessionLocal()
    try:
        case = db.query(Case).filter(Case.case_reference == reference).first()
        if not case or not case.photo_path:
            return jsonify({"success": False, "error": "Photo not found"}), 404

        full_path = os.path.abspath(case.photo_path)
        uploads_root = os.path.abspath("uploads")
        if not full_path.startswith(uploads_root) or not os.path.exists(full_path):
            return jsonify({"success": False, "error": "Photo file missing"}), 404

        return send_file(full_path)
    finally:
        db.close()


# UPDATE FOLLOW-UP STATUS
@cases_bp.route("/<reference>/followups/<int:followup_id>", methods=["PATCH"])
def update_followup_status(reference, followup_id):
    data = request.get_json(silent=True) or {}
    status = (data.get("status") or "").strip()
    if status not in ("Pending", "Completed"):
        return jsonify({"success": False, "error": "Status must be Pending or Completed"}), 400

    requester_id = get_optional_user_id()
    db = SessionLocal()
    try:
        case = db.query(Case).filter(Case.case_reference == reference).first()
        if not case:
            return jsonify({"success": False, "error": "Case not found"}), 404
        if case.user_id is not None and case.user_id != requester_id:
            return jsonify({"success": False, "error": "Access denied"}), 403

        item = db.query(FollowUp).filter(FollowUp.id == followup_id, FollowUp.case_id == case.id).first()
        if not item:
            return jsonify({"success": False, "error": "Follow-up item not found"}), 404

        item.status = status
        db.commit()
        return jsonify({"success": True, "followup": {"id": item.id, "action": item.action, "status": item.status}})
    finally:
        db.close()


# LIST CITIZEN DOCUMENTS (scoped to requester)
@cases_bp.route("/documents", methods=["GET"])
def list_all_documents():
    requester_id = get_optional_user_id()
    db = SessionLocal()
    try:
        query = db.query(Document)
        if requester_id is not None:
            query = query.filter((Document.user_id == requester_id) | (Document.user_id.is_(None)))
        else:
            query = query.filter(Document.user_id.is_(None))
        docs = query.order_by(Document.id.desc()).all()
        return jsonify({
            "success": True,
            "documents": [
                {
                    "id": d.id,
                    "case_id": d.case_id,
                    "name": d.document_name,
                    "document_type": d.document_type,
                    "verification_status": d.verification_status,
                    "citizen_confirmed": bool(d.citizen_confirmed),
                    "extracted_data": json.loads(d.extracted_data_json) if d.extracted_data_json else None,
                    "uploaded_at": d.uploaded_at.isoformat() if d.uploaded_at else None,
                }
                for d in docs
            ],
        })
    finally:
        db.close()


# STANDALONE DOCUMENT UPLOAD WITH OCR
@cases_bp.route("/documents", methods=["POST"])
def upload_standalone_document():
    if "file" not in request.files:
        return jsonify({"success": False, "error": "File is required"}), 400
    uploaded_file = request.files["file"]
    if not uploaded_file.filename:
        return jsonify({"success": False, "error": "Select a file"}), 400

    filename = secure_filename(uploaded_file.filename)
    if "." not in filename:
        return jsonify({"success": False, "error": "Invalid file type"}), 400
    extension = filename.rsplit(".", 1)[1].lower()
    if extension not in ALLOWED_EXTENSIONS:
        return jsonify({"success": False, "error": "Only PDF, PNG, JPG and JPEG files are allowed"}), 400

    content = uploaded_file.read(MAX_FILE_SIZE + 1)
    if len(content) > MAX_FILE_SIZE:
        return jsonify({"success": False, "error": "Maximum file size is 5 MB"}), 413
    if not content:
        return jsonify({"success": False, "error": "Empty file"}), 400

    requester_id = get_optional_user_id()
    case_ref = (request.form.get("case_reference") or "").strip()

    db = SessionLocal()
    saved_path = None
    try:
        case_id = None
        if case_ref:
            c = db.query(Case).filter(Case.case_reference == case_ref).first()
            if c:
                case_id = c.id

        folder = os.path.join("uploads", "documents")
        os.makedirs(folder, exist_ok=True)
        saved_path = os.path.join(folder, f"{uuid.uuid4()}.{extension}")
        with open(saved_path, "wb") as f:
            f.write(content)

        ocr_result = extract_document_fields(content, extension, filename)
        doc = Document(
            case_id=case_id,
            user_id=requester_id,
            document_name=filename,
            document_type=ocr_result.get("detected_document_type"),
            file_path=saved_path,
            verification_status="Uploaded - OCR not confirmed",
            extracted_data_json=json.dumps(ocr_result, ensure_ascii=False),
            citizen_confirmed=False,
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)

        return jsonify({
            "success": True,
            "document": {
                "id": doc.id,
                "case_id": doc.case_id,
                "name": doc.document_name,
                "document_type": doc.document_type,
                "verification_status": doc.verification_status,
                "citizen_confirmed": False,
                "extracted_data": ocr_result,
                "uploaded_at": doc.uploaded_at.isoformat() if doc.uploaded_at else None,
            },
        }), 201
    except Exception as exc:
        db.rollback()
        if saved_path and os.path.exists(saved_path):
            os.remove(saved_path)
        print("Standalone document upload error:", str(exc))
        return jsonify({"success": False, "error": "Could not upload document"}), 500
    finally:
        db.close()


# CITIZEN CONFIRMATION OF OCR-EXTRACTED DOCUMENT DETAILS
@cases_bp.route("/documents/<int:doc_id>/confirm", methods=["POST"])
def confirm_document_details(doc_id):
    data = request.get_json(silent=True) or {}
    requester_id = get_optional_user_id()
    db = SessionLocal()
    try:
        doc = db.query(Document).filter(Document.id == doc_id).first()
        if not doc:
            return jsonify({"success": False, "error": "Document not found"}), 404
        if doc.user_id is not None and doc.user_id != requester_id:
            return jsonify({"success": False, "error": "Access denied"}), 403

        existing = json.loads(doc.extracted_data_json) if doc.extracted_data_json else {}
        if isinstance(data.get("extracted_fields"), dict):
            existing["extracted_fields"] = data["extracted_fields"]
        if data.get("document_type"):
            doc.document_type = str(data["document_type"])[:60]
            existing["detected_document_type"] = doc.document_type

        doc.extracted_data_json = json.dumps(existing, ensure_ascii=False)
        doc.citizen_confirmed = True
        # Never automatically mark as Officially verified
        doc.verification_status = "Citizen confirmed"
        db.commit()
        db.refresh(doc)

        return jsonify({
            "success": True,
            "document": {
                "id": doc.id,
                "name": doc.document_name,
                "document_type": doc.document_type,
                "verification_status": doc.verification_status,
                "citizen_confirmed": True,
                "extracted_data": existing,
            },
        })
    finally:
        db.close()
