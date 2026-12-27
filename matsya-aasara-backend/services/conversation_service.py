
from database import SessionLocal
from models import Conversation, Message


def create_conversation():
    db = SessionLocal()

    try:
        conversation = Conversation()
        db.add(conversation)
        db.commit()
        db.refresh(conversation)

        return conversation.id

    finally:
        db.close()


def save_message(conversation_id, role, content):
    db = SessionLocal()

    try:
        message = Message(
            conversation_id=conversation_id,
            role=role,
            content=content
        )

        db.add(message)
        db.commit()

    finally:
        db.close()


def get_conversation_history(conversation_id):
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
                "role": message.role,
                "content": message.content
            }
            for message in messages
        ]

    finally:
        db.close()

def conversation_exists(conversation_id):
    db = SessionLocal()

    try:
        return db.query(Conversation).filter(
            Conversation.id == conversation_id
        ).first() is not None

    finally:
        db.close()
