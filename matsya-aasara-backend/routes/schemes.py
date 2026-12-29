import json
import os
import re
import uuid
from werkzeug.utils import secure_filename
from flask import Blueprint, jsonify, request
from routes.voice import _synthesize_safe
from services.ai_provider import get_providers_status
from services.auth_service import get_optional_user_id
from services.knowledge_service import (
    evaluate_eligibility,
    get_next_scheme_question,
    get_scheme_by_id,
    get_schemes_kb,
    list_categories,
    match_schemes_by_profile,
    search_schemes,
)
from services.ocr_service import extract_document_fields
from services.orchestrator import extract_facts, process_turn

schemes_bp = Blueprint("schemes", __name__)

ALLOWED_DOC_EXTS = {"pdf", "jpg", "jpeg", "png"}
MAX_DOC_BYTES = 10 * 1024 * 1024  # 10 MB
UPLOAD_ROOT = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "data",
    "scheme_uploads",
)
_DOC_INDEX_FILE = os.path.join(UPLOAD_ROOT, "_metadata.json")


def _load_upload_meta() -> dict:
    try:
        with open(_DOC_INDEX_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, dict) else {}
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def _save_upload_meta(meta: dict) -> None:
    os.makedirs(UPLOAD_ROOT, exist_ok=True)
    with open(_DOC_INDEX_FILE, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)


def _doc_scope_key(scheme_id: str, client_session: str | None = None) -> str:
    uid = get_optional_user_id()
    owner = f"u{uid}" if uid else f"s{re.sub(r'[^a-zA-Z0-9_-]', '', client_session or 'anon')[:32]}"
    return f"{owner}:{scheme_id}"


def _verify_uploaded_document(expected_name: str, ocr_result: dict, profile: dict, language: str) -> tuple[str, str, str]:
    """
    Honest OCR-assisted preliminary verification (never claims official authentication).
    Returns (status, message_en, message_te) where status in {'verified', 'issue', 'manual_review'}.
    """
    ocr_status = ocr_result.get("ocr_status")
    detected_type = str(ocr_result.get("detected_document_type") or "").strip()
    fields = ocr_result.get("extracted_fields") or {}

    if ocr_status != "extracted_unconfirmed":
        return (
            "manual_review",
            "File uploaded safely. Automatic OCR could not read text clearly (scan may be blurry or OCR unavailable). Please review manually or upload a clearer copy.",
            "ఫైల్ అప్‌లోడ్ అయింది. ఆటోమేటిక్ OCR టెక్స్ట్‌ను స్పష్టంగా చదవలేకపోయింది. దయచేసి స్పష్టమైన కాపీని అప్‌లోడ్ చేయండి లేదా మాన్యువల్‌గా తనిఖీ చేయండి.",
        )

    expected_low = expected_name.lower()
    detected_low = detected_type.lower()
    doc_keywords = {
        "aadhaar": ("aadhaar", "aadhar", "uidai", "unique identification"),
        "bank": ("bank", "passbook", "account", "ifsc", "statement"),
        "income": ("income", "revenue", "tahsildar", "mro"),
        "caste": ("caste", "community", "sc", "st", "bc"),
        "residence": ("residence", "nativity", "domicile", "address"),
        "death": ("death", "demise", "registrar"),
        "fisherman": ("fisherman", "fisher", "fisheries", "nfdp", "boat"),
        "ration": ("ration", "rice card", "food", "pds"),
        "rice": ("ration", "rice card", "food", "pds"),
        "sadarem": ("sadarem", "disability", "udid", "medical board"),
        "mark": ("mark", "memo", "ssc", "intermediate", "certificate", "degree"),
        "photo": ("photo", "passport", "portrait", "image"),
    }

    matched_family = None
    for family, kws in doc_keywords.items():
        if family in expected_low:
            matched_family = kws
            break

    type_matches = True
    if matched_family and detected_low and "unknown" not in detected_low:
        type_matches = any(k in detected_low for k in matched_family)

    if not type_matches:
        return (
            "issue",
            f"Uploaded file appears to be '{detected_type}', which does not match '{expected_name}'. Please upload the correct document.",
            f"అప్‌లోడ్ చేసిన పత్రం '{detected_type}' లాగా కనిపిస్తోంది, ఇది '{expected_name}' కు సరిపోలడం లేదు. దయచేసి సరైన పత్రాన్ని అప్‌లోడ్ చేయండి.",
        )

    # Check minimum readable fields (for non-photo docs)
    if "photo" not in expected_low and len(fields) == 0:
        return (
            "issue",
            "Required text fields could not be found in this document. Please upload a complete, clear copy.",
            "ఈ పత్రంలో అవసరమైన వివరాలు కనిపించడం లేదు. దయచేసి స్పష్టమైన, పూర్తి పత్రాన్ని అప్‌లోడ్ చేయండి.",
        )

    return (
        "verified",
        f"Preliminary check passed: detected as '{detected_type}' with readable fields. (AI-assisted check only — not official government authentication.)",
        f"ప్రాథమిక తనిఖీ పూర్తయింది: '{detected_type}' గా గుర్తించబడింది మరియు వివరాలు చదవగలిగేలా ఉన్నాయి. (ఇది AI సహాయక తనిఖీ మాత్రమే — అధికారిక ధృవీకరణ కాదు.)",
    )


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


