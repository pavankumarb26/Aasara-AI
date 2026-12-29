
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100))
    phone = Column(String(20), unique=True, nullable=True)
    username = Column(String(60), unique=True, nullable=True, index=True)
    password_hash = Column(String(255), nullable=True)
    role = Column(String(20), default="family")
    village = Column(String(100))
    district = Column(String(100))
    preferred_language = Column(String(20), default="Telugu")
    consent_to_memory = Column(Boolean, default=False)
    emergency_contact_name = Column(String(100), nullable=True)
    emergency_contact_phone = Column(String(20), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    conversations = relationship("Conversation", back_populates="user")
    cases = relationship("Case", back_populates="user")
    auth_sessions = relationship("AuthSession", back_populates="user", cascade="all, delete-orphan")
    tracking_sessions = relationship("TrackingSession", back_populates="fisherman")


class CareDependent(Base):
    __tablename__ = "care_dependents"

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    full_name = Column(String(120), nullable=False)
    age = Column(Integer, nullable=False)
    details = Column(Text, nullable=True)
    parent_phone = Column(String(20), nullable=False)
    address = Column(Text, nullable=False)
    location_lat = Column(Float, nullable=True)
    location_lng = Column(Float, nullable=True)
    guardian_name = Column(String(120), nullable=False)
    guardian_phone = Column(String(20), nullable=False)
    relationship = Column(String(50), nullable=False, default="child")
    asha_phone = Column(String(20), nullable=True)
    schedule_frequency = Column(String(20), nullable=False, default="weekly")
    schedule_time = Column(String(5), nullable=False, default="09:00")
    language = Column(String(20), nullable=False, default="Telugu")
    custom_questions_json = Column(Text, nullable=True)
    consent_type = Column(String(30), nullable=False)
    consent_recorded_at = Column(DateTime(timezone=True), nullable=False)
    asha_sharing_authorized = Column(Boolean, nullable=False, default=False)
    schedule_status = Column(String(20), nullable=False, default="active")
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class CareCall(Base):
    __tablename__ = "care_calls"
    __table_args__ = (
        UniqueConstraint("dependent_id", "scheduled_for", name="uq_care_call_schedule"),
        UniqueConstraint("occurrence_key", name="uq_care_call_occurrence"),
    )

    id = Column(Integer, primary_key=True, index=True)
    dependent_id = Column(Integer, ForeignKey("care_dependents.id"), nullable=False, index=True)
    occurrence_key = Column(String(100), nullable=True, index=True)
    dispatch_key = Column(String(80), unique=True, nullable=True, index=True)
    scheduled_for = Column(DateTime(timezone=True), nullable=False, index=True)
    status = Column(String(30), nullable=False, default="scheduled")
    provider = Column(String(30), nullable=False, default="unconfigured")
    provider_call_id = Column(String(120), nullable=True)
    provider_request_id = Column(String(120), nullable=True)
    report_json = Column(Text, nullable=True)
    executed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    token_hash = Column(String(64), unique=True, nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="auth_sessions")


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    language = Column(String(20), default="Telugu")
    category = Column(String(40), nullable=True)
    title = Column(String(160), nullable=True)
    facts_json = Column(Text, nullable=True)
    recommended_schemes_json = Column(Text, nullable=True)
    action_plan_json = Column(Text, nullable=True)
    case_id = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="conversations")
    messages = relationship("Message", back_populates="conversation")


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("conversations.id"))
    role = Column(String(20))
    content = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    conversation = relationship("Conversation", back_populates="messages")


