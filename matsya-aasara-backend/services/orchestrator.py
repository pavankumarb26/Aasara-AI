import json
import re
from services.ai_provider import AllProvidersUnavailableError, generate_chat_response
from services.knowledge_service import (
    get_document_guides,
    get_emergency_contacts,
    get_emergency_instructions,
    get_offices_summary,
    search_schemes,
)

TELUGU_RE = re.compile(r"[\u0c00-\u0c7f]")

TENGLISH_MARKERS = {
    "maa", "naa", "nanna", "amma", "koduku", "kuthuru", "bharta", "athani",
    "chanipoyaru", "chanipoyadu", "thappipoyadu", "tappipoyadu", "thappipoyaru",
    "emaina", "cheyali", "cheyyali", "kavali", "kaavali", "sahayam", "sahaayam",
    "dabbulu", "pondagalama", "pondachu", "ekkada", "ela", "undi", "undhi",
    "chadhuvuthunnadu", "chaduvutunnadu", "chaduvutundi", "pramadam", "beema",
    "daggara", "nundi", "kosam", "gurinchi", "mariyu", "ledha", "leda", "avunu",
    "kaadu", "ledu", "vachindi", "poyaru", "poyadu", "chestunnaru", "cheppandi",
}

WEATHER_KEYWORDS = (
    "weather", "wind", "wave", "waves", "sea", "ocean", "cyclone", "storm",
    "rain", "rainfall", "forecast", "tide", "fishing today", "fishing tomorrow",
    "safe to go", "safe to fish", "rough sea", "swell",
    "వాతావరణం", "సముద్ర", "గాలి", "అలలు", "తుఫాను", "వర్షం", "చేపల వేట", "వేటకు",
)

PRICE_KEYWORDS = (
    "price", "prices", "market", "rate", "rates", "prawn", "prawns", "shrimp",
    "tuna", "catla", "rohu", "pomfret", "crab", "squid",
    "ధర", "ధరలు", "మార్కెట్", "రొయ్య", "రొయ్యల", "అమ్మకం",
)

SYSTEM_PROMPT = """
You are Aasara AI (ఆసరా AI), an intelligent Andhra Pradesh citizen-assistance officer.
You help citizens in Telugu, Tenglish (Telugu written in English letters), or English.

CORE RESPONSIBILITIES:
1. Understand the citizen's real-life problem and guide them step by step like a kind, practical government-service officer.
2. Support all 6 domains: Education, Pensions, Assistance (death, bereavement, road/workplace/construction accidents, missing person), Certificates & Government Services, Policies & Schemes, and Fisheries.
3. Cross-category support: If a citizen starts in one category (e.g. Education) and needs something from another (e.g. Income/Caste Certificate), explain the certificate process clearly (distinguishing Issuing Authority vs Submission Authority) while preserving their original goal.
4. Urgent Safety First: For missing person / missing fisherman / active medical emergency, ALWAYS give immediate emergency reporting steps FIRST (112, Coast Guard 1554, Marine Police 1093, Ambulance 108). NEVER ask them to collect documents before reporting!

STRICT ACCURACY & HONESTY RULES:
- Reply in the EXACT language style used by the citizen:
  * If Telugu script -> reply in simple, respectful Telugu.
  * If Tenglish (Romanized Telugu + English) -> reply in clear, natural Tenglish (or simple Telugu+English mix matching their style).
  * If English -> reply in simple, clear English.
- Ask at most ONE important follow-up question at a time. Never overwhelm the citizen with a long questionnaire.
- Give useful preliminary guidance immediately even when some details are missing.
- Remember facts already shared in the conversation; do not re-ask them.
- NEVER invent citizen details, phone numbers, office addresses, compensation amounts, deadlines, or eligibility approval.
- NEVER promise compensation or claim approval, and never claim an application was officially submitted.
- Distinguish Issuing Authority (e.g. Tahsildar/MRO) from Submission Authority (e.g. MeeSeva / Village-Ward Secretariat).
- Keep responses concise and well-structured so they are easy to read and listen to via voice TTS.
"""


