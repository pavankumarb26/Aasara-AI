import base64
from flask import Blueprint, jsonify, request
from services.tts_service import text_to_speech_with_metadata
from services.visual_guide_service import analyze_screen_frame, clear_session

visual_guide_bp = Blueprint("visual_guide", __name__)

MAX_SCREENSHOT_BYTES = 4 * 1024 * 1024


@visual_guide_bp.route("/analyze", methods=["POST"])
def analyze_screen():
    """
    Analyze a single shared-screen frame (multipart 'screenshot' or JSON 'image_base64').
    Screenshots are processed in memory only and never stored permanently.
    """
    image_bytes = None
    mime_type = "image/jpeg"
    session_id = None
    user_goal = ""
    user_message = ""
    language = "Telugu"
    mode = "guide"
    include_audio = False

    if request.files and "screenshot" in request.files:
        f = request.files["screenshot"]
        image_bytes = f.read(MAX_SCREENSHOT_BYTES + 1)
        mime_type = f.mimetype or "image/jpeg"
        session_id = request.form.get("session_id")
        user_goal = request.form.get("user_goal", "")
        user_message = request.form.get("user_message", "")
        language = request.form.get("language", "Telugu")
        mode = request.form.get("mode", "guide")
        include_audio = request.form.get("include_audio", "false").lower() == "true"
    else:
        data = request.get_json(silent=True) or {}
        raw_b64 = (data.get("image_base64") or "").strip()
        if raw_b64.startswith("data:") and "," in raw_b64:
            header, raw_b64 = raw_b64.split(",", 1)
            if "image/png" in header:
                mime_type = "image/png"
        if raw_b64:
            try:
                image_bytes = base64.b64decode(raw_b64)
            except Exception:
                return jsonify({"success": False, "error": "Invalid image data"}), 400
        session_id = data.get("session_id")
        user_goal = data.get("user_goal", "")
        user_message = data.get("user_message", "")
        language = data.get("language", "Telugu")
        mode = data.get("mode", "guide")
        include_audio = bool(data.get("include_audio", False))

    if not image_bytes:
        return jsonify({"success": False, "error": "Screenshot image is required"}), 400
    if len(image_bytes) > MAX_SCREENSHOT_BYTES:
        return jsonify({"success": False, "error": "Screenshot exceeds 4 MB limit"}), 413

    analysis = analyze_screen_frame(
        image_bytes=image_bytes,
        mime_type=mime_type,
        session_id=session_id,
        user_goal=user_goal,
        user_message=user_message,
        language=language,
        mode=mode,
    )

    audio_b64 = None
    if include_audio and analysis.get("spoken_instruction"):
        try:
            lang_code = (
                "te-IN"
                if any("\u0c00" <= ch <= "\u0c7f" for ch in analysis["spoken_instruction"])
                else "en-IN"
            )
            tts_res = text_to_speech_with_metadata(analysis["spoken_instruction"], lang_code)
            audio_b64 = base64.b64encode(tts_res["audio_bytes"]).decode("utf-8")
        except Exception:
            audio_b64 = None

    return jsonify({
        "success": True,
        "analysis": analysis,
        "audio": audio_b64,
        "audio_format": "wav" if audio_b64 else None,
    })


@visual_guide_bp.route("/session/stop", methods=["POST"])
def stop_session():
    data = request.get_json(silent=True) or {}
    clear_session(data.get("session_id"))
    return jsonify({"success": True})
