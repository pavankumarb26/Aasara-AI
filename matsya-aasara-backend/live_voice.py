'''import webrtcvad
import winsound
import re
import pyaudio
import wave
import os
import tempfile
from dotenv import load_dotenv

from services.sarvam_service import transcribe_audio
from services.gemini_service import generate_response
from services.tts_service import text_to_speech

from services.conversation_service import (
    create_conversation,
    save_message,
    get_conversation_history,
    conversation_exists
)

load_dotenv()

RATE = 16000
CHANNELS = 1
FRAME_DURATION = 30
FRAME_SIZE = int(RATE * FRAME_DURATION / 1000)
SILENCE_LIMIT = 33
MAX_RECORD_SECONDS = 15

vad = webrtcvad.Vad(2)

audio = pyaudio.PyAudio()
choice = input(
    "1. Start new conversation\n"
    "2. Continue previous conversation\n"
    "Choose: "
)

if choice == "1":
    conversation_id = create_conversation()

elif choice == "2":
    conversation_id = int(input("Enter conversation ID: "))

    if not conversation_exists(conversation_id):
        print("Conversation not found.")
        audio.terminate()
        exit()

else:
    print("Invalid choice.")
    audio.terminate()
    exit()

print("\nConversation ID:", conversation_id)

print("Matsya Aasara AI")
print("Speak after the recording starts.")
print("Say 'bye' to stop.\n")

while True:

    stream = audio.open(
        format=pyaudio.paInt16,
        channels=CHANNELS,
        rate=RATE,
        input=True,
        frames_per_buffer=FRAME_SIZE
    )

    print("Listening...")
    frames = []
    silence_count = 0
    speech_started = False
    max_frames = int(MAX_RECORD_SECONDS * 1000 / FRAME_DURATION)

    for i in range(max_frames):
        data = stream.read(FRAME_SIZE, exception_on_overflow=False)
        frames.append(data)

        is_speech = vad.is_speech(data, RATE)

        if is_speech:
            speech_started = True
            silence_count = 0
        elif speech_started:
            silence_count += 1

        if speech_started and silence_count >= SILENCE_LIMIT:
            break
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as temp:
        filename = temp.name

    with wave.open(filename, "wb") as file:
        file.setnchannels(CHANNELS)
        file.setsampwidth(audio.get_sample_size(pyaudio.paInt16))
        file.setframerate(RATE)
        file.writeframes(b"".join(frames))

    try:
        with open(filename, "rb") as file:
            question = transcribe_audio(file)

        print("\nYou:", question)

    except Exception as e:
        print("Transcription error:", str(e))
        os.remove(filename)
        continue

    finally:
        if os.path.exists(filename):
            os.remove(filename)

    stop_words = [
        "bye", "goodbye", "exit", "stop",
        "బై", "వీడ్కోలు",
        "വിട", "പോവാം",
        "अलविदा"
    ]

    clean_question = re.sub(r"[^\w\s]", "", question.lower()).strip()

    if clean_question in stop_words:
        print("Matsya Aasara: Goodbye!")
        break

    if not question.strip():
        continue

    try:
        history = get_conversation_history(conversation_id)
        answer = generate_response(question, history)

        print("\nMatsya Aasara:", answer)

        save_message(conversation_id, "user", question)
        save_message(conversation_id, "assistant", answer)

        language = "te-IN" if any(
            '\u0c00' <= char <= '\u0c7f' for char in answer
        ) else "en-IN"

        audio_data = text_to_speech(answer, language)

        with open("response.wav", "wb") as file:
            file.write(audio_data)

        winsound.PlaySound("response.wav", winsound.SND_FILENAME)

        print("\nListening for your next question...\n")

    except Exception as e:
        print("Assistant error:", str(e))

audio.terminate()
'''

import webrtcvad
import winsound
import pyaudio
import wave
import os
import re
import tempfile
from collections import deque
from dotenv import load_dotenv

from services.sarvam_service import transcribe_audio
from services.gemini_service import generate_response
from services.tts_service import text_to_speech
from services.conversation_service import (
    create_conversation,
    save_message,
    get_conversation_history,
    conversation_exists
)