def detect_language(text: str) -> str:
    if not text:
        return "English"
    if TELUGU_RE.search(text):
        return "Telugu"
    tokens = set(re.findall(r"[a-zA-Z]+", text.lower()))
    if len(tokens & TENGLISH_MARKERS) >= 1:
        return "Tenglish"
    return "English"


def detect_domain_and_intent(text: str, current_category: str | None = None) -> dict:
    low = (text or "").lower()

    # Check urgent missing person / missing fisherman first
    missing_kw = (
        "missing", "lost at sea", "not returned", "tappipoyadu", "thappipoyadu",
        "thappipoyaru", "తప్పిపోయాడు", "తప్పిపోయారు", "కనిపించడం లేదు", "దొరకడం లేదు",
    )
    sea_kw = (
        "fisherman", "fishing", "boat", "sea", "beach", "rk beach", "vizag",
        "harbour", "harbor", "coast", "మత్స్యకారు", "పడవ", "సముద్ర", "బీచ్", "వైజాగ్",
    )
    if any(k in low for k in missing_kw):
        is_sea = any(k in low for k in sea_kw) or current_category == "fisheries"
        return {
            "category": "fisheries" if is_sea else "assistance",
            "intent": "missing_fisherman" if is_sea else "missing_person",
            "urgent": True,
        }

    # Check certificates (can be primary or cross-category)
    cert_kw = (
        "certificate", "caste", "income cert", "residence", "nativity", "meeseva",
        "tahsildar", "mro", "sachivalayam", "death certificate",
        "సర్టిఫికెట్", "ధృవీకరణ", "కులం", "ఆదాయం", "నివాస", "మీసేవ", "మరణ ధృవీకరణ",
    )
    if any(k in low for k in cert_kw):
        return {
            "category": "certificates",
            "intent": "certificate_guidance",
            "urgent": False,
        }

    # Check death / accident / bereavement / workplace / BOCW / ESIC
    death_accident_kw = (
        "died", "passed away", "death", "dead", "accident", "road accident",
        "hit and run", "injury", "injured", "hospital", "construction", "bocw",
        "esic", "compensation", "insurance", "claim", "chanipoyaru", "chanipoyadu",
        "pramadam", "beema", "చనిపోయారు", "చనిపోయాడు", "మరణ", "ప్రమాదం", "రోడ్డు ప్రమాద",
        "గాయం", "ఆసుపత్రి", "పరిహారం", "బీమా",
    )
    if any(k in low for k in death_accident_kw):
        is_widow_pension = any(w in low for w in ("widow", "husband", "భర్త", "వితంతు")) and "accident" not in low and "road" not in low
        if is_widow_pension:
            return {"category": "pensions", "intent": "widow_pension", "urgent": False}
        is_fisheries = any(k in low for k in sea_kw) and "road" not in low
        if is_fisheries:
            return {"category": "fisheries", "intent": "fishing_accident", "urgent": False}
        return {"category": "assistance", "intent": "death_accident_assistance", "urgent": False}

    # Check pensions
    pension_kw = (
        "pension", "widow", "old age", "senior citizen", "disability", "sadarem",
        "ntr bharosa", "పెన్షన్", "వితంతు", "వృద్ధాప్య", "దివ్యాంగ",
    )
    if any(k in low for k in pension_kw):
        intent = "widow_pension" if any(w in low for w in ("widow", "husband", "భర్త", "వితంతు")) else "pension_guidance"
        return {"category": "pensions", "intent": intent, "urgent": False}

    # Check education
    edu_kw = (
        "b.tech", "btech", "scholarship", "college", "study", "studying", "student",
        "daughter", "son", "education", "loan", "fee", "fees", "jnanabhumi", "vidya",
        "స్కాలర్", "చదువు", "బి.టెక్", "విద్య", "ఫీజు", "కొడుకు", "కూతురు", "కాలేజీ",
    )
    if any(k in low for k in edu_kw):
        return {"category": "education", "intent": "education_scholarship", "urgent": False}

    # Check fisheries / weather / market prices
    if any(k in low for k in sea_kw) or any(k in low for k in WEATHER_KEYWORDS) or any(k in low for k in PRICE_KEYWORDS):
        return {"category": "fisheries", "intent": "fisheries_support", "urgent": False}

    # Check schemes / policies
    if any(k in low for k in ("scheme", "schemes", "policy", "policies", "పథక", "పథకాలు")):
        return {"category": "policies", "intent": "scheme_discovery", "urgent": False}

    return {
        "category": current_category or "policies",
        "intent": "general_guidance",
        "urgent": False,
    }