@schemes_bp.route("/assistant/profile", methods=["POST"])
def extract_assistant_profile():
    data = request.get_json(silent=True) or {}
    message = (data.get("message") or "").strip()
    existing = data.get("profile") or {}
    language = (data.get("language") or "Telugu").strip()

    if not message:
        return jsonify({"success": False, "error": "Message is required"}), 400

    updated = extract_facts(message, existing)
    next_q = get_next_scheme_question(updated, language)
    return jsonify({
        "success": True,
        "profile": updated,
        "next_question": next_q,
        "ready_to_match": bool(updated.get("occupation") and (updated.get("age") is not None or updated.get("annual_income") is not None)),
    })


@schemes_bp.route("/assistant/chat", methods=["POST"])
def schemes_assistant_chat():
    """
    Backward-compatible wrapper that delegates directly to the shared
    orchestrator.process_turn() and voice._synthesize_safe() pipeline.
    """
    data = request.get_json(silent=True) or {}
    message = (data.get("message") or "").strip()
    language = (data.get("language") or "Telugu").strip()
    existing_profile = data.get("profile") or {}
    history = data.get("history") or []
    include_audio = bool(data.get("include_audio", True))

    if not message:
        return jsonify({"success": False, "error": "Message is required"}), 400

    result = process_turn(
        user_message=message,
        history=history,
        primary_category="schemes",
        existing_facts=existing_profile,
        preferred_language=language,
    )
    audio_b64 = _synthesize_safe(result["response"], result["language"]) if include_audio else None

    return jsonify({
        "success": True,
        "response": result["response"],
        "profile": result["facts"],
        "next_question": result.get("next_question"),
        "ready_to_match": result.get("next_question") is None,
        "scheme_match": result.get("scheme_match"),
        "language": result["language"],
        "provider_used": result["provider_used"],
        "audio": audio_b64,
        "audio_format": "wav" if audio_b64 else None,
    })


@schemes_bp.route("/match", methods=["POST"])
def match_schemes():
    payload = request.get_json(silent=True) or {}
    language = (payload.get("language") or "English").strip()
    facts = payload.get("profile") if isinstance(payload.get("profile"), dict) else payload
    return jsonify(match_schemes_by_profile(facts, language=language))


@schemes_bp.route("/<scheme_id>/checklist", methods=["GET"])
def scheme_checklist(scheme_id):
    scheme = get_scheme_by_id(scheme_id)
    if not scheme:
        return jsonify({"success": False, "error": "Scheme not found"}), 404
    raw_docs = scheme.get("required_documents") or []
    client_session = request.args.get("session_id") or request.headers.get("X-Session-Id")
    language = (request.args.get("language") or "English").strip()
    is_te = language == "Telugu"
    scope = _doc_scope_key(scheme_id, client_session)
    saved_map = _load_upload_meta().get(scope, {})

    checklist = []
    counts = {"total": len(raw_docs), "uploaded": 0, "verified": 0, "issues": 0, "manual_review": 0, "missing": 0}
    for idx, doc in enumerate(raw_docs):
        doc_key = f"doc-{idx + 1}"
        doc_name = doc if isinstance(doc, str) else doc.get("name", f"Document {idx + 1}")
        saved = saved_map.get(doc_key)
        if saved:
            counts["uploaded"] += 1
            st = saved.get("status", "manual_review")
            if st == "verified":
                counts["verified"] += 1
            elif st == "issue":
                counts["issues"] += 1
            else:
                counts["manual_review"] += 1
        else:
            counts["missing"] += 1

        checklist.append({
            "id": doc_key,
            "name": doc_name,
            "mandatory": True,
            "why_required": (
                "పథకం అర్హత ధృవీకరణ కోసం సంబంధిత శాఖకు అవసరం."
                if is_te
                else "Required by the concerned department for eligibility verification."
            ),
            "status": saved.get("status", "not_uploaded") if saved else "not_uploaded",
            "filename": saved.get("filename") if saved else None,
            "upload_id": saved.get("upload_id") if saved else None,
            "detected_document_type": saved.get("detected_document_type") if saved else None,
            "extracted_fields": saved.get("extracted_fields") if saved else {},
            "message": (saved.get("message_te") if is_te else saved.get("message_en")) if saved else None,
            "message_en": saved.get("message_en") if saved else None,
            "message_te": saved.get("message_te") if saved else None,
        })

    pct = round((counts["verified"] / counts["total"]) * 100) if counts["total"] else 0
    return jsonify({
        "success": True,
        "scheme_id": scheme_id,
        "scheme_name": scheme.get("name"),
        "scheme_name_te": scheme.get("name_te"),
        "checklist": checklist,
        "summary": {**counts, "completion_pct": pct},
        "disclaimer": (
            "ఇది AI సహాయక ప్రాథమిక పత్ర తనిఖీ మాత్రమే — అధికారిక ప్రభుత్వ ధృవీకరణ లేదా ఆమోదం కాదు."
            if is_te
            else "AI-assisted preliminary document check only — not official government authentication or approval."
        ),
    })


