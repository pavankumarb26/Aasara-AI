import json
import os

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCHEMES_KB_FILE = os.path.join(BASE_DIR, "data", "schemes_kb.json")
GUIDES_FILE = os.path.join(BASE_DIR, "data", "document_guides.json")
OFFICES_FILE = os.path.join(BASE_DIR, "data", "government_offices.json")
EMERGENCY_FILE = os.path.join(BASE_DIR, "data", "emergency_contacts.json")
INSTRUCTIONS_FILE = os.path.join(BASE_DIR, "data", "emergency_instructions.json")


def _read_json(path: str) -> dict:
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def get_schemes_kb() -> dict:
    return _read_json(SCHEMES_KB_FILE)


def list_categories() -> list[dict]:
    return get_schemes_kb().get("categories", [])


def search_schemes(
    category: str = "",
    department: str = "",
    government_level: str = "",
    query: str = "",
) -> list[dict]:
    schemes = get_schemes_kb().get("schemes", [])
    cat = (category or "").strip().lower()
    dept = (department or "").strip().lower()
    gov = (government_level or "").strip().lower()
    q = (query or "").strip().lower()

    results = []
    for s in schemes:
        if cat and cat not in ("policies", "schemes") and s.get("category", "").lower() != cat:
            continue
        if dept and dept not in s.get("department", "").lower():
            continue
        if gov and gov not in s.get("government_level", "").lower():
            continue
        if q:
            haystack = " ".join([
                str(s.get("name", "")),
                str(s.get("name_te", "")),
                str(s.get("description", "")),
                str(s.get("description_te", "")),
                str(s.get("department", "")),
                str(s.get("subcategory", "")),
                str(s.get("category", "")),
            ]).lower()
            if q not in haystack:
                continue
        results.append(s)
    return results


def get_scheme_by_id(scheme_id: str) -> dict | None:
    for s in get_schemes_kb().get("schemes", []):
        if s.get("id") == scheme_id:
            return s
    return None


def _norm_bool(val):
    if isinstance(val, bool):
        return val
    if isinstance(val, str):
        low = val.strip().lower()
        if low in ("true", "yes", "1", "registered", "అవును"):
            return True
        if low in ("false", "no", "0", "not registered", "కాదు", "లేదు"):
            return False
    return None


def _norm_occupation(raw: str | None) -> str:
    low = (raw or "").strip().lower()
    if any(k in low for k in ("fisherm", "fisher", "marine", "మత్స్యకారు")):
        return "fisherman"
    if any(k in low for k in ("farmer", "agri", "రైతు")):
        return "farmer"
    if any(k in low for k in ("student", "study", "b.tech", "btech", "college", "విద్యార్థి")):
        return "student"
    if any(k in low for k in ("construction", "bocw", "భవన నిర్మాణ")):
        return "construction_worker"
    if any(k in low for k in ("esic", "salaried", "employee")):
        return "esic_insured"
    if any(k in low for k in ("senior", "retired", "వృద్ధ")):
        return "senior_citizen"
    return low


