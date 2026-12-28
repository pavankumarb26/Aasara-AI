
from dotenv import load_dotenv
from services.sarvam_service import transcribe_audio
from services.gemini_service import generate_response
from services.tts_service import text_to_speech
import io
import wave

load_dotenv()

print("Matsya Aasara Voice Assistant")
print("Speak your question using test.wav\n")

with open("test.wav", "rb") as f:
    question = transcribe_audio(f)

print("You:", question)

answer = generate_response(question)

print("\nMatsya Aasara:", answer)

language = "te-IN" if any(
    '\u0c00' <= char <= '\u0c7f' for char in answer
) else "en-IN"

audio = text_to_speech(answer, language)

with open("response.wav", "wb") as f:
    f.write(audio)

print("\nResponse audio saved as response.wav")

import os
os.startfile("response.wav")