class Case(Base):
    __tablename__ = "cases"

    id = Column(Integer, primary_key=True, index=True)
    case_reference = Column(String(30), unique=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))

    fisherman_name = Column(String(100))
    fisherman_phone = Column(String(20), nullable=True)
    photo_path = Column(String(300), nullable=True)
    boat_name = Column(String(100), nullable=True)
    boat_registration = Column(String(100), nullable=True)
    departure_time = Column(String(50), nullable=True)
    fishing_area = Column(String(200), nullable=True)
    emergency_contact_name = Column(String(100), nullable=True)
    emergency_contact_phone = Column(String(20), nullable=True)
    last_known_lat = Column(Float, nullable=True)
    last_known_lng = Column(Float, nullable=True)
    last_known_location_time = Column(DateTime(timezone=True), nullable=True)
    incident_type = Column(String(50))
    category = Column(String(40), default="fisheries")
    title = Column(String(160), nullable=True)
    citizen_name = Column(String(120), nullable=True)
    collected_facts_json = Column(Text, nullable=True)
    recommended_schemes_json = Column(Text, nullable=True)
    conversation_id = Column(Integer, nullable=True)
    description = Column(Text)
    incident_date = Column(String(30))
    location = Column(String(200))
    status = Column(String(50), default="Submitted")

    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="cases")
    documents = relationship("Document", back_populates="case")
    followups = relationship("FollowUp", back_populates="case")


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"), nullable=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    document_name = Column(String(150))
    document_type = Column(String(60), nullable=True)
    file_path = Column(String(300))
    verification_status = Column(String(40), default="Uploaded - OCR not confirmed")
    extracted_data_json = Column(Text, nullable=True)
    citizen_confirmed = Column(Boolean, default=False)
    uploaded_at = Column(DateTime(timezone=True), server_default=func.now())

    case = relationship("Case", back_populates="documents")


class FollowUp(Base):
    __tablename__ = "followups"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"))
    action = Column(Text)
    status = Column(String(30), default="Pending")
    due_date = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    case = relationship("Case", back_populates="followups")


class TrackingSession(Base):
    __tablename__ = "tracking_sessions"

    id = Column(Integer, primary_key=True, index=True)
    share_code = Column(String(24), unique=True, nullable=False, index=True)
    fisherman_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"), nullable=True)

    label = Column(String(120), nullable=True)
    boat_name = Column(String(100), nullable=True)
    boat_registration = Column(String(100), nullable=True)
    fishing_area = Column(String(200), nullable=True)
    device_note = Column(String(200), nullable=True)

    consent_given = Column(Boolean, nullable=False, default=False)
    consent_text_version = Column(String(30), nullable=False, default="v1")
    consent_timestamp = Column(DateTime(timezone=True), nullable=False)

    is_active = Column(Boolean, nullable=False, default=True)
    status = Column(String(30), nullable=False, default="active")

    last_ping_at = Column(DateTime(timezone=True), nullable=True)
    stopped_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    fisherman = relationship("User", back_populates="tracking_sessions")
    case = relationship("Case")
    pings = relationship("LocationPing", back_populates="session", cascade="all, delete-orphan")
    access_grants = relationship("TrackingAccess", back_populates="session", cascade="all, delete-orphan")


class LocationPing(Base):
    __tablename__ = "location_pings"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("tracking_sessions.id"), nullable=False, index=True)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    accuracy_m = Column(Float, nullable=True)
    heading = Column(Float, nullable=True)
    speed_mps = Column(Float, nullable=True)
    battery_pct = Column(Integer, nullable=True)
    source = Column(String(40), nullable=False, default="gps_browser")
    recorded_at = Column(DateTime(timezone=True), nullable=False)
    received_at = Column(DateTime(timezone=True), server_default=func.now())

    session = relationship("TrackingSession", back_populates="pings")


class TrackingAccess(Base):
    __tablename__ = "tracking_access"
    __table_args__ = (
        UniqueConstraint("session_id", "viewer_user_id", name="uq_tracking_access_session_viewer"),
    )

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("tracking_sessions.id"), nullable=False, index=True)
    viewer_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    granted_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    session = relationship("TrackingSession", back_populates="access_grants")
    viewer = relationship("User", foreign_keys=[viewer_user_id])