def evaluate_eligibility(scheme_id: str, facts: dict) -> dict:
    """
    Deterministic preliminary eligibility & document-readiness check.
    Uses ONLY structured rules present in schemes_kb.json — never invents approval
    or unverified limits. Explicitly separates:
      - likely_eligible (all verified mandatory checks met, no missing mandatory info)
      - potentially_eligible (relevant, no mandatory failure, missing info / needs verification)
      - not_eligible (at least one verified mandatory criterion failed)
    """
    scheme = get_scheme_by_id(scheme_id)
    if not scheme:
        return {"found": False, "error": "Scheme not found"}

    rules = scheme.get("eligibility", {}) or {}
    cat = (scheme.get("category") or "").lower()
    subcat = (scheme.get("subcategory") or "").lower()
    checks: list[dict] = []
    missing_info: list[str] = []
    missing_info_te: list[str] = []
    has_failure = False
    matched_signal = False

    user_state = (facts.get("state") or "").strip()
    user_occ = _norm_occupation(facts.get("occupation"))
    user_age = facts.get("age")
    try:
        user_age_num = int(user_age) if user_age is not None and str(user_age).strip() != "" else None
    except (TypeError, ValueError):
        user_age_num = None

    user_income = facts.get("annual_income")
    try:
        user_income_num = float(user_income) if user_income is not None and str(user_income).strip() != "" else None
    except (TypeError, ValueError):
        user_income_num = None

    # 1. State / Region check
    req_state = rules.get("state")
    if req_state and req_state.lower() == "andhra pradesh":
        if not user_state:
            missing_info.append("State of residence (must be Andhra Pradesh)")
            missing_info_te.append("మీరు ఏ రాష్ట్రంలో నివసిస్తున్నారు? (ఆంధ్రప్రదేశ్ అయి ఉండాలి)")
        else:
            is_ap = user_state.lower() in ("andhra pradesh", "ap", "ఆంధ్రప్రదేశ్", "ఆంధ్ర")
            if is_ap:
                matched_signal = True
            else:
                has_failure = True
            checks.append({
                "criterion": "Andhra Pradesh residence",
                "criterion_te": "ఆంధ్రప్రదేశ్ నివాసి",
                "met": is_ap,
                "note": f"Reported state: {user_state}",
                "note_te": f"రాష్ట్రం: {user_state}",
            })

    # 2. Occupation / Worker-type / Course relevance check
    req_occ = (rules.get("occupation") or "").lower()
    if req_occ in ("active_fisherman", "marine_fisherman"):
        if not user_occ:
            missing_info.append("Occupation confirmation (active/marine fisherman)")
            missing_info_te.append("మీ వృత్తి (మత్స్యకారుడు) నిర్ధారణ")
        else:
            is_fisher = user_occ == "fisherman"
            if is_fisher:
                matched_signal = True
            else:
                has_failure = True
            checks.append({
                "criterion": "Occupation: Active / Marine Fisherman",
                "criterion_te": "వృత్తి: మత్స్యకారుడు",
                "met": is_fisher,
                "note": f"Occupation provided: {user_occ}",
                "note_te": f"వృత్తి: {user_occ}",
            })

    req_worker = (rules.get("worker_type") or "").lower()
    if req_worker == "construction_worker":
        if not user_occ:
            missing_info.append("Worker type (registered BOCW construction worker)")
            missing_info_te.append("భవన నిర్మాణ కార్మిక (BOCW) రిజిస్ట్రేషన్ వివరాలు")
        else:
            is_cw = user_occ == "construction_worker"
            if is_cw:
                matched_signal = True
            else:
                has_failure = True
            checks.append({
                "criterion": "Registered construction worker (BOCW)",
                "criterion_te": "నమోదిత భవన నిర్మాణ కార్మికుడు (BOCW)",
                "met": is_cw,
                "note": f"Occupation provided: {user_occ}",
                "note_te": f"వృత్తి: {user_occ}",
            })
    elif req_worker == "esic_insured":
        if not user_occ:
            missing_info.append("ESIC insurance coverage status")
            missing_info_te.append("ESIC బీమా కవరేజ్ ఉందా?")
        else:
            is_esic = user_occ == "esic_insured"
            if is_esic:
                matched_signal = True
            else:
                has_failure = True
            checks.append({
                "criterion": "ESIC insured employee (IP Number)",
                "criterion_te": "ESIC బీమా ఉద్యోగి",
                "met": is_esic,
                "note": f"Occupation provided: {user_occ}",
                "note_te": f"వృత్తి: {user_occ}",
            })

    # Education schemes require student/course relevance
    if cat == "education":
        has_course = bool(facts.get("course"))
        if user_occ == "student" or has_course:
            matched_signal = True
            checks.append({
                "criterion": "Student / higher education course",
                "criterion_te": "విద్యార్థి / ఉన్నత విద్యా కోర్సు",
                "met": True,
                "note": f"Course/occupation: {facts.get('course') or user_occ}",
                "note_te": f"కోర్సు/వృత్తి: {facts.get('course') or user_occ}",
            })
        elif user_occ in ("fisherman", "farmer", "construction_worker", "senior_citizen", "esic_insured"):
            has_failure = True
            checks.append({
                "criterion": "Student / education beneficiary",
                "criterion_te": "విద్యార్థి అర్హత",
                "met": False,
                "note": f"Scheme is for students; reported occupation is {user_occ}.",
                "note_te": f"ఈ పథకం విద్యార్థులకు మాత్రమే (మీ వృత్తి: {user_occ}).",
            })
        else:
            missing_info.append("Course level and student status")
            missing_info_te.append("విద్యార్థి / చదువుతున్న కోర్సు వివరాలు")

    # Incident-based schemes only apply if relevant incident/medical need is mentioned
    incident_cause = (facts.get("incident_cause") or "").lower()
    if subcat in ("road_accident_death_injury", "death_accident_insurance"):
        if not incident_cause and not any(k in str(facts).lower() for k in ("accident", "death", "dead", "widow", "injury", "ప్రమాద", "మరణ")):
            has_failure = True
            checks.append({
                "criterion": "Applicable accident / bereavement incident",
                "criterion_te": "ప్రమాద / మరణ సందర్భం",
                "met": False,
                "note": "Only relevant when a road accident, injury, or bereavement claim applies.",
                "note_te": "ప్రమాదం, గాయం లేదా మరణ క్లెయిమ్ సందర్భాలలో మాత్రమే వర్తిస్తుంది.",
            })
        else:
            matched_signal = True

    # Certificate-only services stay available as supporting documents, not headline welfare recommendations unless asked
    is_certificate = cat == "certificates"
    if subcat == "death_certificate" and not incident_cause and facts.get("marital_status") != "widow":
        has_failure = True
        checks.append({
            "criterion": "Bereavement / death registration need",
            "criterion_te": "మరణ నమోదు అవసరం",
            "met": False,
            "note": "Only needed following a death in the family.",
            "note_te": "కుటుంబంలో మరణం జరిగినప్పుడు మాత్రమే అవసరం.",
        })

    # 3. Age check (with special fisherman age relaxation ONLY where documented in scheme rule)
    min_age = rules.get("min_age")
    max_age = rules.get("max_age")
    special_fisher_min = rules.get("special_min_age_fisherman")
    effective_min_age = special_fisher_min if (special_fisher_min is not None and user_occ == "fisherman") else min_age
    if effective_min_age is not None:
        if user_age_num is None:
            missing_info.append(f"Applicant age (minimum {effective_min_age} required)")
            missing_info_te.append(f"దరఖాస్తుదారు వయస్సు (కనీసం {effective_min_age} ఏళ్లు ఉండాలి)")
        else:
            met = user_age_num >= effective_min_age
            if not met:
                has_failure = True
            else:
                matched_signal = True
            note_extra = " (special category age relaxation — verify locally)" if (special_fisher_min is not None and user_occ == "fisherman") else ""
            checks.append({
                "criterion": f"Minimum age {effective_min_age}{note_extra}",
                "criterion_te": f"కనీస వయస్సు {effective_min_age} ఏళ్లు",
                "met": met,
                "note": f"Age provided: {user_age_num}",
                "note_te": f"మీ వయస్సు: {user_age_num} ఏళ్లు",
            })

    if max_age is not None:
        if user_age_num is None:
            missing_info.append(f"Applicant age (maximum {max_age})")
            missing_info_te.append(f"దరఖాస్తుదారు వయస్సు (గరిష్టంగా {max_age} ఏళ్లు)")
        else:
            met = user_age_num <= max_age
            if not met:
                has_failure = True
            checks.append({
                "criterion": f"Maximum age {max_age}",
                "criterion_te": f"గరిష్ట వయస్సు {max_age} ఏళ్లు",
                "met": met,
                "note": f"Age provided: {user_age_num}",
                "note_te": f"మీ వయస్సు: {user_age_num} ఏళ్లు",
            })

    # 4. Income limit check (only where explicitly verified in scheme rules)
    max_income = rules.get("max_annual_income")
    if max_income is not None:
        if user_income_num is None:
            missing_info.append(f"Annual family income (limit: Rs. {int(max_income):,})")
            missing_info_te.append(f"కుటుంబ వార్షిక ఆదాయం (పరిమితి: రూ. {int(max_income):,})")
        else:
            met = user_income_num <= float(max_income)
            if not met:
                has_failure = True
            else:
                matched_signal = True
            checks.append({
                "criterion": f"Annual income ≤ ₹{int(max_income):,}",
                "criterion_te": f"వార్షిక ఆదాయం ≤ ₹{int(max_income):,}",
                "met": met,
                "note": f"Income provided: ₹{int(user_income_num):,}",
                "note_te": f"మీ ఆదాయం: ₹{int(user_income_num):,}",
            })
    elif cat in ("education", "fisheries", "pensions") and user_income_num is None:
        # Ask for income when missing for major welfare schemes even if exact ceiling varies by GO
        missing_info.append("Annual family income (exact ceiling varies by current GO; verify officially)")
        missing_info_te.append("కుటుంబ వార్షిక ఆదాయం (ప్రస్తుత GO ప్రకారం నిర్ధారించాలి)")

    # 5. Gender check (e.g. AICTE Pragati)
    req_gender = rules.get("gender")
    if req_gender:
        gender = (facts.get("gender") or facts.get("student_gender") or "").strip().lower()
        if not gender:
            missing_info.append(f"Applicant gender (scheme is for {req_gender} beneficiaries)")
            missing_info_te.append(f"లింగం ({req_gender} లబ్ధిదారులకు మాత్రమే)")
        else:
            met = gender == req_gender.lower()
            if not met:
                has_failure = True
            checks.append({
                "criterion": f"Gender: {req_gender}",
                "criterion_te": f"లింగం: {req_gender}",
                "met": met,
                "note": f"Gender provided: {gender}",
                "note_te": f"లింగం: {gender}",
            })

    # 6. Marital status check (e.g. Widow pension)
    req_marital = (rules.get("marital_status") or "").lower()
    if req_marital == "widow":
        marital = (facts.get("marital_status") or "").strip().lower()
        if not marital:
            has_failure = True
            checks.append({
                "criterion": "Widow status (spouse deceased)",
                "criterion_te": "వితంతు అర్హత",
                "met": False,
                "note": "Widow status not reported.",
                "note_te": "వితంతు స్థితి తెలియజేయలేదు.",
            })
        else:
            met = marital == "widow"
            if not met:
                has_failure = True
            else:
                matched_signal = True
            checks.append({
                "criterion": "Widow status",
                "criterion_te": "వితంతు స్థితి",
                "met": met,
                "note": f"Status provided: {marital}",
                "note_te": f"స్థితి: {marital}",
            })

    # 7. Disability % check
    min_dis = rules.get("min_disability_pct")
    if min_dis is not None:
        pct = facts.get("disability_pct")
        if pct is None:
            has_failure = True
            checks.append({
                "criterion": f"SADAREM disability >= {min_dis}%",
                "criterion_te": f"వైకల్యం >= {min_dis}% (SADAREM)",
                "met": False,
                "note": "Disability status/percentage not reported.",
                "note_te": "వైకల్య వివరాలు తెలియజేయలేదు.",
            })
        else:
            try:
                pct_num = float(pct)
                met = pct_num >= min_dis
                if not met:
                    has_failure = True
                else:
                    matched_signal = True
                checks.append({
                    "criterion": f"Disability >= {min_dis}%",
                    "criterion_te": f"వైకల్యం >= {min_dis}%",
                    "met": met,
                    "note": f"Disability %: {pct_num}%",
                    "note_te": f"వైకల్యం: {pct_num}%",
                })
            except (TypeError, ValueError):
                missing_info.append("Valid disability percentage")
                missing_info_te.append("వైకల్య శాతం (SADAREM)")

    # 8. Registration requirement (e.g. fisherman / NFDP registration)
    req_reg = (rules.get("registration_required") or "").lower()
    if req_reg == "fisherman_nfdp":
        reg_val = _norm_bool(facts.get("fisherman_registered"))
        if reg_val is None:
            missing_info.append("Fisheries Department / NFDP registration status")
            missing_info_te.append("మత్స్యశాఖ / NFDP ప్రభుత్వ రిజిస్ట్రేషన్ ఉందా?")
        else:
            if not reg_val:
                has_failure = True
            else:
                matched_signal = True
            checks.append({
                "criterion": "Fisheries Department / NFDP registration",
                "criterion_te": "మత్స్యశాఖ / NFDP రిజిస్ట్రేషన్",
                "met": reg_val,
                "note": "Registered" if reg_val else "Not registered yet",
                "note_te": "రిజిస్ట్రేషన్ ఉంది" if reg_val else "ఇంకా రిజిస్ట్రేషన్ చేసుకోలేదు",
            })

    # 9. Document readiness check
    provided_docs = {
        str(d).strip().lower()
        for d in (facts.get("available_documents") or facts.get("documents") or [])
    }
    required_docs = scheme.get("required_documents", [])
    doc_status = []
    for doc_name in required_docs:
        matched = any(p in doc_name.lower() or doc_name.lower() in p for p in provided_docs) if provided_docs else False
        doc_status.append({
            "document": doc_name,
            "status": "Available" if matched else "Missing / Not yet confirmed",
        })

    # Strict final classification
    if has_failure:
        status = "not_eligible"
        preliminary_status = "likely_not_eligible"
    elif checks and all(c["met"] for c in checks) and not missing_info and matched_signal:
        status = "likely_eligible"
        preliminary_status = "preliminary_eligible_verify_officially"
    else:
        status = "potentially_eligible"
        preliminary_status = "needs_more_info"

    return {
        "found": True,
        "scheme_id": scheme_id,
        "scheme_name": scheme.get("name"),
        "status": status,
        "preliminary_status": preliminary_status,
        "is_certificate": is_certificate,
        "checks": checks,
        "missing_information": missing_info,
        "missing_information_te": missing_info_te,
        "document_readiness": doc_status,
        "official_website": scheme.get("official_website"),
        "verification_disclaimer": (
            "Preliminary guidance only. Official eligibility and sanction are decided solely by the concerned Government department."
        ),
    }


