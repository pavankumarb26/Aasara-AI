"""
AASARA AI - Guided Application Assistant Service

Provides a step-by-step government application workflow engine that:
- Asks for preferred language (Telugu / English / Tenglish) before starting
- Disambiguates the exact service (e.g. New Aadhaar Enrolment vs Update vs Appointment)
- Provides verified official URLs only (never invents URLs)
- Tracks step progress, verification status, and user navigation commands
- Reuses services.visual_guide_service.analyze_screen_frame for live screen analysis
- Never stores screenshots permanently or collects OTPs / passwords
"""

from __future__ import annotations

import uuid
from typing import Any

from services.tts_cleaner import clean_text_for_tts
from services.visual_guide_service import analyze_screen_frame

# Ephemeral in-memory session store (no permanent screenshot/PII storage)
_SESSIONS: dict[str, dict[str, Any]] = {}

OFFICIAL_URLS = {
    "uidai_home": "https://uidai.gov.in/",
    "uidai_appointment": "https://bookappointment.uidai.gov.in/",
}

SUPPORTED_LANGUAGES = ("Telugu", "English", "Tenglish")

# Localized UI & step messages
MESSAGES: dict[str, dict[str, str]] = {
    "Telugu": {
        "ask_language": "మార్గదర్శకత్వం కోసం మీరు ఏ భాషను ఇష్టపడతారు? (తెలుగు / English / Tenglish)",
        "ask_aadhaar_service": (
            "తప్పకుండా, నేను మీకు తెలుగులో దశలవారీగా సహాయం చేస్తాను. "
            "మీకు ఏ ఆధార్ సేవ కావాలి? "
            "1) కొత్త ఆధార్ నమోదు (New Aadhaar Enrolment), "
            "2) ఆధార్ వివరాల అప్‌డేట్, "
            "3) ఆధార్ అపాయింట్‌మెంట్ బుకింగ్, "
            "లేదా 4) ఇతర ఆధార్ సేవ?"
        ),
        "new_enrolment_note": (
            "ముఖ్య గమనిక: కొత్త ఆధార్ నమోదుకు బయోమెట్రిక్ (వేలిముద్రలు, ఐరిస్) కోసం "
            "అధీకృత ఆధార్ నమోదు కేంద్రానికి (Aadhaar Enrolment Centre) వెళ్లాలి. "
            "ఆన్‌లైన్‌లో అపాయింట్‌మెంట్ మాత్రమే బుక్ చేయవచ్చు, మొత్తం నమోదు ఆన్‌లైన్‌లో పూర్తి కాదు."
        ),
        "step1_open_url": (
            "మీ ఆధార్ నమోదు ప్రక్రియను ప్రారంభిద్దాం. "
            "ముందుగా అధికారిక UIDAI వెబ్‌సైట్‌ను ఓపెన్ చేయండి: https://uidai.gov.in/ . "
            "కుడివైపు ప్యానెల్‌లో ఉన్న 'Open Website' బటన్‌పై క్లిక్ చేయండి."
        ),
        "step2_share_tab": (
            "వెబ్‌సైట్ ఓపెన్ అయిన తర్వాత, ఆ బ్రౌజర్ ట్యాబ్‌ను నాతో షేర్ చేయండి. "
            "కుడివైపు ఉన్న 'Share Screen / Tab' బటన్‌పై క్లిక్ చేసి UIDAI ట్యాబ్‌ను ఎంచుకోండి."
        ),
        "step3_analyze_prompt": (
            "బాగుంది! ఇప్పుడు 'Analyze Screen' బటన్‌పై క్లిక్ చేయండి. "
            "నేను ప్రస్తుత పేజీని పరిశీలించి తదుపరి మీరు ఎక్కడ క్లిక్ చేయాలో చెప్తాను."
        ),
        "step4_book_portal": (
            "నేరుగా అపాయింట్‌మెంట్ బుక్ చేయడానికి అధికారిక పోర్టల్‌ను ఓపెన్ చేయవచ్చు: "
            "https://bookappointment.uidai.gov.in/ . "
            "ఓపెన్ చేసిన తర్వాత ఆ ట్యాబ్‌ను షేర్ చేసి మళ్ళీ విశ్లేషించండి."
        ),
        "completion_summary": (
            "ఆన్‌లైన్ అపాయింట్‌మెంట్ బుకింగ్ దశ పూర్తయిన తర్వాత గమనించాల్సినవి:\n"
            "• అపాయింట్‌మెంట్ కన్ఫర్మేషన్ స్లిప్ / తేదీ మరియు సమయాన్ని సేవ్ చేసుకోండి.\n"
            "• ఎంచుకున్న ఆధార్ నమోదు కేంద్రానికి సమయానికి వెళ్లండి.\n"
            "• అసలు గుర్తింపు పత్రం (POI) మరియు చిరునామా పత్రం (POA) తీసుకెళ్లండి.\n"
            "• కేంద్రంలో ఫోటో, వేలిముద్రలు మరియు ఐరిస్ స్కాన్ తీసుకుంటారు.\n"
            "గమనిక: అపాయింట్‌మెంట్ బుక్ చేయడం వల్ల ఆధార్ నమోదు పూర్తయినట్లు కాదు. బయోమెట్రిక్ తర్వాత మాత్రమే నమోదు పూర్తవుతుంది."
        ),
        "update_info": (
            "ఆధార్ వివరాల అప్‌డేట్ కోసం అధికారిక UIDAI పోర్టల్‌ను ఓపెన్ చేయండి: https://uidai.gov.in/ . "
            "ఓపెన్ చేసిన తర్వాత ట్యాబ్‌ను షేర్ చేయండి, నేను దశలవారీగా సహాయం చేస్తాను."
        ),
        "other_info": (
            "అధికారిక UIDAI వెబ్‌సైట్‌ను ఓపెన్ చేయండి: https://uidai.gov.in/ . "
            "ట్యాబ్‌ను షేర్ చేసిన తర్వాత మీకు కావలసిన సేవను ఎంచుకోవడంలో నేను సహాయం చేస్తాను."
        ),
        "stopped": "మార్గదర్శకత్వం ఆపివేయబడింది. మీకు ఎప్పుడైనా సహాయం కావాలంటే మళ్ళీ ప్రారంభించవచ్చు.",
        "clarify_help": (
            "పరవాలేదు! ప్రస్తుతం కుడివైపు స్క్రీన్ షేర్ చేసి 'Analyze Screen' క్లిక్ చేయండి. "
            "నేను చిన్న చిన్న దశల్లో మీకు ఏమి చేయాలో స్పష్టంగా చెప్తాను."
        ),
        "what_to_enter_default": (
            "ప్రస్తుతం ఫారమ్ ఫీల్డ్‌ను గుర్తించడానికి దయచేసి స్క్రీన్‌ను షేర్ చేసి విశ్లేషించండి. "
            "ఎప్పుడైనా పాస్‌వర్డ్ లేదా OTPని నాతో షేర్ చేయకండి — వాటిని మీరే స్వయంగా నమోదు చేయండి."
        ),
    },
    "English": {
        "ask_language": "Which language would you prefer for guidance? (Telugu / English / Tenglish)",
        "ask_aadhaar_service": (
            "Sure. I will guide you step by step in English. "
            "Which Aadhaar service do you need? "
            "1) New Aadhaar enrolment, "
            "2) Aadhaar details update, "
            "3) Aadhaar appointment booking, "
            "or 4) Another Aadhaar-related service?"
        ),
        "new_enrolment_note": (
            "Important: New Aadhaar enrolment requires visiting an authorised Aadhaar Enrolment Centre "
            "for biometric verification (fingerprints, iris scan, and photo). "
            "Online services help you book an appointment, but enrolment cannot be completed entirely online."
        ),
        "step1_open_url": (
            "Let's start your Aadhaar enrolment process. "
            "First, open the official UIDAI website: https://uidai.gov.in/ . "
            "Click the 'Open Website' button in the right panel."
        ),
        "step2_share_tab": (
            "After the website opens, share that browser tab with Aasara. "
            "Click 'Share Screen / Tab' on the right and choose the UIDAI browser tab."
        ),
        "step3_analyze_prompt": (
            "Great! Now click 'Analyze Screen'. "
            "I will inspect the actual visible page and tell you exactly what to click next."
        ),
        "step4_book_portal": (
            "To book an appointment directly, you can open the official appointment portal: "
            "https://bookappointment.uidai.gov.in/ . "
            "Once it opens, share that tab and click 'Analyze Screen'."
        ),
        "completion_summary": (
            "Once your online appointment booking is complete, remember:\n"
            "• Save your appointment confirmation, date, and time.\n"
            "• Visit your selected Aadhaar Enrolment Centre on time.\n"
            "• Carry original supporting documents (Proof of Identity & Proof of Address).\n"
            "• At the centre, staff will verify documents and capture biometrics.\n"
            "Note: Booking an appointment does NOT mean Aadhaar enrolment is complete."
        ),
        "update_info": (
            "For Aadhaar details updates, open the official UIDAI website: https://uidai.gov.in/ . "
            "Share the tab once it opens and I will guide you step by step."
        ),
        "other_info": (
            "Open the official UIDAI website: https://uidai.gov.in/ . "
            "Share the tab and I will help you find the exact Aadhaar service you need."
        ),
        "stopped": "Guidance stopped. You can restart anytime when you are ready.",
        "clarify_help": (
            "No problem! Share the current browser tab on the right and click 'Analyze Screen'. "
            "I will break the page down into one simple step at a time."
        ),
        "what_to_enter_default": (
            "Please share the screen and analyze the current page so I can tell you the exact field format. "
            "Never share passwords or OTPs with me — enter them privately yourself."
        ),
    },
    "Tenglish": {
        "ask_language": "Guidance kosam meeku ye language kavali? (Telugu / English / Tenglish)",
        "ask_aadhaar_service": (
            "Sure! Nenu meeku Tenglish lo step-by-step help chesthanu. "
            "Meeku ye Aadhaar service kavali? "
            "1) New Aadhaar enrolment, "
            "2) Aadhaar details update, "
            "3) Aadhaar appointment booking, "
            "leka 4) Inkoka Aadhaar service?"
        ),
        "new_enrolment_note": (
            "Important note: New Aadhaar enrolment ki biometric (fingerprints, iris, photo) kosam "
            "authorised Aadhaar Enrolment Centre ki vellali. "
            "Online lo appointment matrame book cheyochu; complete enrolment online lo avvadu."
        ),
        "step1_open_url": (
            "Mee Aadhaar enrolment process start cheddam. "
            "Munduga official UIDAI website open cheyandi: https://uidai.gov.in/ . "
            "Right panel lo unna 'Open Website' button click cheyandi."
        ),
        "step2_share_tab": (
            "Website open ayyaka, aa browser tab ni naatho share cheyandi. "
            "Right side lo 'Share Screen / Tab' click chesi UIDAI tab select cheyandi."
        ),
        "step3_analyze_prompt": (
            "Super! Ippudu 'Analyze Screen' click cheyandi. "
            "Nenu actual page chusi meeku next ekkada click cheyalo chepthanu."
        ),
        "step4_book_portal": (
            "Direct ga appointment book cheyadaniki official portal open cheyandi: "
            "https://bookappointment.uidai.gov.in/ . "
            "Open ayyaka aa tab share chesi 'Analyze Screen' click cheyandi."
        ),
        "completion_summary": (
            "Online appointment booking complete ayyaka ivi gurthu pettukondi:\n"
            "• Appointment confirmation, date & time save chesukondi.\n"
            "• Selected Aadhaar Enrolment Centre ki time ki vellandi.\n"
            "• Original documents (ID proof & Address proof) teesukellandi.\n"
            "• Centre lo biometric verification & photo teesukuntaru.\n"
            "Note: Appointment book cheste Aadhaar enrolment complete ayinatlu kaadu."
        ),
        "update_info": (
            "Aadhaar details update kosam official UIDAI website open cheyandi: https://uidai.gov.in/ . "
            "Tab share chesaka nenu step-by-step guide chesthanu."
        ),
        "other_info": (
            "Official UIDAI website open cheyandi: https://uidai.gov.in/ . "
            "Tab share cheste meeku kavalsina service find cheyadam lo help chesthanu."
        ),
        "stopped": "Guidance stop chesamu. Meeku kavalsinappudu malli start cheyochu.",
        "clarify_help": (
            "Parledu! Right side lo browser tab share chesi 'Analyze Screen' click cheyandi. "
            "Nenu meeku okko simple step ga clear ga chepthanu."
        ),
        "what_to_enter_default": (
            "Current page share chesi analyze cheyandi, appudu ye field lo em enter cheyalo exact ga chepthanu. "
            "Passwords leka OTPs eppudu naatho share cheyakandi — meere privately enter cheyandi."
        ),
    },
}


