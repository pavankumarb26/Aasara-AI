
import os
import base64
from sarvamai import SarvamAI


def text_to_speech(text, language_code="te-IN"):
    key = os.getenv("SARVAM_API_KEY")

    if not key:
        raise ValueError("Sarvam API key is missing")

    client = SarvamAI(api_subscription_key=key)

    response = client.text_to_speech.convert(
        text=text,
        model="bulbul:v3",
        language_code=language_code,
        speaker="shubh"
    )

    return base64.b64decode(response.audios[0])
