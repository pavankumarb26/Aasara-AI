"""Database-backed recurring care check-in execution (scheduler independent)."""

import json
import logging
import os
from datetime import datetime, time as day_time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy.exc import IntegrityError

from database import SessionLocal, engine
from models import CareCall, CareDependent
from services.care_questions import CHECKIN_QUESTIONS
from services.omnidimension_service import OmniDimensionError, config_status, dispatch_checkin

logger = logging.getLogger(__name__)
try:
    CARE_TZ = ZoneInfo("Asia/Kolkata")
except ZoneInfoNotFoundError:  # Windows may lack system zoneinfo until tzdata is installed.
    CARE_TZ = timezone(timedelta(hours=5, minutes=30), "Asia/Kolkata")
UTC = timezone.utc


def _as_utc(value):
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _registered_weekday(dependent):
    created_at = getattr(dependent, "created_at", None)
    if created_at is None:
        return None
    return _as_utc(created_at).astimezone(CARE_TZ).weekday()


def _scheduled_local_datetime(dependent, day):
    try:
        hour, minute = (int(part) for part in dependent.schedule_time.split(":"))
        if not (0 <= hour <= 23 and 0 <= minute <= 59):
            return None
        return datetime.combine(day, day_time(hour, minute), tzinfo=CARE_TZ)
    except (AttributeError, TypeError, ValueError):
        return None


def schedule_due_at(dependent, now=None):
    """Return today's eligible Asia/Kolkata occurrence, or None."""
    occurrence, _reason = schedule_due_decision(dependent, now)
    return occurrence


def schedule_due_decision(dependent, now=None):
    """Return an occurrence and an explicit reason suitable for diagnostics.

    Weekly schedules recur on the dependent's registration weekday. This is
    backward compatible with records that have no explicit weekday field.
    """
    now_local = (now or datetime.now(CARE_TZ)).astimezone(CARE_TZ)
    if dependent.schedule_status != "active":
        return None, "schedule_not_active"
    if dependent.consent_type not in ("parent", "representative") or not dependent.consent_recorded_at:
        return None, "consent_missing_or_invalid"
    frequency = dependent.schedule_frequency
    if frequency not in ("daily", "weekly"):
        return None, "unsupported_frequency"
    if frequency == "weekly":
        registration_weekday = _registered_weekday(dependent)
        if registration_weekday is None:
            return None, "weekly_anchor_unavailable"
        if now_local.weekday() != registration_weekday:
            return None, "not_registration_weekday"
    occurrence = _scheduled_local_datetime(dependent, now_local.date())
    if occurrence is None:
        return None, "invalid_schedule_time"
    if occurrence > now_local:
        return None, "not_due_yet"
    return occurrence, "due"


def next_occurrence(dependent, after):
    """Return the next local scheduled instant strictly after ``after``."""
    after_local = after.astimezone(CARE_TZ)
    for offset in range(0, 9):
        target_day = after_local.date() + timedelta(days=offset)
        if dependent.schedule_frequency == "weekly" and target_day.weekday() != _registered_weekday(dependent):
            continue
        if dependent.schedule_frequency not in ("daily", "weekly"):
            return None
        candidate = _scheduled_local_datetime(dependent, target_day)
        if candidate and candidate > after_local:
            return candidate
    return None


def occurrence_key(dependent, occurrence):
    return f"care:{dependent.id}:{occurrence.astimezone(CARE_TZ).strftime('%Y-%m-%dT%H:%M%z')}"


def _eligible(dependent):
    return (
        dependent.schedule_status == "active"
        and dependent.schedule_frequency in ("daily", "weekly")
        and dependent.consent_type in ("parent", "representative")
        and dependent.consent_recorded_at is not None
    )


