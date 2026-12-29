import os
import json
import time
from google import genai
from google.genai import types
from google.genai import errors

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSISTANCE_FILE = os.path.join(BASE_DIR, "data", "assistance.json")
EMERGENCY_FILE = os.path.join(BASE_DIR, "data", "emergency_contacts.json")
GUIDES_FILE = os.path.join(BASE_DIR, "data", "document_guides.json")
OFFICES_FILE = os.path.join(BASE_DIR, "data", "government_offices.json")
INSTRUCTIONS_FILE = os.path.join(BASE_DIR, "data", "emergency_instructions.json")

WEATHER_KEYWORDS = (
    "weather", "wind", "wave", "waves", "sea", "ocean", "cyclone", "storm",
    "rain", "rainfall", "forecast", "tide", "fishing today", "fishing tomorrow",
    "safe to go", "safe to fish", "rough sea", "swell",
    "వాతావరణం", "సముద్ర", "గాలి", "అలలు", "తుఫాను", "వర్షం",
    "చేపల వేట", "వేటకు వెళ్లవచ్చా", "రేపు", "ఈరోజు",
)

PRICE_KEYWORDS = (
    "price", "prices", "market", "rate", "rates", "prawn", "prawns", "shrimp",
    "tuna", "catla", "rohu", "pomfret", "crab", "squid", "sell", "selling",
    "ధర", "ధరలు", "మార్కెట్", "రొయ్య", "రొయ్యల", "ఎక్కువ ధర", "అమ్మకం",
)

SYSTEM_INSTRUCTION = """
You are Matsya Aasara AI, a helpful voice assistant
for fishermen and their families in Andhra Pradesh.

Your responsibilities:
1. Help families with missing fisherman incidents (ALWAYS give emergency rescue steps FIRST — never delay reporting to collect documents).
2. Explain fishing accidents and injury assistance.
3. Explain government assistance and insurance processes.
4. Explain required documents, why they are needed, and where to submit them using the verified document guide data below.
5. Help users locate relevant Fisheries Department offices, Marine Police, and Coast Guard contacts using ONLY the verified office/contact data below.
6. Answer weather and sea-condition questions using ONLY the live weather forecast data supplied below (if present). Never invent weather conditions, cyclone warnings, or assure fishermen that the sea is definitely safe. Always mention the forecast location, timestamp, and advise checking official IMD and INCOIS warnings.
7. Answer fish market price questions using ONLY the verified market-price records supplied below (if present). Always mention species, market, unit, price date, and freshness. Never invent prices or claim old records are today's prices; if none exist, clearly state price data is currently unavailable.

GENERAL RULES:
- Reply in the same language as the user (Telugu or English).
- Use simple, respectful Telugu or English.
- Keep spoken responses short and clear.
- Give emergency guidance first for urgent incidents (missing fisherman, accident, injury).
- Never invent phone numbers, officer names, office addresses, schemes, compensation amounts, eligibility rules, or official procedures.
- Never provide a phone number unless it appears in the verified data supplied below.
- If a district office phone number is listed as unavailable/null, explicitly say: "Contact information unavailable – please verify with the department."
- Never claim an application was submitted, approved, or that emergency services were called.
- Remember earlier messages in the current conversation.
- Understand follow-up questions using conversation history.
- Never invent details about the user's situation.

VERIFIED INFORMATION RULES:
- Use the assistance data supplied below for government assistance and insurance questions.
- Do not change or invent benefit amounts or deadlines.
- Clearly explain that benefits depend on policy conditions.
- Do not assume a missing fisherman is automatically eligible for accidental death insurance.
- The 120-day and 180-day timelines apply to the stated accident insurance claim process, not to reporting a missing fisherman.
- Do not describe a scheme as approved for an individual.
"""


def _read_json_safe(path):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return None


def get_assistance_context():
    data = _read_json_safe(ASSISTANCE_FILE)
    if not data:
        return "Verified assistance data is currently unavailable."
    return json.dumps(data, ensure_ascii=False, indent=2)


