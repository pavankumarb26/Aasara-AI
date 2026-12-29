import json
import os
import re
import uuid
from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types
from services.ai_provider import _is_in_cooldown, _set_cooldown
from services.tts_cleaner import clean_text_for_tts

# Ephemeral in-memory step tracker (never stores screenshots or sensitive PII)
_GUIDE_SESSIONS: dict[str, dict] = {}

SENSITIVE_KEYWORDS = ("password", "otp", "pin", "cvv", "atm", "secret")

VISION_SYSTEM_PROMPT = """
You are AASARA VISUAL GUIDE, a kind, patient digital government application assistant sitting beside a citizen in Andhra Pradesh.
You are looking at a screenshot of the citizen's shared screen (a government portal, scholarship form, pension form, MeeSeva, etc.).

YOUR TASK:
Give ONE clear, exact next step at a time based strictly on what is visible in the screenshot.

STRICT RULES:
1. Identify the current webpage/portal and task.
2. Pick the SINGLE next target element (input field, dropdown, checkbox, radio button, or button) the citizen should interact with right now.
3. If an error message is visible on screen, prioritize explaining the error and how to fix it.
4. NEVER ask the user for passwords, OTPs, PINs, or CVV numbers. If a password/OTP field is on screen, tell the user to enter it privately themselves.
5. NEVER automatically tell the user to click Final Submit, Make Payment, or Accept Legal Declaration without explicitly asking them to review and confirm first.
6. COORDINATES: Return `bbox_norm` as [ymin, xmin, ymax, xmax] in 0..1000 normalized coordinates ONLY if you can clearly see the target element on screen. If you are not sure of its exact position, set `bbox_norm` to null and ask a clarification question instead of guessing!
7. LANGUAGE:
   - If language is "Telugu": write `instruction` and `spoken_instruction` in simple, respectful Telugu (e.g. "ఇప్పుడు Applicant Name అనే బాక్స్‌పై క్లిక్ చేయండి. మీ ఆధార్ కార్డులో ఉన్న పేరును నమోదు చేయండి.").
   - If language is "Tenglish": write in clear natural Tenglish.
   - If language is "English": write in simple, clear English.
8. Return ONLY a valid JSON object matching this exact schema:
{
  "page_description": "string",
  "current_task": "string",
  "step_number": 1,
  "estimated_total_steps": 5,
  "step_completed_from_previous": false,
  "target_element": {
    "label": "string",
    "element_type": "input | dropdown | button | checkbox | radio | upload | link | none",
    "location_description": "string",
    "bbox_norm": [ymin, xmin, ymax, xmax] or null,
    "confidence": 0.0
  },
  "suggested_action": "click | type | select | upload | review | clarify",
  "what_to_enter": "string or null",
  "required_format": "string or null",
  "instruction": "string",
  "spoken_instruction": "string",
  "error_detected": {
    "has_error": false,
    "message": null,
    "resolution": null
  },
  "requires_explicit_confirmation": false,
  "clarification_question": null
}
"""


def get_or_create_session(session_id: str | None) -> tuple[str, dict]:
    sid = (session_id or "").strip() or uuid.uuid4().hex[:12]
    if sid not in _GUIDE_SESSIONS:
        _GUIDE_SESSIONS[sid] = {
            "step_number": 0,
            "steps_history": [],
            "last_page": None,
        }
    return sid, _GUIDE_SESSIONS[sid]


def clear_session(session_id: str | None):
    if session_id and session_id in _GUIDE_SESSIONS:
        _GUIDE_SESSIONS.pop(session_id, None)


def _fallback_response(reason: str, language: str, step_num: int) -> dict:
    if language == "Telugu":
        instr = f"స్క్రీన్ విశ్లేషణ తాత్కాలికంగా అందుబాటులో లేదు ({reason}). దయచేసి దరఖాస్తులోని తదుపరి ఫీల్డ్‌ను తనిఖీ చేసి మళ్ళీ ప్రయత్నించండి."
    else:
        instr = f"Screen analysis is temporarily unavailable ({reason}). Please check the next visible field on your screen and try again."
    return {
        "page_description": "Shared browser screen",
        "current_task": "Manual review",
        "step_number": max(1, step_num),
        "estimated_total_steps": max(1, step_num),
        "step_completed_from_previous": False,
        "target_element": {
            "label": "None",
            "element_type": "none",
            "location_description": "Unable to analyze automatically right now",
            "bbox_norm": None,
            "confidence": 0.0,
        },
        "suggested_action": "clarify",
        "what_to_enter": None,
        "required_format": None,
        "instruction": instr,
        "spoken_instruction": clean_text_for_tts(instr),
        "error_detected": {"has_error": False, "message": None, "resolution": None},
        "requires_explicit_confirmation": False,
        "clarification_question": instr,
        "provider_unavailable": True,
    }