def match_schemes_by_profile(facts: dict, language: str = "English") -> dict:
    """
    Match ALL verified schemes in schemes_kb.json against the citizen's extracted facts.
    Returns ONLY relevant schemes in likely_eligible & potentially_eligible;
    excluded/incompatible schemes are placed separately in not_eligible.
    """
    kb = get_schemes_kb()
    all_schemes = kb.get("schemes", [])
    likely, potential, not_eligible = [], [], []

    occ = _norm_occupation(facts.get("occupation"))
    for scheme in all_schemes:
        assessment = evaluate_eligibility(scheme.get("id", ""), facts)
        status = assessment.get("status")
        cat = (scheme.get("category") or "").lower()

        # Score relevance deterministically
        score = sum(2 for c in assessment.get("checks", []) if c.get("met"))
        if occ == "fisherman" and cat == "fisheries":
            score += 4
        elif occ == "student" and cat == "education":
            score += 4
        elif cat == "certificates":
            score -= 1  # Keep certificates lower than welfare/benefit schemes

        entry = {
            "scheme": scheme,
            "assessment": assessment,
            "relevance_score": score,
        }
        if status == "not_eligible":
            not_eligible.append(entry)
        elif status == "likely_eligible":
            likely.append(entry)
        else:
            potential.append(entry)

    likely.sort(key=lambda x: x["relevance_score"], reverse=True)
    potential.sort(key=lambda x: x["relevance_score"], reverse=True)

    disclaimer = (
        "ఇది ధృవీకరించబడిన ప్రభుత్వ పథకాల నిబంధనల ఆధారంగా AI ప్రాథమిక అంచనా మాత్రమే. అధికారిక అర్హతను సంబంధిత ప్రభుత్వ శాఖ నిర్ధారిస్తుంది."
        if language == "Telugu"
        else "This is an AI-assisted preliminary eligibility estimate based on verified scheme rules, not an official government approval."
    )
    return {
        "success": True,
        "disclaimer": disclaimer,
        "last_verified": kb.get("last_verified"),
        "likely_eligible": likely,
        "potentially_eligible": potential,
        "not_eligible": not_eligible,
        "counts": {
            "likely_eligible": len(likely),
            "potentially_eligible": len(potential),
            "not_eligible": len(not_eligible),
        },
    }