def _norm_lang(language: str | None) -> str:
    if not language:
        return "English"
    low = language.strip().lower()
    if low.startswith("tel") and "eng" not in low:
        return "Telugu"
    if "teng" in low:
        return "Tenglish"
    return "English"


def _build_aadhaar_steps(language: str) -> list[dict[str, Any]]:
    m = MESSAGES[language]
    return [
        {
            "step_number": 1,
            "id": "open_uidai",
            "title": "Open Official UIDAI Website",
            "url": OFFICIAL_URLS["uidai_home"],
            "instruction": m["step1_open_url"],
            "expected_action": "Open https://uidai.gov.in/ in a new tab or supported view.",
            "verification_condition": "User opens official UIDAI website.",
            "status": "current",
        },
        {
            "step_number": 2,
            "id": "share_tab",
            "title": "Share Browser Tab",
            "url": OFFICIAL_URLS["uidai_home"],
            "instruction": m["step2_share_tab"],
            "expected_action": "Share the UIDAI browser tab using Screen Capture.",
            "verification_condition": "Screen capture stream is active.",
            "status": "pending",
        },
        {
            "step_number": 3,
            "id": "analyze_home",
            "title": "Analyze Current Page",
            "url": OFFICIAL_URLS["uidai_home"],
            "instruction": m["step3_analyze_prompt"],
            "expected_action": "Click Analyze Screen so Aasara inspects the actual webpage.",
            "verification_condition": "Vision analysis returns next target element.",
            "status": "pending",
        },
        {
            "step_number": 4,
            "id": "book_portal",
            "title": "Open Appointment Portal",
            "url": OFFICIAL_URLS["uidai_appointment"],
            "instruction": m["step4_book_portal"],
            "expected_action": "Navigate to https://bookappointment.uidai.gov.in/ and share tab.",
            "verification_condition": "Appointment booking page is visible and analyzed.",
            "status": "pending",
        },
        {
            "step_number": 5,
            "id": "offline_summary",
            "title": "Offline Enrolment Checklist",
            "url": OFFICIAL_URLS["uidai_appointment"],
            "instruction": m["completion_summary"],
            "expected_action": "Save confirmation details and carry original documents to centre.",
            "verification_condition": "User acknowledges remaining offline biometric steps.",
            "status": "pending",
        },
    ]


