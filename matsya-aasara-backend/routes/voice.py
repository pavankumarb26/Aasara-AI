import base64
import json
import uuid
from datetime import datetime
from flask import Blueprint, jsonify, request

from database import SessionLocal
from models import Case, FollowUp
from services.auth_service import get_optional_user_id
from services.conversation_service import (
    conversation_exists,
    create_conversation,
    get_all_conversations,
    get_conversation_for_turn,
    get_conversation_messages,
    get_conversation_meta,
    save_turn_atomic,
    update_conversation_context,
)
from services.orchestrator import process_turn
from services.sarvam_service import transcribe_audio
from services.tts_service import text_to_speech, text_to_speech_with_metadata

voice_bp = Blueprint("voice", __name__)


def _tts_language_code(text: str, preferred_language: str | None = None) -> str:
    if (preferred_language or "").strip().lower() in ("telugu", "te", "te-in"):
        return "te-IN"
    return "te-IN" if any("\u0c00" <= ch <= "\u0c7f" for ch in (text or "")) else "en-IN"


def _synthesize_safe(text: str, preferred_language: str | None = None) -> str | None:
    try:
        speech = text_to_speech(text, _tts_language_code(text, preferred_language))
        return base64.b64encode(speech).decode("utf-8")
    except Exception as exc:
        print("TTS optional synthesis failed:", str(exc))
        return None


@voice_bp.route("/conversations", methods=["POST"])
def new_conversation():
    data = request.get_json(silent=True) or {}
    category = (data.get("category") or "").strip().lower() or None
    language = (data.get("language") or "Telugu").strip()
    user_id = get_optional_user_id()
    try:
        conversation_id = create_conversation(
            user_id=user_id,
            category=category,
            language=language,
        )
        return jsonify({
            "success": True,
            "conversation_id": conversation_id,
            "category": category,
        }), 201
    except Exception as e:
        print("Conversation error:", str(e))
        return jsonify({"success": False, "error": "Could not create conversation"}), 500


@voice_bp.route("/transcribe", methods=["POST"])
def transcribe():
    if "audio" not in request.files:
        return jsonify({"error": "Audio file is required"}), 400
    audio = request.files["audio"]
    if not audio.filename:
        return jsonify({"error": "No audio selected"}), 400
    try:
        lang = request.form.get("language") or None
        text = transcribe_audio(audio, language_code=lang)
        return jsonify({"success": True, "transcript": text, "language": lang})
    except Exception as e:
        print("STT error:", str(e))
        return jsonify({"success": False, "error": "Speech recognition failed"}), 502


@voice_bp.route("/tts", methods=["POST"])
def synthesize_tts():
    data = request.get_json(silent=True) or {}
    text = (data.get("text") or "").strip()
    preferred_language = (data.get("language") or "").strip() or None
    if not text:
        return jsonify({"success": False, "error": "Text is required"}), 400
    try:
        lang_code = _tts_language_code(text, preferred_language)
        res = text_to_speech_with_metadata(text, lang_code)
        audio_b64 = base64.b64encode(res["audio_bytes"]).decode("utf-8")
        return jsonify({
            "success": True,
            "audio": audio_b64,
            "audio_format": "wav",
            "language_code": lang_code,
            "cleaned_text": res["cleaned_text"],
            "chunk_count": res["chunk_count"],
        })
    except Exception as exc:
        print("TTS synthesis error:", str(exc))
        return jsonify({"success": False, "error": "Text-to-speech generation failed"}), 502


