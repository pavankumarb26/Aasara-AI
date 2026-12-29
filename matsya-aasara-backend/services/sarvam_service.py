import os
from sarvamai import SarvamAI


def get_client():
    key = (os.getenv("SARVAM_API_KEY") or "").strip()

    if not key:
        raise ValueError("Sarvam API key is missing")

    return SarvamAI(api_subscription_key=key)


def normalize_stt_language(language: str | None) -> str | None:
    if not language:
        return None
    low = language.strip().lower()
    if low in ("telugu", "te", "te-in"):
        return "te-IN"
    if low in ("english", "en", "en-in"):
        return "en-IN"
    return None


def transcribe_audio(audio_file, language_code: str | None = None):
    client = get_client()

    # Ensure Flask FileStorage / BytesIO streams are read cleanly from byte 0
    if hasattr(audio_file, "stream") and hasattr(audio_file.stream, "seek"):
        audio_file.stream.seek(0)
        audio_bytes = audio_file.stream.read()
        filename = getattr(audio_file, "filename", None) or "recording.wav"
        content_type = getattr(audio_file, "content_type", None) or "audio/wav"
        upload_file = (filename, audio_bytes, content_type)
    elif hasattr(audio_file, "seek") and hasattr(audio_file, "read"):
        audio_file.seek(0)
        audio_bytes = audio_file.read()
        filename = getattr(audio_file, "name", None) or "recording.wav"
        upload_file = (filename, audio_bytes, "audio/wav")
    else:
        upload_file = audio_file
        audio_bytes = None

    if audio_bytes is not None and len(audio_bytes) == 0:
        raise ValueError("Recorded audio file is empty")

    lang = normalize_stt_language(language_code)
    kwargs = {
        "file": upload_file,
        "model": "saaras:v4",
        "mode": "transcribe",
    }
    if lang:
        kwargs["language_code"] = lang

    response = client.speech_to_text.transcribe(**kwargs)
    return (getattr(response, "transcript", "") or "").strip()