def _serialize_session(session: dict[str, Any]) -> dict[str, Any]:
    steps = session["steps"]
    idx = session["current_step_index"]
    current_step = steps[idx] if 0 <= idx < len(steps) else None
    return {
        "session_id": session["session_id"],
        "language": session["language"],
        "workflow": session["workflow"],
        "service_type": session["service_type"],
        "stage": session["stage"],
        "official_url": (current_step or {}).get("url") or session["official_url"],
        "current_step_index": idx,
        "total_steps": len(steps),
        "current_step": current_step,
        "steps": steps,
        "messages": session["messages"],
        "last_instruction": session["last_instruction"],
        "last_spoken_instruction": clean_text_for_tts(session["last_instruction"]),
        "stopped": session["stopped"],
    }


def _add_message(session: dict[str, Any], role: str, text: str) -> None:
    session["messages"].append({"role": role, "text": text})
    if role == "assistant":
        session["last_instruction"] = text


def start_session(language: str | None = None, user_goal: str | None = None) -> dict[str, Any]:
    sid = uuid.uuid4().hex[:12]
    lang = _norm_lang(language)
    m = MESSAGES[lang]
    session: dict[str, Any] = {
        "session_id": sid,
        "language": lang,
        "workflow": "aadhaar",
        "service_type": None,
        "stage": "choose_service" if language else "choose_language",
        "official_url": OFFICIAL_URLS["uidai_home"],
        "steps": _build_aadhaar_steps(lang),
        "current_step_index": 0,
        "messages": [],
        "last_instruction": "",
        "stopped": False,
    }

    if user_goal and user_goal.strip():
        _add_message(session, "user", user_goal.strip())

    if language:
        _add_message(session, "assistant", m["ask_aadhaar_service"])
    else:
        _add_message(session, "assistant", m["ask_language"])

    _SESSIONS[sid] = session
    return _serialize_session(session)