@voice_bp.route("/chat", methods=["POST"])
def voice_chat():
    if "audio" not in request.files:
        return jsonify({"error": "Audio file is required"}), 400
    audio = request.files["audio"]
    conversation_id = request.form.get("conversation_id")
    category_override = (request.form.get("category") or "").strip().lower() or None

    if not audio.filename:
        return jsonify({"error": "No audio selected"}), 400
    if not conversation_id:
        return jsonify({"error": "Conversation ID is required"}), 400
    try:
        conversation_id = int(conversation_id)
    except ValueError:
        return jsonify({"error": "Invalid conversation ID"}), 400
    if not conversation_exists(conversation_id):
        return jsonify({"error": "Conversation not found"}), 404

    try:
        meta, history = get_conversation_for_turn(conversation_id)
        if meta is None:
            return jsonify({"success": False, "error": "Conversation not found"}), 404
        primary_cat = meta.get("category") or category_override
        preferred_lang = (request.form.get("language") or meta.get("language") or "").strip() or None

        question = transcribe_audio(audio, language_code=preferred_lang)
        if not question or not question.strip():
            return jsonify({"success": False, "error": "Could not understand the audio"}), 422

        result = process_turn(
            user_message=question,
            history=history,
            primary_category=primary_cat,
            existing_facts=meta.get("facts") or {},
            preferred_language=preferred_lang,
        )

        save_turn_atomic(
            conversation_id=conversation_id,
            user_text=question,
            assistant_text=result["response"],
            language=result["language"],
            category=result["primary_category"],
            title=question[:80],
            facts=result["facts"],
            recommended_schemes=result["recommended_schemes"],
            action_plan=result["action_plan"],
        )

        audio_base64 = _synthesize_safe(result["response"], result["language"])

        return jsonify({
            "success": True,
            "conversation_id": conversation_id,
            "transcript": question,
            "response": result["response"],
            "language": result["language"],
            "primary_category": result["primary_category"],
            "detected_category": result["detected_category"],
            "cross_category": result["cross_category"],
            "intent": result["intent"],
            "urgent": result["urgent"],
            "facts": result["facts"],
            "recommended_schemes": result["recommended_schemes"],
            "action_plan": result["action_plan"],
            "suggested_followups": result["suggested_followups"],
            "related_categories": result["related_categories"],
            "provider_used": result["provider_used"],
            "provider_unavailable": result["provider_unavailable"],
            "next_question": result.get("next_question"),
            "scheme_match": result.get("scheme_match"),
            "audio": audio_base64,
            "audio_format": "wav" if audio_base64 else None,
        })
    except Exception as e:
        import traceback
        traceback.print_exc()
        print("Voice chat error:", str(e))
        return jsonify({
            "success": False,
            "error": f"Voice processing failed: {str(e)[:200]}",
        }), 502


@voice_bp.route("/text", methods=["POST"])
def text_chat():
    """Unified text conversation endpoint sharing the exact same orchestrator as voice."""
    data = request.get_json(silent=True) or {}
    message = (data.get("message") or "").strip()
    conversation_id = data.get("conversation_id")
    category_override = (data.get("category") or "").strip().lower() or None
    include_audio = bool(data.get("include_audio", False))

    if not message:
        return jsonify({"success": False, "error": "Message is required"}), 400

    user_id = get_optional_user_id()
    if conversation_id is None:
        conversation_id = create_conversation(user_id=user_id, category=category_override)
    else:
        try:
            conversation_id = int(conversation_id)
        except (ValueError, TypeError):
            return jsonify({"success": False, "error": "Invalid conversation ID"}), 400
        if not conversation_exists(conversation_id):
            return jsonify({"success": False, "error": "Conversation not found"}), 404

    meta, history = get_conversation_for_turn(conversation_id)
    if meta is None:
        return jsonify({"success": False, "error": "Conversation not found"}), 404
    primary_cat = meta.get("category") or category_override
    preferred_lang = (data.get("language") or meta.get("language") or "").strip() or None

    result = process_turn(
        user_message=message,
        history=history,
        primary_category=primary_cat,
        existing_facts=meta.get("facts") or {},
        preferred_language=preferred_lang,
    )

    save_turn_atomic(
        conversation_id=conversation_id,
        user_text=message,
        assistant_text=result["response"],
        language=result["language"],
        category=result["primary_category"],
        title=message[:80],
        facts=result["facts"],
        recommended_schemes=result["recommended_schemes"],
        action_plan=result["action_plan"],
    )

    # Return text immediately without blocking on TTS; frontend fetches TTS async if autoPlay is enabled
    audio_base64 = _synthesize_safe(result["response"], result["language"]) if include_audio else None

    return jsonify({
        "success": True,
        "conversation_id": conversation_id,
        "transcript": message,
        "response": result["response"],
        "language": result["language"],
        "primary_category": result["primary_category"],
        "detected_category": result["detected_category"],
        "cross_category": result["cross_category"],
        "intent": result["intent"],
        "urgent": result["urgent"],
        "facts": result["facts"],
        "recommended_schemes": result["recommended_schemes"],
        "action_plan": result["action_plan"],
        "suggested_followups": result["suggested_followups"],
        "related_categories": result["related_categories"],
        "provider_used": result["provider_used"],
        "provider_unavailable": result["provider_unavailable"],
        "next_question": result.get("next_question"),
        "scheme_match": result.get("scheme_match"),
        "audio": audio_base64,
        "audio_format": "wav" if audio_base64 else None,
    })