def get_next_scheme_question(facts: dict, language: str = "Telugu") -> str | None:
    """Ask ONLY the single most useful missing eligibility question (never repeats known facts)."""
    is_te = language == "Telugu"
    occ = _norm_occupation(facts.get("occupation"))

    if not occ:
        return (
            "మీరు ఏ వృత్తి చేస్తున్నారు? (ఉదా: మత్స్యకారుడు, రైతు, విద్యార్థి, కార్మికుడు)"
            if is_te
            else "What is your occupation? (e.g., fisherman, farmer, student, worker)"
        )
    if facts.get("age") is None:
        return "మీ వయస్సు ఎంత?" if is_te else "What is your age?"
    if not (facts.get("state") or "").strip():
        return (
            "మీరు ఏ రాష్ట్రంలో నివసిస్తున్నారు?"
            if is_te
            else "Which state do you live in?"
        )
    if occ == "fisherman" and _norm_bool(facts.get("fisherman_registered")) is None:
        return (
            "మీరు మత్స్యకారులుగా ప్రభుత్వ (మత్స్యశాఖ / NFDP) రిజిస్ట్రేషన్ చేసుకున్నారా?"
            if is_te
            else "Are you registered as a fisherman with the Fisheries Department / NFDP?"
        )
    if facts.get("annual_income") is None:
        return (
            "మీ కుటుంబ వార్షిక ఆదాయం సుమారుగా ఎంత?"
            if is_te
            else "What is your approximate annual family income?"
        )
    if not (facts.get("district") or facts.get("location_mentioned")):
        return (
            "మీరు ఏ జిల్లాలో నివసిస్తున్నారు?"
            if is_te
            else "Which district do you live in?"
        )
    return None


def get_emergency_contacts() -> list[dict]:
    return _read_json(EMERGENCY_FILE).get("contacts", [])


def get_emergency_instructions() -> list[dict]:
    return _read_json(INSTRUCTIONS_FILE).get("categories", [])


def get_document_guides() -> list[dict]:
    return _read_json(GUIDES_FILE).get("guides", [])


def get_offices_summary() -> list[dict]:
    return _read_json(OFFICES_FILE).get("offices", [])
