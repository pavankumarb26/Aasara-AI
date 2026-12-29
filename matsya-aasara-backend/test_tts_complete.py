import io
import sys
import wave
from dotenv import load_dotenv

load_dotenv()

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from app import app
from services.tts_cleaner import clean_text_for_tts, split_text_for_tts
from services.tts_service import text_to_speech_with_metadata


def wav_duration_sec(wav_bytes: bytes) -> float:
    with wave.open(io.BytesIO(wav_bytes), "rb") as w:
        return round(w.getnframes() / float(w.getframerate()), 2)


def run():
    client = app.test_client()

    # TEST 1: English complete response
    t1 = (
        "Your family may be eligible for several government assistance programmes. "
        "First, obtain the death certificate. Next, collect the relevant police records. "
        "Then check the widow pension and accident compensation pathways."
    )
    r1 = client.post("/api/voice/tts", json={"text": t1})
    d1 = r1.get_json()
    assert r1.status_code == 200 and d1["success"]
    print(f"[PASS] TEST 1 (English): chunks={d1['chunk_count']}, cleaned='{d1['cleaned_text']}'")

    # TEST 2: Markdown cleaning
    t2 = "**Important Information**\n\n### Required Documents\n\n1. Aadhaar Card\n2. Income Certificate\n- Bank Passbook\n[AP MeeSeva](https://ap.meeseva.gov.in)"
    cleaned2 = clean_text_for_tts(t2)
    expected_sub = "Important Information. Required Documents. First, Aadhaar Card. Second, Income Certificate. Bank Passbook. AP MeeSeva."
    assert cleaned2 == expected_sub, f"Got: {cleaned2}"
    assert "*" not in cleaned2 and "#" not in cleaned2 and "https://" not in cleaned2
    r2 = client.post("/api/voice/tts", json={"text": t2})
    assert r2.status_code == 200 and r2.get_json()["success"]
    print(f"[PASS] TEST 2 (Markdown): cleaned='{cleaned2}'")

    # TEST 3: Telugu complete response
    t3 = "మీ కుటుంబానికి ప్రభుత్వ సహాయం అందే అవకాశాలు ఉండవచ్చు. ముందుగా మరణ ధృవీకరణ పత్రం పొందండి. తర్వాత అవసరమైన పత్రాలను సేకరించండి."
    r3 = client.post("/api/voice/tts", json={"text": t3})
    d3 = r3.get_json()
    assert r3.status_code == 200 and d3["success"]
    assert "మరణ ధృవీకరణ పత్రం" in d3["cleaned_text"]
    print(f"[PASS] TEST 3 (Telugu): chunks={d3['chunk_count']}, cleaned_len={len(d3['cleaned_text'])}")

    # TEST 4: Long response (500+ words, multiple paragraphs)
    para = (
        "When a family faces an unexpected accident in Andhra Pradesh, it is important to follow official steps carefully. "
        "First, report the incident to the nearest police station or call emergency helpline 112 immediately. "
        "Second, collect the hospital medico-legal record and obtain the official death certificate from the local registrar. "
        "Third, verify whether the person had active bank insurance under PMSBY or PMJJBY, or state welfare coverage. "
        "Fourth, visit your Village Secretariat or Ward Secretariat to apply for NTR Bharosa widow or family pension support. "
    )
    long_text = "\n\n".join([f"### Section {i}\n{para}" for i in range(1, 8)])  # ~560 words
    word_count = len(long_text.split())
    chunks4 = split_text_for_tts(clean_text_for_tts(long_text), max_chars=450)
    assert word_count >= 500 and len(chunks4) >= 6
    res4 = text_to_speech_with_metadata(long_text, "en-IN")
    dur4 = wav_duration_sec(res4["audio_bytes"])
    assert res4["chunk_count"] == len(chunks4) and dur4 > 30.0
    print(f"[PASS] TEST 4 (Long 500+ words): words={word_count}, chunks={res4['chunk_count']}, wav_duration={dur4}s")

    # TEST 5: Tenglish cleaning & synthesis
    t5 = "**Mucchyamaina Samacharam**\n1. MeeSeva lo Income Certificate apply cheyandi.\n2. Jnanabhumi portal lo submit cheyandi."
    res5 = text_to_speech_with_metadata(t5, "en-IN")
    assert "*" not in res5["cleaned_text"] and len(res5["audio_bytes"]) > 1000
    print(f"[PASS] TEST 5 (Tenglish): cleaned='{res5['cleaned_text']}', dur={wav_duration_sec(res5['audio_bytes'])}s")

    print("\nALL 5 TTS TESTS PASSED.")


if __name__ == "__main__":
    run()
