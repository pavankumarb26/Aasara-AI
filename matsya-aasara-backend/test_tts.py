
from dotenv import load_dotenv
from services.tts_service import text_to_speech

load_dotenv()

text = "నమస్కారం. మత్స్య ఆసరా AI కి స్వాగతం."

try:
    file = text_to_speech(text)

    print("Speech generated successfully!")
    print("Audio saved as:", file)

except Exception as e:
    print("TTS Error:", str(e))
