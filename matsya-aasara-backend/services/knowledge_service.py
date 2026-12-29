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
        if cat and cat != "policies" and s.get("category", "").lower() != cat:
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


def evaluate_eligibility(scheme_id: str, facts: dict) -> dict:
    """
    Deterministic preliminary eligibility & document-readiness check.
    Never invents approval; explicitly notes what still needs official verification.
    """
    scheme = get_scheme_by_id(scheme_id)
    if not scheme:
        return {"found": False, "error": "Scheme not found"}

    rules = scheme.get("eligibility", {})
    checks = []
    missing_info = []
    preliminary_status = "needs_more_info"

    # State check
    req_state = rules.get("state")
    if req_state and req_state.lower() == "andhra pradesh":
        user_state = (facts.get("state") or "Andhra Pradesh").strip()
        checks.append({
            "criterion": "Andhra Pradesh residence",
            "met": user_state.lower() in ("andhra pradesh", "ap"),
            "note": f"Reported state: {user_state}",
        })

    # Age check
    min_age = rules.get("min_age")
    if min_age is not None:
        age = facts.get("age")
        if age is None:
            missing_info.append(f"Applicant age (must be {min_age}+)")
        else:
            try:
                age_num = int(age)
                checks.append({
                    "criterion": f"Minimum age {min_age}",
                    "met": age_num >= min_age,
                    "note": f"Age provided: {age_num}",
                })
            except (TypeError, ValueError):
                missing_info.append(f"Valid numeric age ({min_age}+)")

    # Gender check (e.g. AICTE Pragati)
    req_gender = rules.get("gender")
    if req_gender:
        gender = (facts.get("gender") or "").strip().lower()
        if not gender:
            missing_info.append(f"Student gender (scheme is for {req_gender} students)")
        else:
            checks.append({
                "criterion": f"Gender: {req_gender}",
                "met": gender == req_gender.lower(),
                "note": f"Gender provided: {gender}",
            })

    # Disability % check
    min_dis = rules.get("min_disability_pct")
    if min_dis is not None:
        pct = facts.get("disability_pct")
        if pct is None:
            missing_info.append(f"SADAREM disability percentage ({min_dis}%+ required)")
        else:
            try:
                pct_num = float(pct)
                checks.append({
                    "criterion": f"Disability >= {min_dis}%",
                    "met": pct_num >= min_dis,
                    "note": f"Disability %: {pct_num}%",
                })
            except (TypeError, ValueError):
                missing_info.append("Valid disability percentage")

    # Document readiness check
    provided_docs = {str(d).strip().lower() for d in (facts.get("available_documents") or [])}
    required_docs = scheme.get("required_documents", [])
    doc_status = []
    for doc_name in required_docs:
        matched = any(p in doc_name.lower() or doc_name.lower() in p for p in provided_docs) if provided_docs else False
        doc_status.append({
            "document": doc_name,
            "status": "Available" if matched else "Missing / Not yet confirmed",
        })

    if checks and all(c["met"] for c in checks) and not missing_info:
        preliminary_status = "preliminary_eligible_verify_officially"
    elif any(not c["met"] for c in checks):
        preliminary_status = "likely_not_eligible"

    return {
        "found": True,
        "scheme_id": scheme_id,
        "scheme_name": scheme.get("name"),
        "preliminary_status": preliminary_status,
        "checks": checks,
        "missing_information": missing_info,
        "document_readiness": doc_status,
        "official_website": scheme.get("official_website"),
        "verification_disclaimer": "Preliminary guidance only. Official eligibility and sanction are decided solely by the concerned Government department.",
    }


def get_emergency_contacts() -> list[dict]:
    return _read_json(EMERGENCY_FILE).get("contacts", [])


def get_emergency_instructions() -> list[dict]:
    return _read_json(INSTRUCTIONS_FILE).get("categories", [])


def get_document_guides() -> list[dict]:
    return _read_json(GUIDES_FILE).get("guides", [])


def get_offices_summary() -> list[dict]:
    return _read_json(OFFICES_FILE).get("offices", [])