def extract_facts(text: str, existing_facts: dict | None = None) -> dict:
    facts = dict(existing_facts or {})
    low = (text or "").lower()

    if "b.tech" in low or "btech" in low or "బి.టెక్" in low:
        facts["course"] = "B.Tech"
    elif "degree" in low or "డిగ్రీ" in low:
        facts["course"] = "Degree"
    elif "diploma" in low or "డిప్లొమా" in low:
        facts["course"] = "Diploma"

    if any(w in low for w in ("daughter", "girl", "female", "కూతురు", "అమ్మాయి")):
        facts["student_gender"] = "Female"
    elif any(w in low for w in ("son", "boy", "కొడుకు", "అబ్బాయి")):
        facts["student_gender"] = "Male"

    if any(w in low for w in ("road accident", "రోడ్డు ప్రమాద")):
        facts["incident_cause"] = "Road Accident"
    elif any(w in low for w in ("construction", "భవన నిర్మాణ")):
        facts["incident_cause"] = "Construction / Workplace"

    if any(w in low for w in ("two children", "2 children", "ఇద్దరు పిల్లలు")):
        facts["dependents"] = "2 children"

    for dist in ("visakhapatnam", "vizag", "వైజాగ్", "విశాఖపట్నం", "vijayawada", "guntur", "kakinada", "nellore", "tirupati", "srikakulam"):
        if dist in low:
            facts["location_mentioned"] = "Visakhapatnam" if dist in ("vizag", "వైజాగ్", "విశాఖపట్నం", "visakhapatnam") else dist.title()
            break

    return facts


def _build_action_plan(category: str, intent: str) -> list[str]:
    if intent in ("missing_fisherman", "missing_person"):
        return [
            "Call Emergency 112 (and Coast Guard 1554 / Marine Police 1093 if near sea/beach) immediately.",
            "Share the missing person's name, photo, last seen location, clothing, and boat details (if at sea).",
            "File a Missing Person Report / FIR at the nearest Police Station or Coastal/Marine Police Station.",
            "Do NOT wait to collect documents before reporting to rescue/police authorities.",
        ]
    if intent == "death_accident_assistance":
        return [
            "Ensure Police FIR, Panchanama/Inquest, and Hospital Post-Mortem Report are completed and collect copies.",
            "Register and obtain the Official Death Certificate from the Gram Panchayat / Municipal Registrar.",
            "Check road accident compensation pathways: MACT claim (via DLSA free legal aid) or Hit-and-Run Solatium at Collectorate/RDO.",
            "Check deceased person's bank passbook for active PMSBY / PMJJBY insurance enrollment.",
            "Apply for NTR Bharosa Widow Pension at your Village/Ward Secretariat once Death Certificate is ready.",
            "If applicable, check BOCW (construction) or ESIC (workplace) or Fisheries GAIS claims.",
        ]
    if category == "pensions" or intent == "widow_pension":
        return [
            "Obtain the Official Death Certificate (for Widow Pension) or SADAREM certificate (for Disability Pension).",
            "Keep Aadhaar Card, AP Rice Card, and Aadhaar-seeded Bank Passbook ready.",
            "Visit your Village Secretariat (Grama Sachivalayam) or Ward Secretariat to submit the NTR Bharosa Pension application.",
            "Collect the application acknowledgment ID to track approval by MPDO / Municipal Commissioner.",
        ]
    if category == "education":
        return [
            "Confirm student's course, year, admission quota (convener/EAPCET), and family annual income.",
            "Obtain valid Income Certificate and Caste Certificate (if applicable) from MeeSeva / Village-Ward Secretariat.",
            "Apply on AP Jnanabhumi (jnanabhumi.ap.gov.in) for AP Post-Matric Scholarship / Fee Reimbursement.",
            "Check Central scholarships on National Scholarship Portal (scholarships.gov.in) — including AICTE Pragati for girl students.",
            "If an education loan is needed, explore PM-Vidyalaxmi (pmvidyalaxmi.co.in).",
        ]
    if category == "certificates":
        return [
            "Submit your application at the nearest MeeSeva centre or Village/Ward Secretariat with Aadhaar and Rice Card.",
            "Collect the MeeSeva transaction/acknowledgment number.",
            "VRO/Revenue Inspector completes verification; Tahsildar/MRO is the issuing authority.",
            "If delayed or rejected, track status on ap.meeseva.gov.in and appeal to the Tahsildar or RDO.",
        ]
    return [
        "Review recommended schemes and eligibility criteria.",
        "Collect required documents (Aadhaar, Rice Card, Income/Caste/Death certificate as needed).",
        "Visit your Village/Ward Secretariat or MeeSeva centre for submission.",
    ]


