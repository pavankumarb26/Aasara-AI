
from dotenv import load_dotenv
from services.gemini_service import generate_response
from services.tts_service import text_to_speech
import os

load_dotenv()

question = input("You: ")

try:
    answer = generate_response(question)

    print("\nMatsya Aasara:", answer)

    language = input("\nLanguage (te-IN / en-IN): ")

    audio_file = text_to_speech(
        answer,
        language_code=language
    )

    print("\nVoice generated:", audio_file)

    os.startfile(audio_file)

except Exception as e:
    print("Error:", str(e))