load_dotenv()

RATE = 16000
CHANNELS = 1
FRAME_DURATION = 30
FRAME_SIZE = int(RATE * FRAME_DURATION / 1000)
SILENCE_LIMIT = 33
MAX_RECORD_SECONDS = 15

vad = webrtcvad.Vad(2)
audio = pyaudio.PyAudio()

stop_words = [
    "bye", "goodbye", "bye bye", "exit", "stop",
    "బై", "వీడ్కోలు",
    "വിട", "പോവാം",
    "अलविदा"
]

try:
    choice = input(
        "1. Start new conversation\n"
        "2. Continue previous conversation\n"
        "Choose: "
    )

    if choice == "1":
        conversation_id = create_conversation()

    elif choice == "2":
        try:
            conversation_id = int(input("Enter conversation ID: "))
        except ValueError:
            print("Invalid conversation ID.")
            exit()

        if not conversation_exists(conversation_id):
            print("Conversation not found.")
            exit()

    else:
        print("Invalid choice.")
        exit()

    print("\nConversation ID:", conversation_id)
    print("\nMatsya Aasara AI")
    print("Speak after the recording starts.")
    print("Say 'bye' to stop.\n")

    while True:
        stream = audio.open(
            format=pyaudio.paInt16,
            channels=CHANNELS,
            rate=RATE,
            input=True,
            frames_per_buffer=FRAME_SIZE
        )

        print("Listening...")

        frames = []
        pre_roll = deque(maxlen=5)
        silence_count = 0
        speech_started = False
        max_frames = int(
            MAX_RECORD_SECONDS * 1000 / FRAME_DURATION
        )

        try:
            for i in range(max_frames):
                data = stream.read(
                    FRAME_SIZE,
                    exception_on_overflow=False
                )

                is_speech = vad.is_speech(data, RATE)

                if not speech_started:
                    if is_speech:
                        speech_started = True
                        frames = list(pre_roll)
                        frames.append(data)
                    else:
                        pre_roll.append(data)

                else:
                    frames.append(data)

                    if is_speech:
                        silence_count = 0
                    else:
                        silence_count += 1

                    if silence_count >= SILENCE_LIMIT:
                        break

        finally:
            stream.stop_stream()
            stream.close()

        if not speech_started:
            print("No speech detected. Try again.\n")
            continue

        filename = None

        try:
            with tempfile.NamedTemporaryFile(
                suffix=".wav", delete=False
            ) as temp:
                filename = temp.name

            with wave.open(filename, "wb") as file:
                file.setnchannels(CHANNELS)
                file.setsampwidth(
                    audio.get_sample_size(pyaudio.paInt16)
                )
                file.setframerate(RATE)
                file.writeframes(b"".join(frames))

            with open(filename, "rb") as file:
                question = transcribe_audio(file)

        except Exception as e:
            print("Transcription error:", str(e))
            continue

        finally:
            if filename and os.path.exists(filename):
                os.remove(filename)

        if not question or not question.strip():
            print("Could not understand. Please try again.\n")
            continue

        print("\nYou:", question)

        clean_question = re.sub(
            r"[^\w\s]", "", question.lower()
        ).strip()

        if clean_question in stop_words:
            print("Matsya Aasara: Goodbye!")
            break

        try:
            history = get_conversation_history(conversation_id)
            answer = generate_response(question, history)

            if not answer:
                print("No response received. Please try again.")
                continue

            print("\nMatsya Aasara:", answer)

            save_message(conversation_id, "user", question)
            save_message(conversation_id, "assistant", answer)

            language = (
                "te-IN"
                if any('\u0c00' <= char <= '\u0c7f'
                       for char in answer)
                else "en-IN"
            )

            audio_data = text_to_speech(answer, language)

            with open("response.wav", "wb") as file:
                file.write(audio_data)

            winsound.PlaySound(
                "response.wav",
                winsound.SND_FILENAME
            )

            print("\nListening for your next question...\n")

        except Exception as e:
            print("Assistant error:", str(e))
            print("You can try asking again.\n")

except KeyboardInterrupt:
    print("\nMatsya Aasara stopped.")

finally:
    audio.terminate()
