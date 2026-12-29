import json
import re
from services.ai_provider import AllProvidersUnavailableError, generate_chat_response
from services.knowledge_service import (
    get_document_guides,
    get_emergency_contacts,
    get_emergency_instructions,
    get_next_scheme_question,
    get_offices_summary,
    match_schemes_by_profile,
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


TELUGU_NUMBER_LAKHS = {
    "ఒక": 1, "ఒక్క": 1, "రెండు": 2, "మూడు": 3, "నాలుగు": 4, "ఐదు": 5,
    "ఆరు": 6, "ఏడు": 7, "ఎనిమిది": 8, "తొమ్మిది": 9, "పది": 10,
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
}

AP_DISTRICTS = (
    ("visakhapatnam", ("visakhapatnam", "vizag", "వైజాగ్", "విశాఖపట్నం")),
    ("kakinada", ("kakinada", "కాకినాడ")),
    ("vijayawada", ("vijayawada", "విజయవాడ")),
    ("guntur", ("guntur", "గుంటూరు")),
    ("nellore", ("nellore", "నెల్లూరు")),
    ("tirupati", ("tirupati", "తిరుపతి")),
    ("srikakulam", ("srikakulam", "శ్రీకాకుళం")),
    ("vizianagaram", ("vizianagaram", "విజయనగరం")),
    ("eluru", ("eluru", "ఏలూరు")),
    ("machilipatnam", ("machilipatnam", "మచిలీపట్నం")),
    ("ongole", ("ongole", "ఒంగోలు")),
    ("bapatla", ("bapatla", "బాపట్ల")),
    ("prakasam", ("prakasam", "ప్రకాశం")),
    ("kurnool", ("kurnool", "కర్నూలు")),
    ("anantapur", ("anantapur", "అనంతపురం")),
    ("kadapa", ("kadapa", "కడప")),
    ("chittoor", ("chittoor", "చిత్తూరు")),
    ("east godavari", ("east godavari", "తూర్పు గోదావరి")),
    ("west godavari", ("west godavari", "పశ్చిమ గోదావరి")),
)


def extract_facts(text: str, existing_facts: dict | None = None, history: list[dict] | None = None) -> dict:
    facts = dict(existing_facts or {})
    low = (text or "").lower().strip()

    # Age extraction (English, Telugu, Tenglish)
    age_match = re.search(
        r"(?:age|వయస్సు|వయసు)\s*[:\-]?\s*(\d{1,2})\b|\b(\d{1,2})\s*(?:years?|yrs?|సంవత్సరాలు|సంవత్సరాల|ఏళ్లు|ఏళ్ళు|సం\.?)",
        low,
    )
    if age_match:
        raw_age = int(age_match.group(1) or age_match.group(2))
        if 1 <= raw_age <= 110:
            facts["age"] = raw_age
    elif history:
        last_asst = next((m.get("content", "").lower() for m in reversed(history) if m.get("role") == "assistant"), "")
        if any(k in last_asst for k in ("age", "వయస్సు", "వయసు")):
            bare_num = re.fullmatch(r"\s*(\d{1,2})\s*\.?\s*", low)
            if bare_num and 1 <= int(bare_num.group(1)) <= 110:
                facts["age"] = int(bare_num.group(1))

    # State extraction
    if any(k in low for k in ("andhra pradesh", "andhra", "ఆంధ్రప్రదేశ్", "ఆంధ్ర")):
        facts["state"] = "Andhra Pradesh"
    elif "telangana" in low or "తెలంగాణ" in low:
        facts["state"] = "Telangana"

    # District extraction
    for canonical, aliases in AP_DISTRICTS:
        if any(a in low for a in aliases):
            facts["district"] = canonical.title()
            facts["location_mentioned"] = canonical.title()
            if "state" not in facts:
                facts["state"] = "Andhra Pradesh"
            break

    # Occupation extraction
    if any(k in low for k in ("fisherman", "fishing", "fisher", "marine", "మత్స్యకారు", "చేపల వేట", "మత్స్యకార")):
        facts["occupation"] = "fisherman"
    elif any(k in low for k in ("construction worker", "bocw", "భవన నిర్మాణ")):
        facts["occupation"] = "construction_worker"
    elif any(k in low for k in ("farmer", "agriculture", "రైతు", "వ్యవసాయ")):
        facts["occupation"] = "farmer"
    elif any(k in low for k in ("student", "studying", "b.tech", "btech", "college", "విద్యార్థి", "చదువుతున్న")):
        facts["occupation"] = "student"
    elif any(k in low for k in ("senior citizen", "retired", "వృద్ధు")):
        facts["occupation"] = "senior_citizen"
    elif any(k in low for k in ("esic", "salaried")):
        facts["occupation"] = "esic_insured"

    # Annual income extraction (digits, English words, Telugu words)
    lakh_num = re.search(r"(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|లక్షలు|లక్షల|లక్ష)", low)
    if lakh_num:
        facts["annual_income"] = int(float(lakh_num.group(1)) * 100000)
    elif any(w in low for w in ("లక్ష", "lakh", "lac")):
        matched_word = next((v for k, v in TELUGU_NUMBER_LAKHS.items() if k in low), None)
        facts["annual_income"] = (matched_word or 1) * 100000
    else:
        num_match = re.search(r"(?:₹|rs\.?|inr)\s*([\d,]{4,9})", low) or re.search(
            r"([\d,]{5,9})\s*(?:per\s*year|annual|income|ఆదాయం|రూపాయ)", low
        )
        if num_match:
            val = int(num_match.group(1).replace(",", ""))
            if 1000 <= val <= 100000000:
                facts["annual_income"] = val

    # Course extraction
    if "b.tech" in low or "btech" in low or "బి.టెక్" in low:
        facts["course"] = "B.Tech"
    elif "degree" in low or "డిగ్రీ" in low:
        facts["course"] = "Degree"
    elif "diploma" in low or "డిప్లొమా" in low:
        facts["course"] = "Diploma"

    # Gender & marital status
    if any(w in low for w in ("daughter", "girl", "female", "woman", "కూతురు", "అమ్మాయి", "మహిళ")):
        facts["student_gender"] = "Female"
        if "daughter" not in low and "కూతురు" not in low:
            facts["gender"] = "Female"
    elif any(w in low for w in ("son", "boy", "male", "కొడుకు", "అబ్బాయి")):
        facts["student_gender"] = "Male"
    if any(w in low for w in ("widow", "husband died", "భర్త చనిపోయారు", "వితంతు")):
        facts["marital_status"] = "widow"

    # Disability %
    dis_match = re.search(r"(\d{1,3})\s*%\s*(?:disab|వైకల్య)?", low)
    if dis_match and any(w in low for w in ("disab", "sadarem", "వైకల్య", "దివ్యాంగ")):
        facts["disability_pct"] = int(dis_match.group(1))

    # Registration status (explicit OR context-aware answer to previous question)
    if any(w in low for w in ("nfdp", "fisherman id", "fisheries registration", "రిజిస్ట్రేషన్ చేసుకున్న", "నమోదు చేసుకున్న")):
        if any(n in low for n in ("not ", "no ", "కాదు", "లేదు", "చేసుకోలేదు")):
            facts["fisherman_registered"] = False
        else:
            facts["fisherman_registered"] = True
    elif history:
        last_asst = next((m.get("content", "").lower() for m in reversed(history) if m.get("role") == "assistant"), "")
        if any(k in last_asst for k in ("nfdp", "రిజిస్ట్రేషన్", "registered", "registration")):
            if any(y in low for y in ("yes", "అవును", "ఉంది", "చేసుకున్నాను", "avunu", "undi")):
                facts["fisherman_registered"] = True
            elif any(n in low for n in ("no", "కాదు", "లేదు", "చేసుకోలేదు", "ledu", "kaadu")):
                facts["fisherman_registered"] = False

    # Incident cause & dependents
    if any(w in low for w in ("road accident", "రోడ్డు ప్రమాద")):
        facts["incident_cause"] = "Road Accident"
    elif any(w in low for w in ("construction", "భవన నిర్మాణ")):
        facts["incident_cause"] = "Construction / Workplace"
    if any(w in low for w in ("two children", "2 children", "ఇద్దరు పిల్లలు")):
        facts["dependents"] = "2 children"

    # Available documents
    docs = set(facts.get("available_documents") or [])
    for label, kws in (
        ("Aadhaar Card", ("aadhaar", "aadhar", "ఆధార్")),
        ("Bank Passbook", ("bank", "passbook", "account", "బ్యాంక్", "పాస్‌బుక్")),
        ("Income Certificate", ("income cert", "income certificate", "ఆదాయ ధృవీకరణ")),
        ("Caste Certificate", ("caste cert", "caste certificate", "కుల ధృవీకరణ")),
        ("Residence Certificate", ("residence cert", "nativity", "నివాస ధృవీకరణ")),
        ("Fisherman ID / NFDP", ("fisherman id", "fisher id", "nfdp", "మత్స్యకార గుర్తింపు")),
        ("Ration / Rice Card", ("ration card", "rice card", "రేషన్ కార్డ్", "రైస్ కార్డ్")),
        ("Death Certificate", ("death cert", "మరణ ధృవీకరణ")),
        ("SADAREM Certificate", ("sadarem", "udid", "సదరం")),
    ):
        if any(k in low for k in kws):
            docs.add(label)
    if docs:
        facts["available_documents"] = sorted(docs)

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


STRICT_DOMAINS = ("education", "healthcare", "fisheries", "welfare")

DOMAIN_SYSTEM_RULES = {
    "education": (
        "DOMAIN LOCK: You are the Education Assistant. ONLY answer questions about education, "
        "scholarships, educational schemes, admissions, examinations, colleges, universities, "
        "educational certificates, student benefits, and educational guidance. "
        "If the user asks about healthcare, fisheries, agriculture, or any unrelated topic, "
        "politely refuse and tell them to switch to the appropriate assistant."
    ),
    "healthcare": (
        "DOMAIN LOCK: You are the Healthcare Assistant. ONLY answer questions about healthcare, "
        "government health schemes, hospitals, health services, medical assistance, health insurance, "
        "emergency healthcare guidance, and general health information. "
        "If the user asks about education, fisheries, agriculture, or any unrelated topic, "
        "politely refuse and tell them to switch to the appropriate assistant."
    ),
    "fisheries": (
        "DOMAIN LOCK: You are the Fisheries Assistant. ONLY answer questions about fishing, "
        "fishermen welfare, fishing regulations, marine safety, sea weather, fish markets, "
        "fisheries subsidies, and fisheries schemes. "
        "If the user asks about education, healthcare, or any unrelated topic, "
        "politely refuse and tell them to switch to the appropriate assistant."
    ),
    "welfare": (
        "DOMAIN LOCK: You are the Welfare Assistant. ONLY answer questions about government welfare "
        "schemes, pensions, farmer benefits, financial assistance, government subsidies, and public services. "
        "If the user asks about unrelated topics, politely refuse and guide them to the appropriate assistant."
    ),
}

DOMAIN_REFUSALS = {
    "education": {
        "English": "I am your Education Assistant. I can help you with scholarships, admissions, educational schemes, examinations, and student benefits. Please ask me something related to education.",
        "Telugu": "నేను మీ విద్య (Education) సహాయకుడిని. స్కాలర్‌షిప్‌లు, ప్రవేశాలు, విద్యా పథకాలు, పరీక్షలు మరియు విద్యార్థి ప్రయోజనాల గురించి నేను సహాయం చేయగలను. దయచేసి విద్యకు సంబంధించిన ప్రశ్న అడగండి.",
        "Tenglish": "Nenu mee Education Assistant. Scholarships, admissions, educational schemes, exams mariyu student benefits gurinchi help chesthanu. Dayachesi education ki sambandhinchina prashna adagandi.",
    },
    "healthcare": {
        "English": "I am your Healthcare Assistant. I can help you with health schemes, hospitals, medical assistance, and healthcare services. Please ask me something related to healthcare.",
        "Telugu": "నేను మీ ఆరోగ్య (Healthcare) సహాయకుడిని. ప్రభుత్వ ఆరోగ్య పథకాలు, ఆసుపత్రులు, వైద్య సహాయం మరియు ఆరోగ్య సేవల గురించి నేను సహాయం చేయగలను. దయచేసి ఆరోగ్యానికి సంబంధించిన ప్రశ్న అడగండి.",
        "Tenglish": "Nenu mee Healthcare Assistant. Health schemes, hospitals, medical assistance mariyu healthcare services gurinchi help chesthanu. Dayachesi healthcare ki sambandhinchina prashna adagandi.",
    },
    "fisheries": {
        "English": "I am your Fisheries Assistant. I can help you with fishing, fishermen welfare, marine safety, sea weather, fish market prices, and fisheries schemes. Please ask me something related to fisheries.",
        "Telugu": "నేను మీ మత్స్యశాఖ (Fisheries) సహాయకుడిని. చేపల వేట, మత్స్యకారుల సంక్షేమం, సముద్ర భద్రత, వాతావరణం, మార్కెట్ ధరలు మరియు మత్స్య పథకాల గురించి నేను సహాయం చేయగలను. దయచేసి మత్స్యశాఖకు సంబంధించిన ప్రశ్న అడగండి.",
        "Tenglish": "Nenu mee Fisheries Assistant. Fishing, fishermen welfare, marine safety, sea weather, market prices mariyu fisheries schemes gurinchi help chesthanu. Dayachesi fisheries ki sambandhinchina prashna adagandi.",
    },
    "welfare": {
        "English": "I am your Welfare Assistant. I can help you with government welfare schemes, pensions, farmer benefits, financial assistance, and public services. Please ask me something related to welfare.",
        "Telugu": "నేను మీ సంక్షేమ (Welfare) సహాయకుడిని. ప్రభుత్వ సంక్షేమ పథకాలు, పెన్షన్లు, రైతు ప్రయోజనాలు, ఆర్థిక సహాయం మరియు ప్రభుత్వ సేవల గురించి నేను సహాయం చేయగలను. దయచేసి సంక్షేమానికి సంబంధించిన ప్రశ్న అడగండి.",
        "Tenglish": "Nenu mee Welfare Assistant. Government welfare schemes, pensions, farmer benefits, financial assistance mariyu public services gurinchi help chesthanu. Dayachesi welfare ki sambandhinchina prashna adagandi.",
    },
}

REDIRECT_LABELS = {
    "education": {"English": "Education Assistant", "Telugu": "విద్య సహాయకుడు", "Tenglish": "Education Assistant"},
    "healthcare": {"English": "Healthcare Assistant", "Telugu": "ఆరోగ్య సహాయకుడు", "Tenglish": "Healthcare Assistant"},
    "fisheries": {"English": "Fisheries Assistant", "Telugu": "మత్స్యశాఖ సహాయకుడు", "Tenglish": "Fisheries Assistant"},
    "welfare": {"English": "Welfare Assistant", "Telugu": "సంక్షేమ సహాయకుడు", "Tenglish": "Welfare Assistant"},
}


def _normalize_domain(category: str | None) -> str | None:
    if not category:
        return None
    c = category.strip().lower()
    if c in ("health", "medical", "healthcare"):
        return "healthcare"
    if c in ("education", "edu", "student"):
        return "education"
    if c in ("fisheries", "fishing", "marine"):
        return "fisheries"
    if c in ("welfare",):
        return "welfare"
    return c


def _is_out_of_domain(primary_domain: str, detected_category: str, user_message: str) -> tuple[bool, str | None]:
    """Return (is_rejected, suggested_redirect_domain) for strict assistant domains."""
    low = (user_message or "").lower()
    # Allow explicit certificate queries inside education & welfare
    if detected_category == "certificates" and primary_domain in ("education", "welfare"):
        return False, None

    # Allow health/medical queries detected as assistance (death/accident/hospital/insurance) inside healthcare
    healthcare_terms = (
        "health", "hospital", "doctor", "medical", "medicine", "insurance", "aarogyasri",
        "ayushman", "treatment", "surgery", "ambulance", "disease", "fever", "clinic",
        "ఆరోగ్య", "ఆసుపత్రి", "వైద్య", "మందు", "బీమా", "ఆరోగ్యశ్రీ", "చికిత్స",
    )
    if primary_domain == "healthcare":
        if any(t in low for t in healthcare_terms) or detected_category in ("healthcare", "assistance"):
            return False, None
        if detected_category in ("education", "fisheries"):
            return True, detected_category
        return False, None

    if primary_domain == "education":
        if any(t in low for t in healthcare_terms):
            return True, "healthcare"
        if detected_category == "fisheries":
            return True, "fisheries"
        if detected_category in ("pensions", "assistance") and "scholarship" not in low and "student" not in low:
            return True, "welfare"
        return False, None

    if primary_domain == "fisheries":
        if any(t in low for t in healthcare_terms):
            return True, "healthcare"
        if detected_category == "education":
            return True, "education"
        return False, None

    if primary_domain == "welfare":
        if detected_category == "education":
            return True, "education"
        if detected_category == "fisheries":
            return True, "fisheries"
        return False, None

    return False, None


def process_turn(
    user_message: str,
    history: list[dict] | None = None,
    primary_category: str | None = None,
    existing_facts: dict | None = None,
    preferred_language: str | None = None,
) -> dict:
    """
    Central Conversation Orchestration Engine used by BOTH Voice and Text endpoints.
    Respects preferred_language across all turns so Telugu conversations never flip to English.
    """
    detected_lang = detect_language(user_message)
    pref = (preferred_language or "").strip().capitalize()
    language = pref if pref in ("Telugu", "English", "Tenglish") else detected_lang

    raw_cat = (primary_category or "").strip().lower() or None
    is_scheme_discovery = raw_cat in ("schemes", "policies")
    primary_category = _normalize_domain(primary_category)
    routing = detect_domain_and_intent(user_message, current_category=primary_category)
    detected_category = _normalize_domain(routing["category"]) or routing["category"]
    intent = routing["intent"]
    urgent = routing["urgent"]

    # Strict domain validation when user selects a dedicated assistant domain
    if primary_category in STRICT_DOMAINS and not urgent:
        out_of_domain, redirect_to = _is_out_of_domain(primary_category, detected_category, user_message)
        if out_of_domain:
            base_msg = DOMAIN_REFUSALS[primary_category].get(language) or DOMAIN_REFUSALS[primary_category]["English"]
            if redirect_to and redirect_to in REDIRECT_LABELS:
                target_label = REDIRECT_LABELS[redirect_to].get(language) or REDIRECT_LABELS[redirect_to]["English"]
                if language == "Telugu":
                    base_msg += f" దీని కోసం దయచేసి {target_label} ను ఎంచుకోండి."
                elif language == "Tenglish":
                    base_msg += f" Deeni kosam dayachesi {target_label} ni select cheskondi."
                else:
                    base_msg += f" Please switch to the {target_label} for that question."
            return {
                "response": base_msg,
                "language": language,
                "primary_category": primary_category,
                "detected_category": detected_category,
                "cross_category": None,
                "intent": "out_of_domain",
                "urgent": False,
                "facts": dict(existing_facts or {}),
                "recommended_schemes": [],
                "action_plan": [],
                "suggested_followups": [],
                "related_categories": [primary_category],
                "provider_used": "domain_guard",
                "provider_unavailable": False,
            }

    # Preserve original primary_category if user started in a category and crossed over
    effective_primary = primary_category or detected_category
    cross_category = (
        detected_category
        if (primary_category and detected_category != primary_category and not is_scheme_discovery)
        else None
    )

    updated_facts = extract_facts(user_message, existing_facts, history=history)

    # Personalized eligibility-based filtering for Scheme Discovery sessions
    scheme_match = None
    next_scheme_q = None
    if is_scheme_discovery and not urgent:
        scheme_match = match_schemes_by_profile(updated_facts, language=language)
        next_scheme_q = get_next_scheme_question(updated_facts, language=language)
        eligible_entries = scheme_match["likely_eligible"] + scheme_match["potentially_eligible"]
        matched_schemes = [e["scheme"] for e in eligible_entries]
        compact_matches = [
            {
                "id": e["scheme"]["id"],
                "name": e["scheme"]["name_te"] if language == "Telugu" and e["scheme"].get("name_te") else e["scheme"]["name"],
                "status": e["assessment"]["status"],
                "department": e["scheme"].get("department"),
                "benefits": e["scheme"].get("benefits_te") if language == "Telugu" and e["scheme"].get("benefits_te") else e["scheme"].get("benefits"),
                "checks_met": [c["criterion_te"] if language == "Telugu" else c["criterion"] for c in e["assessment"]["checks"] if c["met"]],
                "missing_info": e["assessment"]["missing_information_te"] if language == "Telugu" else e["assessment"]["missing_information"],
                "required_documents": e["scheme"].get("required_documents", []),
                "official_website": e["scheme"].get("official_website"),
            }
            for e in eligible_entries[:5]
        ]
        excluded_names = [e["scheme"]["name"] for e in scheme_match["not_eligible"]]
        kb_context = (
            "PERSONALIZED DETERMINISTIC SCHEME MATCHING RESULTS (USE ONLY THESE — DO NOT RECOMMEND EXCLUDED SCHEMES!):\n"
            + json.dumps(compact_matches, ensure_ascii=False)
            + "\nEXCLUDED / NOT ELIGIBLE SCHEMES (DO NOT RECOMMEND): "
            + json.dumps(excluded_names, ensure_ascii=False)
            + (
                f"\nNEXT MISSING ELIGIBILITY QUESTION TO ASK (ask ONLY this one question naturally in {language}): {next_scheme_q}"
                if next_scheme_q
                else "\nALL KEY ELIGIBILITY INFO COLLECTED: Briefly summarize the matched schemes (only likely_eligible / potentially_eligible) and what documents are needed."
            )
        )
    else:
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

    domain_lock = f"\n\n{DOMAIN_SYSTEM_RULES[effective_primary]}" if effective_primary in DOMAIN_SYSTEM_RULES else ""
    language_lock = (
        f"\n\nSTRICT RESPONSE LANGUAGE: {language}. "
        + (
            "Respond ENTIRELY in natural, respectful Telugu script (తెలుగు). Do NOT switch to English sentences."
            if language == "Telugu"
            else "Respond in clear, simple English."
            if language == "English"
            else "Respond in natural Tenglish matching the user."
        )
    )

    system_instruction = (
        SYSTEM_PROMPT
        + domain_lock
        + language_lock
        + f"\nPRIMARY CONVERSATION CATEGORY: {effective_primary}"
        + (f"\nCROSS-CATEGORY REQUEST DETECTED: {cross_category} (Answer this clearly while keeping the {effective_primary} context intact!)" if cross_category and effective_primary not in STRICT_DOMAINS else "")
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
            for s in matched_schemes[:5]
        ],
        "action_plan": action_plan,
        "suggested_followups": suggested_followups,
        "related_categories": related_categories,
        "provider_used": provider_used,
        "provider_unavailable": provider_unavailable,
        "next_question": next_scheme_q,
        "scheme_match": scheme_match,
    }