def analyze_screen_frame(
    image_bytes: bytes,
    mime_type: str = "image/jpeg",
    session_id: str | None = None,
    user_goal: str = "",
    user_message: str = "",
    language: str = "Telugu",
    mode: str = "guide",
) -> dict:
    """
    Analyze a single shared-screen frame using Gemini Vision and return
    structured step-by-step guidance. Never persists screenshots.
    """
    sid, session = get_or_create_session(session_id)
    next_step_num = session["step_number"] + 1

    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not gemini_key:
        res = _fallback_response("GEMINI_API_KEY is not configured", language, next_step_num)
        res["session_id"] = sid
        return res

    cooling, reason = _is_in_cooldown("gemini")
    if cooling:
        res = _fallback_response(reason or "AI quota cooldown active", language, next_step_num)
        res["session_id"] = sid
        return res

    recent_steps = session["steps_history"][-4:]
    context_prompt = (
        f"Language: {language}\n"
        f"Interaction Mode: {mode}\n"
        f"Current Step Number: {next_step_num}\n"
        f"Citizen Goal: {user_goal or 'Complete the government application shown on screen'}\n"
        f"Citizen Question / Note: {user_message or 'None'}\n"
        f"Previous Steps Completed: {json.dumps(recent_steps, ensure_ascii=False)}\n"
        "Analyze the attached screenshot and return ONLY the JSON object."
    )

    try:
        model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
        client = genai.Client(
            api_key=gemini_key,
            http_options=genai_types.HttpOptions(timeout=22000),
        )
        response = client.models.generate_content(
            model=model,
            contents=[
                genai_types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
                context_prompt,
            ],
            config=genai_types.GenerateContentConfig(
                system_instruction=VISION_SYSTEM_PROMPT,
                temperature=0.2,
                max_output_tokens=650,
            ),
        )
        raw = (response.text or "").strip()
        if raw.startswith("```"):
            raw = re.sub(r"^```[a-zA-Z]*\n?", "", raw)
            raw = raw.rstrip("`").strip()

        parsed = json.loads(raw)
        if not isinstance(parsed, dict):
            raise ValueError("Invalid JSON structure")

        # Validate bbox_norm strictly: must be 4 numbers in 0..1000 with ymin < ymax and xmin < xmax
        target = parsed.get("target_element") or {}
        bbox = target.get("bbox_norm")
        valid_bbox = None
        if isinstance(bbox, list) and len(bbox) == 4:
            try:
                y1, x1, y2, x2 = [float(v) for v in bbox]
                if 0 <= y1 < y2 <= 1000 and 0 <= x1 < x2 <= 1000:
                    valid_bbox = [round(y1, 1), round(x1, 1), round(y2, 1), round(x2, 1)]
            except (TypeError, ValueError):
                valid_bbox = None
        target["bbox_norm"] = valid_bbox
        parsed["target_element"] = target

        # Safety check: never ask for passwords/OTPs
        label_low = str(target.get("label", "")).lower()
        if any(k in label_low for k in SENSITIVE_KEYWORDS):
            parsed["what_to_enter"] = "Enter privately yourself (Aasara AI never collects passwords or OTPs)."

        # Ensure clean spoken instruction
        spoken = parsed.get("spoken_instruction") or parsed.get("instruction") or ""
        parsed["spoken_instruction"] = clean_text_for_tts(spoken)
        parsed["provider_unavailable"] = False
        parsed["session_id"] = sid

        # Update ephemeral step tracker
        session["step_number"] = int(parsed.get("step_number") or next_step_num)
        session["last_page"] = parsed.get("page_description")
        session["steps_history"].append({
            "step": session["step_number"],
            "label": target.get("label"),
            "action": parsed.get("suggested_action"),
        })

        return parsed

    except genai_errors.APIError as exc:
        code = getattr(exc, "code", None)
        low = str(exc).lower()
        if code == 429 or "429" in low or "resource_exhausted" in low or "quota" in low:
            _set_cooldown("gemini", 900, "Gemini API quota reached (HTTP 429)", 429)
            res = _fallback_response("Gemini API quota reached (HTTP 429)", language, next_step_num)
        else:
            res = _fallback_response(f"Vision API error ({code or 'unavailable'})", language, next_step_num)
        res["session_id"] = sid
        return res
    except Exception:
        res = _fallback_response("Could not parse screen analysis", language, next_step_num)
        res["session_id"] = sid
        return res