@voice_bp.route("/conversations", methods=["GET"])
def list_conversations():
    user_id = get_optional_user_id()
    try:
        conversations = get_all_conversations(user_id=user_id)
        return jsonify({"success": True, "conversations": conversations})
    except Exception as e:
        print("History error:", str(e))
        return jsonify({"success": False, "error": "Could not retrieve conversations"}), 500


@voice_bp.route("/conversations/<int:conversation_id>", methods=["GET"])
def conversation_details(conversation_id):
    try:
        if not conversation_exists(conversation_id):
            return jsonify({"success": False, "error": "Conversation not found"}), 404
        meta = get_conversation_meta(conversation_id) or {}
        messages = get_conversation_messages(conversation_id)
        return jsonify({
            "success": True,
            "conversation_id": conversation_id,
            "meta": meta,
            "messages": messages,
        })
    except Exception as e:
        print("Message history error:", str(e))
        return jsonify({"success": False, "error": "Could not retrieve messages"}), 500


@voice_bp.route("/conversations/<int:conversation_id>/save-case", methods=["POST"])
def save_conversation_as_case(conversation_id):
    if not conversation_exists(conversation_id):
        return jsonify({"success": False, "error": "Conversation not found"}), 404

    data = request.get_json(silent=True) or {}
    meta = get_conversation_meta(conversation_id) or {}
    messages = get_conversation_messages(conversation_id)
    user_id = get_optional_user_id() or meta.get("user_id")

    db = SessionLocal()
    try:
        if meta.get("case_id"):
            existing = db.query(Case).filter(Case.id == meta["case_id"]).first()
            if existing:
                return jsonify({
                    "success": True,
                    "case_reference": existing.case_reference,
                    "case_id": existing.id,
                    "already_exists": True,
                })

        reference = "AS-" + datetime.now().strftime("%Y%m%d") + "-" + uuid.uuid4().hex[:6].upper()
        first_user_msg = next((m["content"] for m in messages if m["role"] == "user"), "Citizen Assistance Case")
        case = Case(
            case_reference=reference,
            user_id=user_id,
            category=meta.get("category") or "assistance",
            title=data.get("title") or meta.get("title") or first_user_msg[:120],
            citizen_name=data.get("citizen_name") or "Citizen",
            fisherman_name=data.get("citizen_name") or "Citizen",
            incident_type=meta.get("category") or "assistance",
            description=first_user_msg,
            location=data.get("location") or (meta.get("facts") or {}).get("location_mentioned") or "Andhra Pradesh",
            collected_facts_json=json.dumps(meta.get("facts") or {}, ensure_ascii=False),
            recommended_schemes_json=json.dumps(meta.get("recommended_schemes") or [], ensure_ascii=False),
            conversation_id=conversation_id,
            status="Guidance Active",
        )
        db.add(case)
        db.flush()

        for step in (meta.get("action_plan") or []):
            db.add(FollowUp(case_id=case.id, action=step, status="Pending"))

        db.commit()
        db.refresh(case)
        update_conversation_context(conversation_id, case_id=case.id)

        return jsonify({
            "success": True,
            "case_reference": case.case_reference,
            "case_id": case.id,
        }), 201
    except Exception as exc:
        db.rollback()
        print("Save case error:", str(exc))
        return jsonify({"success": False, "error": "Could not save case"}), 500
    finally:
        db.close()