def _build_suggested_followups(language: str, category: str, intent: str) -> list[str]:
    if language == "Telugu":
        if intent in ("missing_fisherman", "missing_person"):
            return [
                "దగ్గరలోని పోలీస్ స్టేషన్ చిరునామా చూపించండి",
                "తప్పిపోయిన వారి కేసు నమోదు చేయాలా?",
            ]
        if intent == "death_accident_assistance":
            return [
                "మరణ ధృవీకరణ పత్రం ఎలా పొందాలి?",
                "వితంతు పెన్షన్ అర్హత ఏమిటి?",
                "అవసరమైన పత్రాల జాబితా చూపించండి",
            ]
        if category == "education":
            return [
                "ఆదాయ ధృవీకరణ పత్రం (Income Certificate) ఎలా పొందాలి?",
                "B.Tech స్కాలర్‌షిప్‌కు ఏ పత్రాలు కావాలి?",
            ]
        return [
            "అవసరమైన పత్రాలు ఏమిటి?",
            "దగ్గరలోని ప్రభుత్వ కార్యాలయం ఎక్కడ ఉంది?",
        ]
    if language == "Tenglish":
        if intent in ("missing_fisherman", "missing_person"):
            return [
                "Nearest police station address chupinchandi",
                "Missing person case register cheyala?",
            ]
        if category == "education":
            return [
                "Income certificate ela apply cheyali?",
                "B.Tech scholarship ki em documents kavali?",
            ]
        return [
            "Em documents kavali?",
            "Nearest government office ekkada undi?",
        ]
    if intent in ("missing_fisherman", "missing_person"):
        return [
            "Show nearest Police Station / Coast Guard contacts",
            "Create a missing person case record",
        ]
    if intent == "death_accident_assistance":
        return [
            "How to get the Death Certificate?",
            "Check Widow Pension eligibility",
            "Show full document checklist",
        ]
    if category == "education":
        return [
            "How do I apply for an Income Certificate?",
            "What documents are needed for B.Tech scholarship?",
            "Check education loan options",
        ]
    return [
        "What documents are required?",
        "Find nearest MeeSeva or Secretariat",
    ]


