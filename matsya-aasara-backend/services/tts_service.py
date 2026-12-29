import base64
import io
import os
import wave
from sarvamai import SarvamAI
from services.tts_cleaner import clean_text_for_tts, split_text_for_tts


def _concat_wav_chunks(wav_chunks: list[bytes]) -> bytes:
    """Concatenate multiple PCM WAV byte buffers into a single valid WAV file."""
    if not wav_chunks:
        raise ValueError("No audio chunks generated")
    if len(wav_chunks) == 1:
        return wav_chunks[0]

    out_buf = io.BytesIO()
    params = None
    with wave.open(out_buf, "wb") as out_wav:
        for chunk_bytes in wav_chunks:
            with wave.open(io.BytesIO(chunk_bytes), "rb") as in_wav:
                if params is None:
                    params = in_wav.getparams()
                    out_wav.setparams(params)
                frames = in_wav.readframes(in_wav.getnframes())
                out_wav.writeframes(frames)

    return out_buf.getvalue()


def text_to_speech_with_metadata(text: str, language_code: str = "te-IN") -> dict:
    """
    Clean Markdown from text, split at natural sentence boundaries without
    truncation, synthesize all chunks via Sarvam bulbul:v3, and concatenate
    into a single seamless WAV response.
    """
    key = os.getenv("SARVAM_API_KEY", "").strip()
    if not key:
        raise ValueError("Sarvam API key is missing")

    cleaned_text = clean_text_for_tts(text)
    if not cleaned_text:
        raise ValueError("TTS text is empty after cleaning")

    chunks = split_text_for_tts(cleaned_text, max_chars=450)
    if not chunks:
        raise ValueError("No speakable text chunks produced")

    client = SarvamAI(api_subscription_key=key)
    wav_chunks: list[bytes] = []

    for idx, chunk in enumerate(chunks):
        response = client.text_to_speech.convert(
            text=chunk,
            model="bulbul:v3",
            language_code=language_code,
            speaker="shubh",
        )
        audios = getattr(response, "audios", None) or []
        if not audios or not audios[0]:
            raise RuntimeError(f"Empty audio returned by Sarvam TTS on chunk {idx + 1}/{len(chunks)}")
        audio_bytes = base64.b64decode(audios[0])
        if not audio_bytes:
            raise RuntimeError(f"Decoded empty audio on chunk {idx + 1}/{len(chunks)}")
        wav_chunks.append(audio_bytes)

    combined_wav = _concat_wav_chunks(wav_chunks)
    return {
        "audio_bytes": combined_wav,
        "cleaned_text": cleaned_text,
        "chunk_count": len(chunks),
    }


def text_to_speech(text: str, language_code: str = "te-IN") -> bytes:
    """Convert complete response text to WAV audio bytes without truncation."""
    result = text_to_speech_with_metadata(text, language_code=language_code)
    return result["audio_bytes"]
