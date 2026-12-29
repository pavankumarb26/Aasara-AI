import io
import json
import os
import sys

# Ensure UTF-8 console output on Windows
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from app import app
from services.ai_provider import _set_cooldown, clear_provider_cooldowns
from services.tts_service import text_to_speech


def run_tests():
    client = app.test_client()
    results = []

    def record(name, passed, detail=""):
        status = "PASS" if passed else "FAIL"
        results.append((name, passed, detail))
        print(f"[{status}] {name}: {detail}")

    # 1. Health & Schemes Directory
    r = client.get("/api/health")
    record("Health endpoint", r.status_code == 200, r.get_json().get("status", ""))

    r = client.get("/api/schemes?category=education")
    data = r.get_json()
    record(
        "Schemes API (Education filter)",
        r.status_code == 200 and data.get("count", 0) >= 3,
        f"count={data.get('count')}",
    )

    r = client.post(
        "/api/schemes/aicte_pragati_saksham/eligibility",
        json={"gender": "Female", "available_documents": ["Aadhaar Card"]},
    )
    elig = r.get_json().get("assessment", {})
    record(
        "Deterministic Eligibility Check",
        r.status_code == 200 and elig.get("preliminary_status") == "preliminary_eligible_verify_officially",
        f"status={elig.get('preliminary_status')}",
    )

    # 2. Hackathon Scenario 1: Missing Person in Telugu (Fisheries / RK Beach)
    r = client.post(
        "/api/voice/text",
        json={"message": "మా ఫ్రెండ్ వైజాగ్ ఆర్కే బీచ్ దగ్గర తప్పిపోయాడు. ఏం చేయాలి?"},
    )
    s1 = r.get_json()
    resp1 = s1.get("response", "")
    has_emergency = any(num in resp1 for num in ("112", "1554", "1093"))
    record(
        "Scenario 1: Missing Person (Telugu)",
        r.status_code == 200 and s1.get("urgent") is True and has_emergency,
        f"lang={s1.get('language')}, cat={s1.get('detected_category')}, urgent={s1.get('urgent')}, emergency_nums={has_emergency}",
    )

    # 3. Hackathon Scenario 2: Widow & Road Accident Assistance (English)
    r = client.post(
        "/api/voice/text",
        json={"message": "My husband died in a road accident. I have two children. What help is available?"},
    )
    s2 = r.get_json()
    record(
        "Scenario 2: Widow & Road Accident (English)",
        r.status_code == 200 and s2.get("detected_category") == "assistance" and len(s2.get("action_plan", [])) >= 3,
        f"cat={s2.get('detected_category')}, schemes={len(s2.get('recommended_schemes', []))}, plan_steps={len(s2.get('action_plan', []))}",
    )

    # 4. Hackathon Scenario 3 & 4: Education (Telugu) + Cross-category to Certificates (Tenglish)
    r = client.post(
        "/api/voice/text",
        json={
            "category": "education",
            "message": "నా కొడుకు B.Tech చదువుతున్నాడు. Scholarship కావాలి.",
        },
    )
    s3 = r.get_json()
    conv_id = s3.get("conversation_id")
    record(
        "Scenario 3: Education (Telugu)",
        r.status_code == 200 and s3.get("primary_category") == "education",
        f"conv_id={conv_id}, lang={s3.get('language')}, provider={s3.get('provider_used')}",
    )

    r = client.post(
        "/api/voice/text",
        json={
            "conversation_id": conv_id,
            "message": "Income certificate ekkada apply cheyali? Maa nanna details kuda kavala?",
        },
    )
    s4 = r.get_json()
    record(
        "Scenario 4: Cross-category (Education -> Certificates in Tenglish)",
        r.status_code == 200
        and s4.get("primary_category") == "education"
        and s4.get("cross_category") == "certificates"
        and s4.get("language") == "Tenglish",
        f"primary={s4.get('primary_category')}, cross={s4.get('cross_category')}, lang={s4.get('language')}",
    )

    # 5. Pensions & Certificates
    r = client.post(
        "/api/voice/text",
        json={"message": "My husband passed away. Can I apply for widow pension?"},
    )
    p1 = r.get_json()
    record(
        "Pensions category check",
        r.status_code == 200 and p1.get("detected_category") == "pensions",
        f"cat={p1.get('detected_category')}, intent={p1.get('intent')}",
    )

    r = client.post(
        "/api/voice/text",
        json={"message": "I need a caste certificate. Where should I apply?"},
    )
    c1 = r.get_json()
    record(
        "Certificates category check",
        r.status_code == 200 and c1.get("detected_category") == "certificates",
        f"cat={c1.get('detected_category')}",
    )

    # 6. Case Persistence & Action Plan Follow-up
    r = client.post(f"/api/voice/conversations/{conv_id}/save-case", json={"citizen_name": "Test Citizen"})
    sc = r.get_json()
    case_ref = sc.get("case_reference")
    r_case = client.get(f"/api/cases/{case_ref}")
    case_data = r_case.get_json().get("case", {})
    followups = case_data.get("followups", [])
    toggled = False
    if followups:
        fid = followups[0]["id"]
        rt = client.patch(f"/api/cases/{case_ref}/followups/{fid}", json={"status": "Completed"})
        toggled = rt.status_code == 200 and rt.get_json().get("followup", {}).get("status") == "Completed"
    record(
        "Case persistence & Action Plan toggle",
        bool(case_ref) and r_case.status_code == 200 and toggled,
        f"ref={case_ref}, followups={len(followups)}, toggled={toggled}",
    )

    # 7. Document Upload + OCR + Citizen Confirmation
    # Use existing test_document.pdf if present, else minimal valid PDF bytes
    pdf_path = os.path.join(os.path.dirname(__file__), "test_document.pdf")
    if os.path.exists(pdf_path):
        with open(pdf_path, "rb") as f:
            pdf_bytes = f.read()
    else:
        pdf_bytes = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"

    r_up = client.post(
        "/api/cases/documents",
        data={"file": (io.BytesIO(pdf_bytes), "income_cert_sample.pdf")},
        content_type="multipart/form-data",
    )
    up_doc = r_up.get_json().get("document", {})
    doc_id = up_doc.get("id")
    status_before = up_doc.get("verification_status")
    r_conf = client.post(
        f"/api/cases/documents/{doc_id}/confirm",
        json={"document_type": "Income Certificate", "extracted_fields": {"name": "Test Citizen"}},
    )
    status_after = r_conf.get_json().get("document", {}).get("verification_status")
    record(
        "Document upload & Citizen confirmation",
        r_up.status_code == 201
        and status_before == "Uploaded - OCR not confirmed"
        and status_after == "Citizen confirmed",
        f"before='{status_before}', after='{status_after}'",
    )

    # 8. Office Locator
    r_off = client.get("/api/guidance/offices?district=Visakhapatnam")
    off_data = r_off.get_json()
    record(
        "Government Office Locator (Visakhapatnam)",
        r_off.status_code == 200 and off_data.get("count", 0) >= 5,
        f"offices_found={off_data.get('count')}",
    )

    # 9. Provider 429 / Quota Exhaustion Resilience
    _set_cooldown("gemini", 300, "Simulated 429 quota exhaustion", 429)
    _set_cooldown("groq", 300, "Simulated 429 RPD exhaustion", 429)
    r_fb = client.post(
        "/api/voice/text",
        json={"message": "My daughter wants to study B.Tech. Are there scholarships?"},
    )
    fb_data = r_fb.get_json()
    clear_provider_cooldowns()
    record(
        "Provider 429 Quota Resilience (Deterministic Fallback)",
        r_fb.status_code == 200
        and fb_data.get("provider_unavailable") is True
        and fb_data.get("provider_used") == "deterministic_fallback",
        f"provider={fb_data.get('provider_used')}, unavailable={fb_data.get('provider_unavailable')}",
    )

    # 10. Real End-to-End Voice Pipeline (Sarvam TTS -> WAV -> Sarvam STT -> Orchestrator -> Sarvam TTS)
    try:
        spoken_telugu = "నా కొడుకు B.Tech చదువుతున్నాడు. స్కాలర్‌షిప్ కావాలి."
        wav_bytes = text_to_speech(spoken_telugu, "te-IN")
        r_vc_new = client.post("/api/voice/conversations", json={"category": "education"})
        v_conv_id = r_vc_new.get_json().get("conversation_id")
        r_v = client.post(
            "/api/voice/chat",
            data={
                "conversation_id": str(v_conv_id),
                "audio": (io.BytesIO(wav_bytes), "telugu_query.wav"),
            },
            content_type="multipart/form-data",
        )
        v_data = r_v.get_json()
        transcript = v_data.get("transcript", "")
        has_audio = bool(v_data.get("audio"))
        record(
            "Real Voice Pipeline (Sarvam STT + Orchestrator + Sarvam TTS)",
            r_v.status_code == 200 and bool(transcript.strip()) and has_audio,
            f"recognized='{transcript}', audio_b64_len={len(v_data.get('audio') or '')}",
        )
    except Exception as exc:
        record("Real Voice Pipeline (Sarvam STT + Orchestrator + Sarvam TTS)", False, str(exc))

    passed_count = sum(1 for _, ok, _ in results if ok)
    print(f"\nSUMMARY: {passed_count}/{len(results)} tests passed.")
    if passed_count != len(results):
        sys.exit(1)


if __name__ == "__main__":
    run_tests()