class DocumentChecklistProgress(Base):
    __tablename__ = "document_checklist_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "problem_type", "document_id", name="uq_checklist_user_prob_doc"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    problem_type = Column(String(60), nullable=False, index=True)
    document_id = Column(String(60), nullable=False)
    collected = Column(Boolean, nullable=False, default=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class FamilyEmergencyContact(Base):
    __tablename__ = "family_emergency_contacts"
    __table_args__ = (
        UniqueConstraint("user_id", "phone", name="uq_family_contact_user_phone"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    phone = Column(String(20), nullable=False)
    relationship_label = Column("relationship", String(50), nullable=False)
    is_primary = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class SosAlert(Base):
    __tablename__ = "sos_alerts"

    id = Column(Integer, primary_key=True, index=True)
    reference = Column(String(32), unique=True, nullable=False, index=True)
    fisherman_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    tracking_session_id = Column(Integer, ForeignKey("tracking_sessions.id"), nullable=True)

    emergency_type = Column(String(40), nullable=False)
    notes = Column(Text, nullable=True)
    status = Column(String(30), nullable=False, default="active")

    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    accuracy_m = Column(Float, nullable=True)
    location_source = Column(String(30), nullable=False, default="unavailable")
    location_recorded_at = Column(DateTime(timezone=True), nullable=True)

    cancellation_reason = Column(Text, nullable=True)
    cancelled_at = Column(DateTime(timezone=True), nullable=True)
    resolved_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    notifications = relationship("SosNotification", back_populates="alert", cascade="all, delete-orphan")


class SosNotification(Base):
    __tablename__ = "sos_notifications"

    id = Column(Integer, primary_key=True, index=True)
    sos_alert_id = Column(Integer, ForeignKey("sos_alerts.id"), nullable=False, index=True)
    contact_id = Column(Integer, ForeignKey("family_emergency_contacts.id"), nullable=True)
    recipient_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)

    recipient_name = Column(String(100), nullable=False)
    recipient_phone = Column(String(20), nullable=False)
    notification_kind = Column(String(30), nullable=False, default="sos_alert")
    channel = Column(String(20), nullable=False, default="sms")
    provider = Column(String(30), nullable=False, default="none")
    provider_message_id = Column(String(120), nullable=True)
    message_body = Column(Text, nullable=False)

    status = Column(String(30), nullable=False, default="pending")
    error_message = Column(Text, nullable=True)
    retry_count = Column(Integer, nullable=False, default=0)
    is_read = Column(Boolean, nullable=False, default=False)
    last_attempt_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    alert = relationship("SosAlert", back_populates="notifications")


class WeatherCache(Base):
    __tablename__ = "weather_cache"

    id = Column(Integer, primary_key=True, index=True)
    cache_key = Column(String(120), unique=True, nullable=False, index=True)
    payload_json = Column(Text, nullable=False)
    fetched_at = Column(DateTime(timezone=True), nullable=False)


class MarketPriceRecord(Base):
    __tablename__ = "market_price_records"

    id = Column(Integer, primary_key=True, index=True)
    dedup_key = Column(String(200), unique=True, nullable=False, index=True)
    fish_name = Column(String(100), nullable=False)
    fish_name_te = Column(String(100), nullable=True)
    species_key = Column(String(60), nullable=False, index=True)
    variety = Column(String(100), nullable=True)
    category = Column(String(40), nullable=False, default="fish")

    state = Column(String(60), nullable=False, default="Andhra Pradesh", index=True)
    district = Column(String(100), nullable=False, index=True)
    market = Column(String(120), nullable=False, index=True)
    market_location = Column(String(200), nullable=True)
    market_lat = Column(Float, nullable=True)
    market_lng = Column(Float, nullable=True)

    min_price = Column(Float, nullable=True)
    max_price = Column(Float, nullable=True)
    modal_price = Column(Float, nullable=True)
    price_unit = Column(String(20), nullable=False, default="INR/kg")
    raw_price_unit = Column(String(20), nullable=False, default="INR/kg")
    price_type = Column(String(20), nullable=False, default="wholesale")

    price_date = Column(String(10), nullable=False, index=True)
    source_name = Column(String(120), nullable=False)
    source_url = Column(String(300), nullable=True)
    retrieved_at = Column(DateTime(timezone=True), nullable=False)