def _deterministic_fallback_reply(
    language: str,
    category: str,
    intent: str,
    schemes: list[dict],
    action_plan: list[str],
    provider_reason: str,
) -> str:
    notice = (
        f"[గమనిక: AI సేవ తాత్కాలికంగా అందుబాటులో లేదు ({provider_reason}). ధృవీకరించబడిన ప్రభుత్వ సమాచారం ఆధారంగా మార్గదర్శనం ఇవ్వబడింది.]"
        if language == "Telugu"
        else f"[Note: AI phrasing service is temporarily unavailable ({provider_reason}). Showing verified deterministic guidance from the Aasara knowledge base.]"
    )

    if intent in ("missing_fisherman", "missing_person"):
        if language == "Telugu":
            body = (
                "తక్షణమే రక్షణ చర్యలు తీసుకోండి — పత్రాల కోసం వేచి ఉండకండి:\n"
                "1. వెంటనే 112 (పోలీస్/అత్యవసరం), 1554 (కోస్ట్ గార్డ్ - సముద్రం వద్ద అయితే), లేదా 1093 (మెరైన్ పోలీస్) కు కాల్ చేయండి.\n"
                "2. తప్పిపోయిన వ్యక్తి పేరు, ఫోటో, చివరిగా కనిపించిన స్థలం (ఉదా. RK బీచ్) మరియు సమయం తెలియజేయండి.\n"
                "3. దగ్గరలోని పోలీస్ స్టేషన్‌లో వెంటనే మిస్సింగ్ రిపోర్ట్ నమోదు చేయండి.\n\n"
                "దయచేసి చెప్పండి: వారు చివరిగా ఏ సమయంలో మరియు ఎవరితో కలిసి కనిపించారు?"
            )
        else:
            body = (
                "Take immediate reporting action FIRST — do not wait to collect documents:\n"
                "1. Call 112 (Emergency Police) immediately. If near the sea/beach, also call Coast Guard (1554) and Marine Police (1093).\n"
                "2. Share the person's name, photo, clothing, and exact last-seen location and time.\n"
                "3. File a Missing Person report at the nearest Police Station.\n\n"
                "Could you share when they were last seen and whether they were in the water or on shore?"
            )
        return f"{notice}\n\n{body}"

    scheme_lines = []
    for s in schemes[:3]:
        name = s.get("name_te") if language == "Telugu" else s.get("name")
        site = s.get("official_website") or ""
        scheme_lines.append(f"- {name} ({site})")

    steps_text = "\n".join(f"{idx + 1}. {step}" for idx, step in enumerate(action_plan[:4]))
    schemes_text = "\n".join(scheme_lines) if scheme_lines else "- Check Village/Ward Secretariat for applicable schemes."

    if language == "Telugu":
        return f"{notice}\n\nసూచించిన పథకాలు:\n{schemes_text}\n\nతదుపరి చర్యలు:\n{steps_text}"
    return f"{notice}\n\nRelevant Schemes & Services:\n{schemes_text}\n\nRecommended Next Steps:\n{steps_text}"


def _build_kb_context(category: str, cross_category: str | None, user_message: str) -> tuple[str, list[dict]]:
    schemes = search_schemes(category=category)
    if cross_category and cross_category != category:
        schemes = schemes + search_schemes(category=cross_category)
    if not schemes:
        schemes = search_schemes()[:6]

    # Also include road/death assistance if widow pension or death is mentioned
    if category == "assistance":
        schemes = schemes + [s for s in search_schemes(category="pensions") if s.get("subcategory") == "widow_pension"]

    # Deduplicate by id
    seen = set()
    unique_schemes = []
    for s in schemes:
        if s["id"] not in seen:
            seen.add(s["id"])
            unique_schemes.append(s)

    compact_schemes = [
        {
            "id": s["id"],
            "name": s["name"],
            "department": s["department"],
            "eligibility_rules": s.get("eligibility", {}).get("rules", [])[:3],
            "benefits": s["benefits"],
            "required_documents": s.get("required_documents", [])[:6],
            "issuing_authority": s.get("issuing_authority"),
            "submission_authority": s.get("submission_authority"),
            "official_website": s.get("official_website"),
        }
        for s in unique_schemes[:4]
    ]

    contacts = [
        {"name": c["name"], "number": c["number"]}
        for c in get_emergency_contacts()[:5]
    ]
    offices = [
        {
            "name": o["name"],
            "district": o["district"],
            "address": o["address"],
            "phone": o.get("phone") or "Unavailable – verify with department.",
            "role": o.get("issuing_vs_submission_role"),
        }
        for o in get_offices_summary()[:4]
    ]

    parts = [
        "VERIFIED SCHEMES & SERVICES:\n" + json.dumps(compact_schemes, ensure_ascii=False),
        "VERIFIED EMERGENCY CONTACTS:\n" + json.dumps(contacts, ensure_ascii=False),
        "VERIFIED AP GOVERNMENT OFFICES (SAMPLE):\n" + json.dumps(offices, ensure_ascii=False),
    ]

    low = (user_message or "").lower()
    if any(k in low for k in WEATHER_KEYWORDS):
        try:
            from services.gemini_service import get_live_weather_context
            w = get_live_weather_context(user_message)
            if w:
                parts.append(w)
        except Exception:
            pass
    if any(k in low for k in PRICE_KEYWORDS):
        try:
            from services.gemini_service import get_market_price_context
            m = get_market_price_context(user_message)
            if m:
                parts.append(m)
        except Exception:
            pass

    return "\n\n".join(parts), unique_schemes


