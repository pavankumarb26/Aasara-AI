
from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100))
    phone = Column(String(20), unique=True, nullable=True)
    village = Column(String(100))
    district = Column(String(100))
    preferred_language = Column(String(20), default="Telugu")
    consent_to_memory = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    conversations = relationship("Conversation", back_populates="user")
    cases = relationship("Case", back_populates="user")


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    language = Column(String(20), default="Telugu")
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
    incident_type = Column(String(50))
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
    case_id = Column(Integer, ForeignKey("cases.id"))
    document_name = Column(String(150))
    file_path = Column(String(300))
    verification_status = Column(String(30), default="Pending")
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