def dispatch_occurrence(db, dependent, occurrence, dispatch_key=None):
    """Atomically claim an occurrence and make one provider attempt.

    A failed or ambiguous attempt is not retried for the same occurrence. This
    avoids duplicate telephone calls after provider timeouts or process restarts.
    """
    if not _eligible(dependent):
        return {"created": False, "status": "ignored", "reason": "inactive_or_no_consent"}
    key = occurrence_key(dependent, occurrence)
    existing = db.query(CareCall).filter_by(occurrence_key=key).first()
    if existing:
        logger.info("care occurrence duplicate dependent_id=%s call_id=%s status=%s occurrence=%s",
                    dependent.id, existing.id, existing.status, key)
        return {"created": False, "status": existing.status, "call_id": existing.id}

    mode = config_status()
    logger.info("care occurrence claim begin dependent_id=%s occurrence=%s provider_mode=%s",
                dependent.id, key, "live" if mode["enabled"] else "mock")
    call = CareCall(
        dependent_id=dependent.id,
        occurrence_key=key,
        dispatch_key=dispatch_key,
        scheduled_for=occurrence.astimezone(UTC),
        status="pending",
        provider="omnidimension" if mode["enabled"] else "mock",
    )
    db.add(call)
    try:
        # The unique occurrence key is the durable claim across processes/restarts.
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.query(CareCall).filter_by(occurrence_key=key).first()
        if existing:
            logger.info("care occurrence claim rejected duplicate dependent_id=%s call_id=%s status=%s occurrence=%s",
                        dependent.id, existing.id, existing.status, key)
        else:
            logger.exception("care occurrence claim integrity failure dependent_id=%s occurrence=%s",
                             dependent.id, key)
        return {"created": False, "status": existing.status if existing else "processing",
                "call_id": existing.id if existing else None}

    try:
        logger.info("care occurrence claim succeeded dependent_id=%s call_id=%s occurrence=%s",
                    dependent.id, call.id, key)
        call.status = "processing"
        call.executed_at = datetime.now(UTC)
        db.commit()
        questions = CHECKIN_QUESTIONS + json.loads(dependent.custom_questions_json or "[]")
        logger.info("care check-in dispatch starting dependent_id=%s call_id=%s mock_mode=%s",
                    dependent.id, call.id, not mode["enabled"])
        result = dispatch_checkin(dependent, call.id, questions)
        call.provider = result["provider"]
        call.provider_call_id = result.get("provider_call_id")
        call.provider_request_id = result.get("provider_request_id")
        call.status = result["status"]
        db.commit()
        logger.info("care check-in record saved dependent_id=%s call_id=%s status=%s provider=%s",
                    dependent.id, call.id, call.status, call.provider)
        return {"created": True, "status": call.status, "call_id": call.id}
    except OmniDimensionError as exc:
        logger.exception("care check-in provider dispatch failed dependent_id=%s call_id=%s occurrence=%s",
                         dependent.id, call.id, key)
        call.status = "failed"
        call.report_json = json.dumps({"dispatch_error": str(exc)[:400]})
        db.commit()
        logger.info("care check-in record saved dependent_id=%s call_id=%s status=failed provider=%s",
                    dependent.id, call.id, call.provider)
        return {"created": True, "status": "failed", "call_id": call.id}
    except Exception:
        logger.exception("Unexpected care check-in failure for occurrence %s", key)
        db.rollback()
        call.status = "failed"
        call.report_json = json.dumps({"dispatch_error": "Unexpected local dispatch failure."})
        db.commit()
        return {"created": True, "status": "failed", "call_id": call.id}


def recover_stale_processing(db, now=None, lease_minutes=5):
    """Mark abandoned claims failed without redialing ambiguous occurrences."""
    cutoff = (now or datetime.now(UTC)) - timedelta(minutes=lease_minutes)
    rows = db.query(CareCall).filter(CareCall.status.in_(("pending", "processing"))).all()
    recovered = 0
    for call in rows:
        created = call.created_at
        if created and _as_utc(created) < cutoff:
            call.status = "failed"
            call.report_json = json.dumps({"dispatch_error": "Scheduler restarted during dispatch; outcome unknown and this occurrence was not retried."})
            recovered += 1
    if recovered:
        db.commit()
    return recovered


def _database_label():
    database = engine.url.database
    if engine.url.get_backend_name() == "sqlite" and database and database != ":memory:":
        database = os.path.abspath(database)
    return f"{engine.url.get_backend_name()}:{database or 'configured'}"


def run_due_checkins(now=None, grace_minutes=5, session_factory=SessionLocal):
    """Process active schedules due in the current five-minute window only."""
    current = now or datetime.now(CARE_TZ)
    stats = {"checked": 0, "created": 0, "mocked": 0, "failed": 0, "duplicates": 0, "recovered": 0}
    db = session_factory()
    try:
        stats["recovered"] = recover_stale_processing(db, current.astimezone(UTC))
        dependents = db.query(CareDependent).order_by(CareDependent.id.asc()).all()
        active_count = sum(d.schedule_status == "active" for d in dependents)
        now_local = current.astimezone(CARE_TZ)
        logger.info("care schedule scan started database=%s now_ist=%s now_utc=%s dependents=%s active_schedules=%s grace_minutes=%s",
                    _database_label(), now_local.isoformat(), current.astimezone(UTC).isoformat(),
                    len(dependents), active_count, grace_minutes)
        for dependent in dependents:
            due, reason = schedule_due_decision(dependent, current)
            logger.info("care schedule candidate dependent_id=%s frequency=%s schedule_time=%s status=%s consent_type=%s consent_recorded=%s decision=%s due_at_ist=%s",
                        dependent.id, dependent.schedule_frequency, dependent.schedule_time,
                        dependent.schedule_status, dependent.consent_type,
                        bool(dependent.consent_recorded_at), reason,
                        due.isoformat() if due else None)
            if due is None:
                continue
            lateness = now_local - due
            if lateness > timedelta(minutes=grace_minutes):
                logger.info("care schedule candidate skipped dependent_id=%s reason=outside_grace_window lateness_seconds=%s due_at_ist=%s",
                            dependent.id, int(lateness.total_seconds()), due.isoformat())
                continue
            stats["checked"] += 1
            result = dispatch_occurrence(db, dependent, due)
            if not result["created"]:
                stats["duplicates"] += 1
            else:
                stats["created"] += 1
                stats["mocked"] += int(result["status"] == "mocked")
                stats["failed"] += int(result["status"] == "failed")
        logger.info("care schedule scan complete database=%s stats=%s", _database_label(), stats)
        return stats
    except Exception:
        logger.exception("Care schedule scan failed")
        raise
    finally:
        db.close()
