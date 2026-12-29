"""Small, testable helpers for healthcare dashboard aggregates and UTC dates."""

from datetime import timezone

from models import CareCall, CareDependent


def utc_iso(value):
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)
    return value.isoformat().replace("+00:00", "Z")


def dashboard_totals(db, owner_user_id):
    active_schedules = db.query(CareDependent).filter(
        CareDependent.owner_user_id == owner_user_id,
        CareDependent.schedule_status == "active",
        CareDependent.schedule_frequency.in_(("daily", "weekly")),
        CareDependent.consent_type.in_(("parent", "representative")),
        CareDependent.consent_recorded_at.isnot(None),
    ).count()
    attempts = db.query(CareCall).join(CareDependent).filter(
        CareDependent.owner_user_id == owner_user_id,
    ).count()
    return {"active_schedules": active_schedules, "attempts": attempts}
