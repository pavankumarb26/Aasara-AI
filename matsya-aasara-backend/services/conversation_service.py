import json
from datetime import datetime, timedelta, timezone
from sqlalchemy import func
from database import SessionLocal
from models import Conversation, Message


def create_conversation(user_id=None, category=None, language="Telugu"):
    db = SessionLocal()
    try:
        conversation = Conversation(
            user_id=user_id,
            category=category,
            language=language or "Telugu",
        )
        db.add(conversation)
        db.commit()
        db.refresh(conversation)
        return conversation.id
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def save_message(conversation_id, role, content):
    db = SessionLocal()
    try:
        message = Message(
            conversation_id=conversation_id,
            role=role,
            content=content,
        )
        db.add(message)
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def get_conversation_history(conversation_id, limit=20):
    db = SessionLocal()
    try:
        messages = (
            db.query(Message)
            .filter(Message.conversation_id == conversation_id)
            .order_by(Message.id.desc())
            .limit(limit)
            .all()
        )
        messages.reverse()
        return [{"role": m.role, "content": m.content} for m in messages]
    finally:
        db.close()


def conversation_exists(conversation_id):
    db = SessionLocal()
    try:
        return db.query(Conversation.id).filter(Conversation.id == conversation_id).first() is not None
    finally:
        db.close()


def get_conversation_meta(conversation_id):
    db = SessionLocal()
    try:
        conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
        if not conv:
            return None
        return {
            "id": conv.id,
            "user_id": conv.user_id,
            "language": conv.language,
            "category": conv.category,
            "title": conv.title,
            "facts": json.loads(conv.facts_json) if conv.facts_json else {},
            "recommended_schemes": json.loads(conv.recommended_schemes_json) if conv.recommended_schemes_json else [],
            "action_plan": json.loads(conv.action_plan_json) if conv.action_plan_json else [],
            "case_id": conv.case_id,
            "created_at": conv.created_at.isoformat() if conv.created_at else None,
        }
    finally:
        db.close()


def get_conversation_for_turn(conversation_id, history_limit=16):
    """Fetch conversation metadata and recent history in a single DB session."""
    db = SessionLocal()
    try:
        conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
        if not conv:
            return None, []
        meta = {
            "id": conv.id,
            "user_id": conv.user_id,
            "language": conv.language,
            "category": conv.category,
            "title": conv.title,
            "facts": json.loads(conv.facts_json) if conv.facts_json else {},
            "recommended_schemes": json.loads(conv.recommended_schemes_json) if conv.recommended_schemes_json else [],
            "action_plan": json.loads(conv.action_plan_json) if conv.action_plan_json else [],
            "case_id": conv.case_id,
        }
        recent = (
            db.query(Message)
            .filter(Message.conversation_id == conversation_id)
            .order_by(Message.id.desc())
            .limit(history_limit)
            .all()
        )
        recent.reverse()
        history = [{"role": m.role, "content": m.content} for m in recent]
        return meta, history
    finally:
        db.close()


def save_turn_atomic(
    conversation_id,
    user_text,
    assistant_text,
    language=None,
    category=None,
    title=None,
    facts=None,
    recommended_schemes=None,
    action_plan=None,
):
    """
    Save user + assistant messages and update conversation context in one atomic transaction.
    Prevents duplicate consecutive user messages from accidental double-submits/retries.
    """
    db = SessionLocal()
    try:
        conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
        if not conv:
            return False

        # Guard against accidental duplicate submission of the exact same message within 10s
        last_two = (
            db.query(Message)
            .filter(Message.conversation_id == conversation_id)
            .order_by(Message.id.desc())
            .limit(2)
            .all()
        )
        recent_user = next((m for m in last_two if m.role == "user"), None)
        is_duplicate = False
        if recent_user and recent_user.content.strip() == user_text.strip() and recent_user.created_at:
            created = recent_user.created_at
            if created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            if datetime.now(timezone.utc) - created < timedelta(seconds=10):
                is_duplicate = True

        if not is_duplicate:
            db.add(Message(conversation_id=conversation_id, role="user", content=user_text))
            db.add(Message(conversation_id=conversation_id, role="assistant", content=assistant_text))

        if language:
            conv.language = language
        if category and not conv.category:
            conv.category = category
        if title and not conv.title:
            conv.title = title[:150]
        if facts is not None:
            conv.facts_json = json.dumps(facts, ensure_ascii=False)
        if recommended_schemes is not None:
            conv.recommended_schemes_json = json.dumps(recommended_schemes, ensure_ascii=False)
        if action_plan is not None:
            conv.action_plan_json = json.dumps(action_plan, ensure_ascii=False)

        db.commit()
        return True
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def update_conversation_context(
    conversation_id,
    language=None,
    category=None,
    title=None,
    facts=None,
    recommended_schemes=None,
    action_plan=None,
    case_id=None,
):
    db = SessionLocal()
    try:
        conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
        if not conv:
            return
        if language:
            conv.language = language
        if category and not conv.category:
            conv.category = category
        if title and not conv.title:
            conv.title = title[:150]
        if facts is not None:
            conv.facts_json = json.dumps(facts, ensure_ascii=False)
        if recommended_schemes is not None:
            conv.recommended_schemes_json = json.dumps(recommended_schemes, ensure_ascii=False)
        if action_plan is not None:
            conv.action_plan_json = json.dumps(action_plan, ensure_ascii=False)
        if case_id is not None:
            conv.case_id = case_id
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def get_all_conversations(user_id=None, limit=50):
    """Fetch recent conversations and their first user message in O(1) queries (no N+1)."""
    db = SessionLocal()
    try:
        query = db.query(Conversation)
        if user_id is not None:
            query = query.filter(
                (Conversation.user_id == user_id) | (Conversation.user_id.is_(None))
            )
        conversations = query.order_by(Conversation.id.desc()).limit(limit).all()
        if not conversations:
            return []

        conv_ids = [c.id for c in conversations]
        first_msg_ids_sub = (
            db.query(
                Message.conversation_id,
                func.min(Message.id).label("first_id"),
            )
            .filter(Message.conversation_id.in_(conv_ids), Message.role == "user")
            .group_by(Message.conversation_id)
            .subquery()
        )
        first_msgs = (
            db.query(Message.conversation_id, Message.content)
            .join(first_msg_ids_sub, Message.id == first_msg_ids_sub.c.first_id)
            .all()
        )
        first_title_map = {cid: content[:60] for cid, content in first_msgs if content}

        return [
            {
                "id": c.id,
                "language": c.language,
                "category": c.category,
                "case_id": c.case_id,
                "created_at": c.created_at.isoformat() if c.created_at else None,
                "title": c.title or first_title_map.get(c.id) or "New conversation",
            }
            for c in conversations
        ]
    finally:
        db.close()


def get_conversation_messages(conversation_id):
    db = SessionLocal()
    try:
        messages = (
            db.query(Message)
            .filter(Message.conversation_id == conversation_id)
            .order_by(Message.id)
            .all()
        )
        return [
            {
                "id": message.id,
                "role": message.role,
                "content": message.content,
                "created_at": message.created_at.isoformat() if message.created_at else None,
            }
            for message in messages
        ]
    finally:
        db.close()
