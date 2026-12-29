import base64
from flask import Blueprint, jsonify, request

from services.guided_app_service import (
    analyze_guided_screen,
    get_session,
    process_action,
    start_session,
    stop_session,
)
from services.tts_service import text_to_speech_with_metadata

guided_app_bp = Blueprint("guided_app", __name__)

MAX_SCREENSHOT_BYTES = 4 * 1024 * 1024


def _maybe_tts(text: str | None, include_audio: bool) -> str | None:
    if not include_audio or not text:
        return None
    try:
        lang_code = (
            "te-IN"
            if any("\u0c00" <= ch <= "\u0c7f" for ch in text)
            else "en-IN"
        )
        tts_res = text_to_speech_with_metadata(text, lang_code)
        return base64.b64encode(tts_res["audio_bytes"]).decode("utf-8")
    except Exception:
        return None


@guided_app_bp.route("/session/start", methods=["POST"])
def api_start_session():
    data = request.get_json(silent=True) or {}
    language = data.get("language")
    user_goal = data.get("user_goal")
    include_audio = bool(data.get("include_audio", False))

    session = start_session(language=language, user_goal=user_goal)
    audio_b64 = _maybe_tts(session.get("last_spoken_instruction"), include_audio)
    return jsonify({
        "success": True,
        "session": session,
        "audio": audio_b64,
        "audio_format": "wav" if audio_b64 else None,
    })


@guided_app_bp.route("/session/<session_id>", methods=["GET"])
def api_get_session(session_id: str):
    session = get_session(session_id)
    if not session:
        return jsonify({"success": False, "error": "Session not found"}), 404
    return jsonify({"success": True, "session": session})


@guided_app_bp.route("/session/action", methods=["POST"])
def api_session_action():
    data = request.get_json(silent=True) or {}
    session_id = data.get("session_id", "")
    action = data.get("action")
    message = data.get("message")
    language = data.get("language")
    service_type = data.get("service_type")
    include_audio = bool(data.get("include_audio", False))

    session = process_action(
        session_id=session_id,
        action=action,
        message=message,
        language=language,
        service_type=service_type,
    )
    audio_b64 = _maybe_tts(session.get("last_spoken_instruction"), include_audio)
    return jsonify({
        "success": True,
        "session": session,
        "audio": audio_b64,
        "audio_format": "wav" if audio_b64 else None,
    })


@guided_app_bp.route("/session/analyze", methods=["POST"])
def api_session_analyze():
    data = request.get_json(silent=True) or {}
    raw_b64 = (data.get("image_base64") or "").strip()
    mime_type = "image/jpeg"
    if raw_b64.startswith("data:") and "," in raw_b64:
        header, raw_b64 = raw_b64.split(",", 1)
        if "image/png" in header:
            mime_type = "image/png"

    if not raw_b64:
        return jsonify({"success": False, "error": "Screenshot image is required"}), 400

    try:
        image_bytes = base64.b64decode(raw_b64)
    except Exception:
        return jsonify({"success": False, "error": "Invalid image data"}), 400

    if len(image_bytes) > MAX_SCREENSHOT_BYTES:
        return jsonify({"success": False, "error": "Screenshot exceeds 4 MB limit"}), 413

    include_audio = bool(data.get("include_audio", False))
    result = analyze_guided_screen(
        session_id=data.get("session_id"),
        image_bytes=image_bytes,
        mime_type=mime_type,
        user_message=data.get("user_message", ""),
        language=data.get("language"),
    )
    spoken = (result.get("analysis") or {}).get("spoken_instruction")
    audio_b64 = _maybe_tts(spoken, include_audio)

    return jsonify({
        "success": True,
        "analysis": result["analysis"],
        "session": result["session"],
        "audio": audio_b64,
        "audio_format": "wav" if audio_b64 else None,
    })


@guided_app_bp.route("/session/stop", methods=["POST"])
def api_stop_session():
    data = request.get_json(silent=True) or {}
    stop_session(data.get("session_id"))
    return jsonify({"success": True})