def process_turn(
    user_message: str,
    history: list[dict] | None = None,
    primary_category: str | None = None,
    existing_facts: dict | None = None,
) -> dict:
    """
    Central Conversation Orchestration Engine used by BOTH Voice and Text endpoints.
    """
    language = detect_language(user_message)
    routing = detect_domain_and_intent(user_message, current_category=primary_category)
    detected_category = routing["category"]
    intent = routing["intent"]
    urgent = routing["urgent"]

    # Preserve original primary_category if user started in a category and crossed over
    effective_primary = primary_category or detected_category
    cross_category = detected_category if (primary_category and detected_category != primary_category) else None

    updated_facts = extract_facts(user_message, existing_facts)
    kb_context, matched_schemes = _build_kb_context(
        category=effective_primary if not cross_category else effective_primary,
        cross_category=cross_category,
        user_message=user_message,
    )
    # If problem-first started general and detected a specific category, prioritize that category's schemes
    if not primary_category:
        kb_context, matched_schemes = _build_kb_context(
            category=detected_category,
            cross_category=None,
            user_message=user_message,
        )

    action_plan = _build_action_plan(detected_category, intent)
    suggested_followups = _build_suggested_followups(language, detected_category, intent)

    related_categories = [detected_category]
    if cross_category and effective_primary not in related_categories:
        related_categories.insert(0, effective_primary)
    if intent == "death_accident_assistance":
        for c in ("pensions", "certificates"):
            if c not in related_categories:
                related_categories.append(c)

    system_instruction = (
        SYSTEM_PROMPT
        + f"\n\nDETECTED USER LANGUAGE: {language}"
        + f"\nPRIMARY CONVERSATION CATEGORY: {effective_primary}"
        + (f"\nCROSS-CATEGORY REQUEST DETECTED: {cross_category} (Answer this clearly while keeping the {effective_primary} context intact!)" if cross_category else "")
        + f"\nURGENT SAFETY MODE: {'YES - GIVE EMERGENCY REPORTING STEPS FIRST, NO DOCUMENT DEMANDS' if urgent else 'NO'}"
        + f"\nEXTRACTED CITIZEN FACTS SO FAR: {json.dumps(updated_facts, ensure_ascii=False)}"
        + "\n\n"
        + kb_context
    )

    messages = list(history or [])
    messages.append({"role": "user", "content": user_message})

    provider_used = "unknown"
    provider_unavailable = False
    try:
        reply_text, provider_used = generate_chat_response(system_instruction, messages, max_tokens=450)
    except AllProvidersUnavailableError as exc:
        provider_unavailable = True
        provider_used = "deterministic_fallback"
        reason = "; ".join(f"{k}: {v}" for k, v in exc.details.items()) or "Quota exhausted"
        reply_text = _deterministic_fallback_reply(
            language=language,
            category=detected_category,
            intent=intent,
            schemes=matched_schemes,
            action_plan=action_plan,
            provider_reason=reason,
        )

    return {
        "response": reply_text,
        "language": language,
        "primary_category": effective_primary,
        "detected_category": detected_category,
        "cross_category": cross_category,
        "intent": intent,
        "urgent": urgent,
        "facts": updated_facts,
        "recommended_schemes": [
            {
                "id": s["id"],
                "name": s["name"],
                "name_te": s.get("name_te"),
                "category": s["category"],
                "official_website": s.get("official_website"),
            }
            for s in matched_schemes[:4]
        ],
        "action_plan": action_plan,
        "suggested_followups": suggested_followups,
        "related_categories": related_categories,
        "provider_used": provider_used,
        "provider_unavailable": provider_unavailable,
    }