def get_session(session_id: str) -> dict[str, Any] | None:
    s = _SESSIONS.get((session_id or "").strip())
    return _serialize_session(s) if s else None


def stop_session(session_id: str | None) -> bool:
    sid = (session_id or "").strip()
    if sid and sid in _SESSIONS:
        _SESSIONS[sid]["stopped"] = True
        _SESSIONS[sid]["stage"] = "stopped"
        lang = _SESSIONS[sid]["language"]
        _add_message(_SESSIONS[sid], "assistant", MESSAGES[lang]["stopped"])
        return True
    return False


def _sync_step_statuses(session: dict[str, Any]) -> None:
    idx = session["current_step_index"]
    for i, step in enumerate(session["steps"]):
        if i < idx:
            step["status"] = "completed"
        elif i == idx:
            step["status"] = "current"
        else:
            step["status"] = "pending"


def process_action(
    session_id: str,
    action: str | None = None,
    message: str | None = None,
    language: str | None = None,
    service_type: str | None = None,
) -> dict[str, Any]:
    sid = (session_id or "").strip()
    if sid not in _SESSIONS:
        return start_session(language=language or "English", user_goal=message)

    session = _SESSIONS[sid]
    if language:
        lang = _norm_lang(language)
        if lang != session["language"]:
            session["language"] = lang
            # Rebuild step text in new language while preserving index
            old_idx = session["current_step_index"]
            session["steps"] = _build_aadhaar_steps(lang)
            session["current_step_index"] = min(old_idx, len(session["steps"]) - 1)
            _sync_step_statuses(session)

    lang = session["language"]
    m = MESSAGES[lang]
    act = (action or "").strip().lower()
    msg_text = (message or "").strip()

    if msg_text:
        _add_message(session, "user", msg_text)

    # Detect natural voice/text commands
    low_msg = msg_text.lower()
    if not act:
        if any(k in low_msg for k in ("stop guidance", "stop")):
            act = "stop"
        elif any(k in low_msg for k in ("repeat", "మళ్ళీ")):
            act = "repeat"
        elif any(k in low_msg for k in ("go back", "previous", "back", "వెనక్కి")):
            act = "prev"
        elif any(k in low_msg for k in ("next step", "next", "తదుపరి")):
            act = "next"
        elif any(k in low_msg for k in ("don't understand", "dont understand", "confused", "అర్థం కాలేదు")):
            act = "clarify"
        elif any(k in low_msg for k in ("what should i enter", "what to enter", "ఏమి నమోదు")):
            act = "what_to_enter"

    if act == "stop":
        session["stopped"] = True
        session["stage"] = "stopped"
        _add_message(session, "assistant", m["stopped"])
        return _serialize_session(session)

    if act == "repeat":
        _add_message(session, "assistant", session["last_instruction"] or m["step1_open_url"])
        return _serialize_session(session)

    if act == "clarify":
        _add_message(session, "assistant", m["clarify_help"])
        return _serialize_session(session)

    if act == "what_to_enter":
        _add_message(session, "assistant", m["what_to_enter_default"])
        return _serialize_session(session)

    if act == "set_language":
        session["stage"] = "choose_service"
        _add_message(session, "assistant", m["ask_aadhaar_service"])
        return _serialize_session(session)

    if act == "select_service" or (
        session["stage"] == "choose_service"
        and any(k in low_msg for k in ("new", "enrol", "update", "appointment", "other", "1", "2", "3", "4", "కొత్త"))
    ):
        chosen = (service_type or "").strip().lower()
        if not chosen:
            if "new" in low_msg or "enrol" in low_msg or "1" in low_msg or "కొత్త" in low_msg:
                chosen = "new_enrolment"
            elif "update" in low_msg or "2" in low_msg:
                chosen = "update"
            elif "appointment" in low_msg or "3" in low_msg:
                chosen = "appointment"
            else:
                chosen = "other"

        session["service_type"] = chosen
        session["stage"] = "guiding"
        session["current_step_index"] = 0
        _sync_step_statuses(session)

        if chosen == "new_enrolment":
            reply = f"{m['new_enrolment_note']}\n\n{m['step1_open_url']}"
            session["official_url"] = OFFICIAL_URLS["uidai_home"]
        elif chosen == "appointment":
            session["current_step_index"] = 3
            _sync_step_statuses(session)
            session["official_url"] = OFFICIAL_URLS["uidai_appointment"]
            reply = m["step4_book_portal"]
        elif chosen == "update":
            session["official_url"] = OFFICIAL_URLS["uidai_home"]
            reply = m["update_info"]
        else:
            session["official_url"] = OFFICIAL_URLS["uidai_home"]
            reply = m["other_info"]

        _add_message(session, "assistant", reply)
        return _serialize_session(session)

    if act == "next":
        if session["current_step_index"] < len(session["steps"]) - 1:
            session["current_step_index"] += 1
        _sync_step_statuses(session)
        step = session["steps"][session["current_step_index"]]
        session["official_url"] = step["url"]
        _add_message(session, "assistant", step["instruction"])
        return _serialize_session(session)

    if act == "prev":
        if session["current_step_index"] > 0:
            session["current_step_index"] -= 1
        _sync_step_statuses(session)
        step = session["steps"][session["current_step_index"]]
        session["official_url"] = step["url"]
        _add_message(session, "assistant", step["instruction"])
        return _serialize_session(session)

    # Default response if user sent a general message
    if session["stage"] == "choose_service":
        _add_message(session, "assistant", m["ask_aadhaar_service"])
    else:
        step = session["steps"][session["current_step_index"]]
        _add_message(session, "assistant", step["instruction"])
    return _serialize_session(session)


def analyze_guided_screen(
    session_id: str | None,
    image_bytes: bytes,
    mime_type: str = "image/jpeg",
    user_message: str = "",
    language: str | None = None,
) -> dict[str, Any]:
    """Run vision analysis on a live shared-tab screenshot within a guided session."""
    sid = (session_id or "").strip()
    session = _SESSIONS.get(sid)
    lang = _norm_lang(language or (session["language"] if session else "English"))

    goal = "Guide the citizen step by step through the official UIDAI Aadhaar application/appointment portal."
    if session and session.get("service_type") == "new_enrolment":
        goal = "New Aadhaar enrolment guidance & appointment booking on official UIDAI portal."
    elif session and session.get("service_type") == "update":
        goal = "Aadhaar details update on official UIDAI portal."

    analysis = analyze_screen_frame(
        image_bytes=image_bytes,
        mime_type=mime_type,
        session_id=sid or None,
        user_goal=goal,
        user_message=user_message,
        language=lang,
        mode="guide",
    )

    if session:
        instr = analysis.get("instruction") or ""
        if instr:
            _add_message(session, "assistant", instr)

    return {
        "analysis": analysis,
        "session": _serialize_session(session) if session else None,
    }
