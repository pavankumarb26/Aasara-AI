
import os
from sarvamai import SarvamAI

def get_client():
    key = os.getenv("SARVAM_API_KEY")

    if not key:
        raise ValueError("Sarvam API key is missing")

    return SarvamAI(api_subscription_key=key)


def transcribe_audio(audio_file):
    client = get_client()

    response = client.speech_to_text.transcribe(
        file=audio_file,
        model="saaras:v4",
        mode="transcribe"
    )

    return response.transcript