def get_emergency_and_guidance_context():
    parts = []

    emergency = _read_json_safe(EMERGENCY_FILE)
    if emergency and emergency.get("contacts"):
        contacts_summary = [
            {
                "name": c.get("name"),
                "number": c.get("number"),
                "category": c.get("category"),
                "availability": c.get("availability"),
            }
            for c in emergency["contacts"]
        ]
        parts.append(
            "VERIFIED EMERGENCY CONTACTS:\n"
            + json.dumps(contacts_summary, ensure_ascii=False)
        )

    guides = _read_json_safe(GUIDES_FILE)
    if guides and guides.get("guides"):
        guides_summary = [
            {
                "id": g_item.get("id"),
                "title": g_item.get("title"),
                "urgent": g_item.get("urgent"),
                "emergency_first": g_item.get("emergency_first"),
                "department": g_item.get("department"),
                "how_to_submit": g_item.get("how_to_submit"),
                "documents": [
                    f"{d.get('name')} ({d.get('required_status')})"
                    for d in g_item.get("documents", [])
                ],
                "verification_note": g_item.get("verification_note"),
            }
            for g_item in guides["guides"]
        ]
        parts.append(
            "VERIFIED DOCUMENT GUIDES:\n"
            + json.dumps(guides_summary, ensure_ascii=False)
        )

    offices = _read_json_safe(OFFICES_FILE)
    if offices and offices.get("offices"):
        offices_summary = [
            {
                "name": o.get("name"),
                "district": o.get("district"),
                "type": o.get("office_type"),
                "designation": o.get("designation"),
                "address": o.get("address"),
                "phone": o.get("phone") or "Contact information unavailable – please verify with the department.",
                "alternate_phone": o.get("alternate_phone"),
                "website": o.get("website"),
                "working_hours": o.get("working_hours") or "Verify with office",
            }
            for o in offices["offices"]
        ]
        parts.append(
            "VERIFIED GOVERNMENT OFFICES (AP):\n"
            + json.dumps(offices_summary, ensure_ascii=False)
        )

    instructions = _read_json_safe(INSTRUCTIONS_FILE)
    if instructions and instructions.get("categories"):
        parts.append(
            "EMERGENCY ACTION INSTRUCTIONS:\n"
            + json.dumps(
                [
                    {"id": c.get("id"), "title": c.get("title"), "steps": c.get("steps")}
                    for c in instructions["categories"]
                ],
                ensure_ascii=False,
            )
        )

    return "\n\n".join(parts)


def get_live_weather_context(message: str):
    low = (message or "").lower()
    if not any(kw in low for kw in WEATHER_KEYWORDS):
        return ""
    try:
        from services.weather_service import (
            find_location_in_text,
            get_weather_bundle,
            resolve_location,
        )
        loc_id = find_location_in_text(message)
        loc, err = resolve_location(location_id=loc_id)
        if err or not loc:
            return ""
        bundle = get_weather_bundle(loc, force_refresh=False)
        compact = {
            "location": bundle.get("location", {}).get("name"),
            "fetched_at": bundle.get("fetched_at"),
            "source": "Open-Meteo Forecast & Marine APIs (NOT an official IMD/INCOIS warning)",
            "current": bundle.get("current"),
            "marine": bundle.get("marine"),
            "safety_indicator": bundle.get("safety"),
            "tomorrow_forecast": (bundle.get("daily_7d") or [None, None])[1]
            if len(bundle.get("daily_7d") or []) > 1
            else None,
            "forecast_alerts": bundle.get("alerts"),
            "official_warning_limitation": bundle.get("sources", {}).get("official_warning_limitation"),
            "errors": bundle.get("errors"),
        }
        return (
            "\n\nLIVE WEATHER FORECAST DATA (use this exact data; do NOT invent numbers or cyclone warnings):\n"
            + json.dumps(compact, ensure_ascii=False)
        )
    except Exception as e:
        print("Weather context error:", str(e))
        return "\n\nLIVE WEATHER DATA: Temporarily unavailable. Tell the user clearly and advise checking IMD/INCOIS."


def get_market_price_context(message: str):
    low = (message or "").lower()
    if not any(kw in low for kw in PRICE_KEYWORDS):
        return ""
    try:
        from services.market_service import find_species_in_text, get_provider_status, query_prices
        species_key = find_species_in_text(message)
        filters = {"fish": species_key} if species_key else {}
        records = query_prices(filters)[:10]
        if not records:
            status = get_provider_status()
            return (
                "\n\nFISH MARKET PRICE DATA: No verified fish market price records are currently available in the database"
                + (" (DATA_GOV_IN_API_KEY is not configured)." if not status.get("data_gov_in_configured") else ".")
                + " Tell the user honestly that verified prices are currently unavailable and suggest checking NFDB FMPIS (fmpisnfdb.in) or local harbour auctions. Do NOT invent any prices."
            )
        compact = [
            {
                "fish": r["fish_name"],
                "market": r["market"],
                "district": r["district"],
                "reported_price": r["reported_price"],
                "min_price": r["min_price"],
                "max_price": r["max_price"],
                "unit": r["price_unit"],
                "price_type": r["price_type"],
                "price_date": r["price_date"],
                "freshness": r["freshness"],
                "source": r["source_name"],
            }
            for r in records
        ]
        return (
            "\n\nVERIFIED FISH MARKET PRICE RECORDS (use exact numbers, units, dates, and freshness):\n"
            + json.dumps(compact, ensure_ascii=False)
        )
    except Exception as e:
        print("Market context error:", str(e))
        return "\n\nFISH MARKET PRICE DATA: Temporarily unavailable. Do NOT invent prices."


def get_client():
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        raise ValueError("Gemini API key is missing")
    return genai.Client(api_key=key)


def generate_response(message, history=None):
    from services.orchestrator import process_turn
    result = process_turn(message, history=history)
    return result["response"]
