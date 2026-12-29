import os
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from database import Base
from models import CareCall, CareDependent, User
from services.care_scheduler import (
    CARE_TZ,
    dispatch_occurrence,
    next_occurrence,
    occurrence_key,
    run_due_checkins,
    schedule_due_at,
)
from services.care_reporting import dashboard_totals, utc_iso
from services.omnidimension_service import OmniDimensionError


class CareSchedulerTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.db = self.Session()
        self.user = User(name="Scheduler test")
        self.db.add(self.user)
        self.db.commit()
        self.now = datetime(2026, 4, 15, 9, 1, tzinfo=CARE_TZ)  # Wednesday

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def dependent(self, **overrides):
        values = {
            "owner_user_id": self.user.id,
            "full_name": "Test Elder",
            "age": 75,
            "parent_phone": "+919876543210",
            "address": "Test address",
            "guardian_name": "Test Guardian",
            "guardian_phone": "+919123456780",
            "relationship": "daughter",
            "schedule_frequency": "daily",
            "schedule_time": "09:00",
            "language": "Telugu",
            "consent_type": "parent",
            "consent_recorded_at": datetime(2026, 4, 1, tzinfo=timezone.utc),
            "schedule_status": "active",
            "created_at": datetime(2026, 4, 1, 4, 30, tzinfo=timezone.utc),
        }
        values.update(overrides)
        return CareDependent(**values)

    def test_daily_schedule_becomes_due(self):
        d = self.dependent()
        self.assertEqual(schedule_due_at(d, self.now), datetime(2026, 4, 15, 9, 0, tzinfo=CARE_TZ))

    def test_weekly_uses_registration_weekday(self):
        d = self.dependent(schedule_frequency="weekly", created_at=datetime(2026, 4, 8, 4, 30, tzinfo=timezone.utc))
        self.assertIsNotNone(schedule_due_at(d, self.now))
        self.assertIsNone(schedule_due_at(d, self.now + timedelta(days=1)))

    def test_schedule_not_due_yet(self):
        d = self.dependent(schedule_time="09:02")
        self.assertIsNone(schedule_due_at(d, self.now))

    @patch("services.care_scheduler.dispatch_checkin")
    def test_old_missed_schedule_is_skipped_after_grace_window(self, dispatch):
        d = self.dependent()
        self.db.add(d)
        self.db.commit()
        stats = run_due_checkins(self.now + timedelta(minutes=20), session_factory=self.Session)
        self.assertEqual(stats["created"], 0)
        dispatch.assert_not_called()

    def test_inactive_and_missing_consent_ignored(self):
        self.assertIsNone(schedule_due_at(self.dependent(schedule_status="paused"), self.now))
        self.assertIsNone(schedule_due_at(self.dependent(schedule_status="cancelled"), self.now))
        self.assertIsNone(schedule_due_at(self.dependent(consent_type=None, consent_recorded_at=None), self.now))

    def test_next_occurrence_and_timezone(self):
        d = self.dependent(schedule_frequency="weekly", created_at=datetime(2026, 4, 8, 4, 30, tzinfo=timezone.utc))
        next_time = next_occurrence(d, self.now)
        self.assertEqual(next_time, datetime(2026, 4, 22, 9, 0, tzinfo=CARE_TZ))
        self.assertEqual(str(next_time.tzinfo), "Asia/Kolkata")

    @patch("services.care_scheduler.dispatch_checkin", return_value={
        "provider": "mock", "status": "mocked", "provider_call_id": "mock-id",
        "provider_request_id": None, "mock": True,
    })
    def test_duplicate_occurrence_and_restart_are_idempotent(self, dispatch):
        d = self.dependent()
        self.db.add(d)
        self.db.commit()
        occurrence = schedule_due_at(d, self.now)
        first = dispatch_occurrence(self.db, d, occurrence)
        second = dispatch_occurrence(self.db, d, occurrence)
        self.assertTrue(first["created"])
        self.assertFalse(second["created"])
        self.assertEqual(second["status"], "mocked")
        self.assertEqual(self.db.query(CareCall).count(), 1)
        self.assertEqual(dispatch.call_count, 1)
        self.assertEqual(self.db.query(CareCall).first().occurrence_key, occurrence_key(d, occurrence))

    @patch("services.care_scheduler.dispatch_checkin", side_effect=OmniDimensionError("provider down"))
    def test_failed_dispatch_is_saved_and_not_retried_for_occurrence(self, dispatch):
        d = self.dependent()
        self.db.add(d)
        self.db.commit()
        occurrence = schedule_due_at(d, self.now)
        first = dispatch_occurrence(self.db, d, occurrence)
        second = dispatch_occurrence(self.db, d, occurrence)
        self.assertEqual(first["status"], "failed")
        self.assertFalse(second["created"])
        self.assertEqual(dispatch.call_count, 1)

    @patch("services.care_scheduler.dispatch_checkin", return_value={
        "provider": "mock", "status": "mocked", "provider_call_id": "mock-id",
        "provider_request_id": None, "mock": True,
    })
    def test_stale_processing_claim_is_failed_after_restart_not_redispatched(self, dispatch):
        d = self.dependent()
        self.db.add(d)
        self.db.commit()
        occurrence = schedule_due_at(d, self.now)
        call = CareCall(dependent_id=d.id, occurrence_key=occurrence_key(d, occurrence),
                        scheduled_for=occurrence.astimezone(timezone.utc), status="processing",
                        provider="mock", created_at=datetime(2026, 4, 15, 2, 50, tzinfo=timezone.utc))
        self.db.add(call)
        self.db.commit()
        from services.care_scheduler import recover_stale_processing
        recovered = recover_stale_processing(self.db, datetime(2026, 4, 15, 3, 0, tzinfo=timezone.utc))
        self.assertEqual(recovered, 1)
        self.assertEqual(self.db.query(CareCall).one().status, "failed")
        dispatch.assert_not_called()

    def test_database_rejects_duplicate_occurrence_key(self):
        d = self.dependent()
        self.db.add(d)
        self.db.commit()
        occurrence = schedule_due_at(d, self.now)
        key = occurrence_key(d, occurrence)
        self.db.add(CareCall(dependent_id=d.id, occurrence_key=key,
                             scheduled_for=occurrence.astimezone(timezone.utc), status="mocked", provider="mock"))
        self.db.commit()
        self.db.add(CareCall(dependent_id=d.id, occurrence_key=key,
                             scheduled_for=(occurrence + timedelta(seconds=1)).astimezone(timezone.utc), status="mocked", provider="mock"))
        with self.assertRaises(IntegrityError):
            self.db.commit()
        self.db.rollback()
        self.assertEqual(self.db.query(CareCall).count(), 1)

    def test_dashboard_totals_count_active_consented_schedules_and_each_attempt_once(self):
        active = self.dependent()
        paused = self.dependent(schedule_status="paused")
        cancelled = self.dependent(schedule_status="cancelled")
        no_consent = self.dependent(consent_type="none", schedule_frequency="unsupported")
        other_user = User(name="Other owner")
        self.db.add(other_user)
        self.db.flush()
        other_active = self.dependent(owner_user_id=other_user.id)
        self.db.add_all([active, paused, cancelled, no_consent, other_active])
        self.db.commit()
        self.db.add(CareCall(dependent_id=active.id, occurrence_key="one-attempt",
                             scheduled_for=datetime(2026, 4, 15, 3, 30, tzinfo=timezone.utc),
                             executed_at=datetime(2026, 4, 15, 3, 30, 5, tzinfo=timezone.utc),
                             status="mocked", provider="mock"))
        self.db.commit()
        self.assertEqual(dashboard_totals(self.db, self.user.id), {"active_schedules": 1, "attempts": 1})

    def test_api_timestamp_serialization_is_utc_and_round_trips_ist_schedule(self):
        value = datetime(2026, 12, 29, 17, 19, tzinfo=timezone.utc)
        self.assertEqual(utc_iso(value), "2026-12-29T17:19:00Z")
        self.assertEqual(utc_iso(datetime(2026, 12, 29, 17, 19)), "2026-12-29T17:19:00Z")
        india = datetime(2026, 12, 29, 22, 49, tzinfo=CARE_TZ)
        self.assertEqual(utc_iso(india), "2026-12-29T17:19:00Z")

    @patch("services.care_scheduler.dispatch_checkin", return_value={
        "provider": "mock", "status": "mocked", "provider_call_id": "mock-id",
        "provider_request_id": None, "mock": True,
    })
    def test_runner_mock_mode_creates_record_without_provider_network(self, dispatch):
        d = self.dependent()
        self.db.add(d)
        self.db.commit()
        with patch.dict(os.environ, {"OMNIDIM_ENABLED": "false", "OMNIDIM_MOCK_MODE": "true"}):
            stats = run_due_checkins(self.now, session_factory=self.Session)
            second_scan = run_due_checkins(self.now + timedelta(seconds=30), session_factory=self.Session)
        self.assertEqual(stats["created"], 1)
        self.assertEqual(stats["mocked"], 1)
        self.assertEqual(second_scan["created"], 0)
        self.assertEqual(second_scan["duplicates"], 1)
        self.assertEqual(dispatch.call_count, 1)
        row = self.db.query(CareCall).one()
        self.assertEqual(row.status, "mocked")
        self.assertIsNotNone(row.executed_at)


if __name__ == "__main__":
    unittest.main()