@schemes_bp.route("/<scheme_id>/documents", methods=["POST"])
def upload_scheme_document(scheme_id):
    scheme = get_scheme_by_id(scheme_id)
    if not scheme:
        return jsonify({"success": False, "error": "Scheme not found"}), 404

    if "file" not in request.files:
        return jsonify({"success": False, "error": "File is required"}), 400
    file_obj = request.files["file"]
    if not file_obj or not file_obj.filename:
        return jsonify({"success": False, "error": "No file selected"}), 400

    safe_orig = secure_filename(file_obj.filename) or "document"
    ext = safe_orig.rsplit(".", 1)[-1].lower() if "." in safe_orig else ""
    if ext not in ALLOWED_DOC_EXTS:
        return jsonify({
            "success": False,
            "error": "Unsupported file format. Only PDF, JPG, JPEG, and PNG files are allowed.",
        }), 400

    file_bytes = file_obj.read()
    if not file_bytes:
        return jsonify({"success": False, "error": "Uploaded file is empty."}), 400
    if len(file_bytes) > MAX_DOC_BYTES:
        return jsonify({"success": False, "error": "File is too large. Maximum allowed size is 10 MB."}), 400

    doc_key = (request.form.get("doc_id") or "").strip() or "doc-1"
    doc_name = (request.form.get("doc_name") or "").strip() or "Required Document"
    language = (request.form.get("language") or "English").strip()
    client_session = request.form.get("session_id") or request.headers.get("X-Session-Id")
    try:
        profile = json.loads(request.form.get("profile") or "{}")
    except json.JSONDecodeError:
        profile = {}

    scope = _doc_scope_key(scheme_id, client_session)
    safe_dir = os.path.join(UPLOAD_ROOT, re.sub(r"[^a-zA-Z0-9_-]", "_", scope))
    os.makedirs(safe_dir, exist_ok=True)
    upload_id = uuid.uuid4().hex[:12]
    stored_path = os.path.join(safe_dir, f"{upload_id}_{safe_orig}")

    with open(stored_path, "wb") as f:
        f.write(file_bytes)

    ocr_result = extract_document_fields(file_bytes, ext, safe_orig)
    status, msg_en, msg_te = _verify_uploaded_document(doc_name, ocr_result, profile, language)

    all_meta = _load_upload_meta()
    scope_map = all_meta.setdefault(scope, {})
    # Remove previous file if replacing
    prev = scope_map.get(doc_key)
    if prev and prev.get("stored_path") and os.path.exists(prev["stored_path"]):
        try:
            os.remove(prev["stored_path"])
        except OSError:
            pass

    scope_map[doc_key] = {
        "upload_id": upload_id,
        "doc_name": doc_name,
        "filename": safe_orig,
        "stored_path": stored_path,
        "status": status,
        "detected_document_type": ocr_result.get("detected_document_type"),
        "extracted_fields": ocr_result.get("extracted_fields") or {},
        "message_en": msg_en,
        "message_te": msg_te,
    }
    _save_upload_meta(all_meta)

    return jsonify({
        "success": True,
        "item": {
            "id": doc_key,
            "name": doc_name,
            "status": status,
            "filename": safe_orig,
            "upload_id": upload_id,
            "detected_document_type": ocr_result.get("detected_document_type"),
            "extracted_fields": ocr_result.get("extracted_fields") or {},
            "message": msg_te if language == "Telugu" else msg_en,
            "message_en": msg_en,
            "message_te": msg_te,
        },
    })


@schemes_bp.route("/<scheme_id>/documents/<doc_key>", methods=["DELETE"])
def delete_scheme_document(scheme_id, doc_key):
    client_session = request.args.get("session_id") or request.headers.get("X-Session-Id")
    scope = _doc_scope_key(scheme_id, client_session)
    all_meta = _load_upload_meta()
    scope_map = all_meta.get(scope, {})
    prev = scope_map.pop(doc_key, None)
    if prev and prev.get("stored_path") and os.path.exists(prev["stored_path"]):
        try:
            os.remove(prev["stored_path"])
        except OSError:
            pass
    if prev is not None:
        all_meta[scope] = scope_map
        _save_upload_meta(all_meta)
    return jsonify({"success": True, "deleted": prev is not None})
