import hashlib
import json
import math
import os
from datetime import date, datetime, timezone

import requests

from database import SessionLocal
from models import MarketPriceRecord

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MARKET_SOURCES_FILE = os.path.join(BASE_DIR, "data", "market_sources.json")

SYNC_COOLDOWN_SECONDS = 30 * 60  # 30 minutes
_last_sync_attempt_ts: dict[str, datetime] = {}

UNIT_TO_KG = {
    "kg": 1.0,
    "kilogram": 1.0,
    "kilograms": 1.0,
    "quintal": 100.0,
    "qtl": 100.0,
    "ton": 1000.0,
    "tonne": 1000.0,
    "gram": 0.001,
    "grams": 0.001,
    "g": 0.001,
}

FISH_COMMODITY_KEYWORDS = (
    "fish", "prawn", "shrimp", "catla", "katla", "rohu", "crab", "tuna",
    "pomfret", "mackerel", "sardine", "seer", "hilsa", "squid", "cuttlefish",
    "anchovy", "dry fish", "marine",
)


def load_market_config():
    try:
        with open(MARKET_SOURCES_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {"species": [], "reference_markets": [], "official_sources": [], "data_gov_resource_id": ""}


def normalize_species(raw_name: str):
    cfg = load_market_config()
    low = (raw_name or "").strip().lower()
    for sp in cfg.get("species", []):
        if sp["key"] == low:
            return sp
        for kw in sp.get("keywords", []):
            if kw.lower() in low:
                return sp
    return {
        "key": low.replace(" ", "_")[:60] or "fish",
        "name": (raw_name or "Fish").strip()[:100],
        "name_te": None,
        "category": "fish",
    }


def find_species_in_text(text: str):
    low = (text or "").lower()
    cfg = load_market_config()
    # Check specific species before generic "fish"
    ordered = sorted(cfg.get("species", []), key=lambda s: 1 if s["key"] == "fish" else 0)
    for sp in ordered:
        for kw in sp.get("keywords", []):
            if kw.lower() in low:
                return sp["key"]
    return None


def _match_reference_coords(market_name: str, district_name: str):
    cfg = load_market_config()
    m_low = (market_name or "").lower()
    d_low = (district_name or "").lower()
    for ref in cfg.get("reference_markets", []):
        if ref["name"].lower().split()[0] in m_low:
            return ref["lat"], ref["lng"]
    for ref in cfg.get("reference_markets", []):
        if ref["district"].lower() == d_low:
            return ref["lat"], ref["lng"]
    return None, None


def haversine_km(lat1, lng1, lat2, lng2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 1)


def compute_freshness(price_date_str: str):
    try:
        d = date.fromisoformat(str(price_date_str)[:10])
        age_days = (date.today() - d).days
        if age_days <= 2:
            return "current", age_days
        if age_days <= 7:
            return "recent", age_days
        return "historical", age_days
    except ValueError:
        return "unknown", None


def parse_date_flexible(raw: str):
    s = str(raw or "").strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(s, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def _safe_float(val):
    if val is None or val == "":
        return None
    try:
        f = float(val)
        return f if math.isfinite(f) and f >= 0 else None
    except (TypeError, ValueError):
        return None


def make_dedup_key(source_name, state, district, market, species_key, variety, price_date, price_type):
    raw = "|".join([
        str(source_name).lower().strip(),
        str(state).lower().strip(),
        str(district).lower().strip(),
        str(market).lower().strip(),
        str(species_key).lower().strip(),
        str(variety or "").lower().strip(),
        str(price_date).strip(),
        str(price_type).lower().strip(),
    ])
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:48]


def record_to_dict(r: MarketPriceRecord, user_lat=None, user_lng=None):
    freshness, age_days = compute_freshness(r.price_date)
    dist = None
    if user_lat is not None and user_lng is not None and r.market_lat is not None and r.market_lng is not None:
        dist = haversine_km(user_lat, user_lng, r.market_lat, r.market_lng)

    reported = r.modal_price if r.modal_price is not None else (
        r.max_price if r.max_price is not None else r.min_price
    )

    return {
        "id": r.id,
        "fish_name": r.fish_name,
        "fish_name_te": r.fish_name_te,
        "species_key": r.species_key,
        "variety": r.variety,
        "category": r.category,
        "state": r.state,
        "district": r.district,
        "market": r.market,
        "market_location": r.market_location or f"{r.market}, {r.district}",
        "market_lat": r.market_lat,
        "market_lng": r.market_lng,
        "distance_km": dist,
        "min_price": round(r.min_price, 2) if r.min_price is not None else None,
        "max_price": round(r.max_price, 2) if r.max_price is not None else None,
        "modal_price": round(r.modal_price, 2) if r.modal_price is not None else None,
        "reported_price": round(reported, 2) if reported is not None else None,
        "price_unit": r.price_unit,
        "raw_price_unit": r.raw_price_unit,
        "price_type": r.price_type,
        "price_date": r.price_date,
        "freshness": freshness,
        "age_days": age_days,
        "source_name": r.source_name,
        "source_url": r.source_url,
        "retrieved_at": r.retrieved_at.isoformat() if r.retrieved_at else None,
    }


def get_provider_status():
    key = os.getenv("DATA_GOV_IN_API_KEY", "").strip()
    cfg = load_market_config()
    return {
        "data_gov_in_configured": bool(key),
        "resource_id": cfg.get("data_gov_resource_id"),
        "import_key_configured": bool(os.getenv("MARKET_IMPORT_KEY", "").strip()),
        "official_sources": cfg.get("official_sources", []),
    }


def upsert_price_records(records: list[dict]):
    """Insert or update verified market price records without creating duplicates."""
    db = SessionLocal()
    inserted = 0
    updated = 0
    now = datetime.now(timezone.utc)
    try:
        for item in records:
            sp = normalize_species(item.get("fish_name") or item.get("species_key") or "")
            price_date = parse_date_flexible(item.get("price_date"))
            if not price_date:
                continue

            state = str(item.get("state") or "Andhra Pradesh").strip()[:60]
            district = str(item.get("district") or "").strip()[:100]
            market = str(item.get("market") or "").strip()[:120]
            source_name = str(item.get("source_name") or "").strip()[:120]
            if not (district and market and source_name):
                continue

            price_type = str(item.get("price_type") or "wholesale").strip().lower()
            if price_type not in {"wholesale", "retail", "auction"}:
                price_type = "wholesale"

            raw_unit = str(item.get("raw_price_unit") or item.get("price_unit") or "INR/kg").strip()
            min_p = _safe_float(item.get("min_price"))
            max_p = _safe_float(item.get("max_price"))
            mod_p = _safe_float(item.get("modal_price"))
            if min_p is None and max_p is None and mod_p is None:
                continue

            # Normalize INR/quintal -> INR/kg when explicitly marked
            price_unit = item.get("price_unit") or "INR/kg"
            if "quintal" in raw_unit.lower() and "kg" in price_unit.lower():
                min_p = round(min_p / 100.0, 2) if min_p is not None else None
                max_p = round(max_p / 100.0, 2) if max_p is not None else None
                mod_p = round(mod_p / 100.0, 2) if mod_p is not None else None

            variety = str(item.get("variety") or "").strip()[:100] or None
            lat = _safe_float(item.get("market_lat"))
            lng = _safe_float(item.get("market_lng"))
            if lat is None or lng is None:
                lat, lng = _match_reference_coords(market, district)

            dk = make_dedup_key(
                source_name, state, district, market, sp["key"], variety, price_date, price_type
            )
            existing = db.query(MarketPriceRecord).filter(MarketPriceRecord.dedup_key == dk).first()
            if existing:
                existing.min_price = min_p
                existing.max_price = max_p
                existing.modal_price = mod_p
                existing.retrieved_at = now
                updated += 1
            else:
                db.add(
                    MarketPriceRecord(
                        dedup_key=dk,
                        fish_name=sp["name"],
                        fish_name_te=sp.get("name_te"),
                        species_key=sp["key"],
                        variety=variety,
                        category=sp.get("category", "fish"),
                        state=state,
                        district=district,
                        market=market,
                        market_location=item.get("market_location") or f"{market}, {district}",
                        market_lat=lat,
                        market_lng=lng,
                        min_price=min_p,
                        max_price=max_p,
                        modal_price=mod_p,
                        price_unit=price_unit,
                        raw_price_unit=raw_unit,
                        price_type=price_type,
                        price_date=price_date,
                        source_name=source_name,
                        source_url=item.get("source_url"),
                        retrieved_at=now,
                    )
                )
                inserted += 1

        db.commit()
        return {"inserted": inserted, "updated": updated}
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def sync_data_gov_in(state: str = "Andhra Pradesh", force: bool = False):
    api_key = os.getenv("DATA_GOV_IN_API_KEY", "").strip()
    if not api_key:
        return {
            "synced": False,
            "configured": False,
            "message": "DATA_GOV_IN_API_KEY is not configured. Add a free key from data.gov.in to backend .env to enable AGMARKNET sync.",
        }

    now = datetime.now(timezone.utc)
    last_attempt = _last_sync_attempt_ts.get(state)
    if not force and last_attempt and (now - last_attempt).total_seconds() < SYNC_COOLDOWN_SECONDS:
        return {"synced": False, "configured": True, "skipped_cooldown": True}

    _last_sync_attempt_ts[state] = now
    cfg = load_market_config()
    resource_id = cfg.get("data_gov_resource_id", "9ef84268-d588-465a-a308-a864a43d0070")
    url = f"https://api.data.gov.in/resource/{resource_id}"

    try:
        resp = requests.get(
            url,
            params={
                "api-key": api_key,
                "format": "json",
                "limit": 500,
                "filters[state]": state,
            },
            timeout=15,
        )
        if resp.status_code != 200:
            return {
                "synced": False,
                "configured": True,
                "message": f"data.gov.in returned HTTP {resp.status_code}.",
            }
        data = resp.json()
        raw_records = data.get("records", [])
        fish_rows = []
        for row in raw_records:
            commodity = str(row.get("commodity") or "")
            low = commodity.lower()
            if not any(kw in low for kw in FISH_COMMODITY_KEYWORDS):
                continue
            fish_rows.append({
                "fish_name": commodity,
                "variety": row.get("variety"),
                "state": row.get("state") or state,
                "district": row.get("district") or "",
                "market": row.get("market") or "",
                "min_price": row.get("min_price"),
                "max_price": row.get("max_price"),
                "modal_price": row.get("modal_price"),
                "price_unit": "INR/kg",
                "raw_price_unit": "INR/quintal",
                "price_type": "wholesale",
                "price_date": row.get("arrival_date"),
                "source_name": "data.gov.in (AGMARKNET Mandi)",
                "source_url": f"https://data.gov.in/resource/{resource_id}",
            })

        result = upsert_price_records(fish_rows) if fish_rows else {"inserted": 0, "updated": 0}
        return {
            "synced": True,
            "configured": True,
            "total_api_records": len(raw_records),
            "fish_records_matched": len(fish_rows),
            **result,
        }
    except Exception as e:
        return {
            "synced": False,
            "configured": True,
            "message": f"Could not reach data.gov.in API: {str(e)[:180]}",
        }


def query_prices(filters: dict):
    db = SessionLocal()
    try:
        q = db.query(MarketPriceRecord)
        if filters.get("state"):
            q = q.filter(MarketPriceRecord.state.ilike(f"%{filters['state'].strip()}%"))
        if filters.get("district"):
            q = q.filter(MarketPriceRecord.district.ilike(f"%{filters['district'].strip()}%"))
        if filters.get("market"):
            q = q.filter(MarketPriceRecord.market.ilike(f"%{filters['market'].strip()}%"))
        if filters.get("price_type"):
            q = q.filter(MarketPriceRecord.price_type == filters["price_type"].strip().lower())
        if filters.get("date"):
            parsed = parse_date_flexible(filters["date"])
            if parsed:
                q = q.filter(MarketPriceRecord.price_date == parsed)
        if filters.get("fish"):
            sp = normalize_species(filters["fish"])
            term = filters["fish"].strip()
            q = q.filter(
                (MarketPriceRecord.species_key == sp["key"])
                | MarketPriceRecord.fish_name.ilike(f"%{term}%")
                | MarketPriceRecord.variety.ilike(f"%{term}%")
            )

        rows = q.order_by(MarketPriceRecord.price_date.desc(), MarketPriceRecord.id.desc()).all()
        user_lat = filters.get("lat")
        user_lng = filters.get("lng")
        min_p = filters.get("min_price")
        max_p = filters.get("max_price")

        items = []
        for r in rows:
            d = record_to_dict(r, user_lat=user_lat, user_lng=user_lng)
            rep = d["reported_price"]
            if min_p is not None and (rep is None or rep < min_p):
                continue
            if max_p is not None and (rep is None or rep > max_p):
                continue
            items.append(d)
        return items
    finally:
        db.close()


def convert_quantity_to_kg(quantity: float, unit: str):
    u = (unit or "").strip().lower()
    factor = UNIT_TO_KG.get(u)
    if factor is None:
        return None, f"Unsupported unit '{unit}'. Use kg, quintal, ton, or gram."
    return quantity * factor, None
