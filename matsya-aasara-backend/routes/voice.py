
import base64

from flask import Blueprint, request, jsonify

from services.sarvam_service import transcribe_audio
from services.gemini_service import generate_response
from services.tts_service import text_to_speech

from services.conversation_service import (
    create_conversation,
    save_message,
    get_conversation_history,
    conversation_exists,
    get_all_conversations,
    get_conversation_messages
)

voice_bp = Blueprint("voice", __name__)


@voice_bp.route("/conversations", methods=["POST"])
def new_conversation():
    try:
        conversation_id = create_conversation()

        return jsonify({
            "success": True,
            "conversation_id": conversation_id
        }), 201

    except Exception as e:
        print("Conversation error:", str(e))
        return jsonify({
            "success": False,
            "error": "Could not create conversation"
        }), 500


@voice_bp.route("/transcribe", methods=["POST"])
def transcribe():
    if "audio" not in request.files:
        return jsonify({"error": "Audio file is required"}), 400

    audio = request.files["audio"]

    if not audio.filename:
        return jsonify({"error": "No audio selected"}), 400

    try:
        text = transcribe_audio(audio)

        return jsonify({
            "success": True,
            "transcript": text
        })

    except Exception as e:
        print("STT error:", str(e))
        return jsonify({
            "success": False,
            "error": "Speech recognition failed"
        }), 502


@voice_bp.route("/chat", methods=["POST"])
def voice_chat():
    if "audio" not in request.files:
        return jsonify({
            "error": "Audio file is required"
        }), 400

    audio = request.files["audio"]
    conversation_id = request.form.get("conversation_id")

    if not audio.filename:
        return jsonify({
            "error": "No audio selected"
        }), 400

    if not conversation_id:
        return jsonify({
            "error": "Conversation ID is required"
        }), 400

    try:
        conversation_id = int(conversation_id)
    except ValueError:
        return jsonify({
            "error": "Invalid conversation ID"
        }), 400

    if not conversation_exists(conversation_id):
        return jsonify({
            "error": "Conversation not found"
        }), 404

    try:
        question = transcribe_audio(audio)

        if not question or not question.strip():
            return jsonify({
                "success": False,
                "error": "Could not understand the audio"
            }), 422

        history = get_conversation_history(conversation_id)

        answer = generate_response(question, history)

        if not answer:
            return jsonify({
                "success": False,
                "error": "Could not generate a response"
            }), 502

        language = (
            "te-IN"
            if any('\u0c00' <= char <= '\u0c7f' for char in answer)
            else "en-IN"
        )

        speech = text_to_speech(answer, language)

        save_message(conversation_id, "user", question)
        save_message(conversation_id, "assistant", answer)

        audio_base64 = base64.b64encode(speech).decode("utf-8")

        return jsonify({
            "success": True,
            "conversation_id": conversation_id,
            "transcript": question,
            "response": answer,
            "audio": audio_base64,
            "audio_format": "wav"
        })

    except Exception as e:
        print("Voice chat error:", str(e))
        return jsonify({
            "success": False,
            "error": "Voice processing failed"
        }), 502
@voice_bp.route("/conversations", methods=["GET"])
def list_conversations():
    try:
        conversations = get_all_conversations()

        return jsonify({
            "success": True,
            "conversations": conversations
        })

    except Exception as e:
        print("History error:", str(e))
        return jsonify({
            "success": False,
            "error": "Could not retrieve conversations"
        }), 500


@voice_bp.route("/conversations/<int:conversation_id>", methods=["GET"])
def conversation_details(conversation_id):
    try:
        if not conversation_exists(conversation_id):
            return jsonify({
                "success": False,
                "error": "Conversation not found"
            }), 404

        messages = get_conversation_messages(conversation_id)

        return jsonify({
            "success": True,
            "conversation_id": conversation_id,
            "messages": messages
        })

    except Exception as e:
        print("Message history error:", str(e))
        return jsonify({
            "success": False,
            "error": "Could not retrieve messages"
        }), 500