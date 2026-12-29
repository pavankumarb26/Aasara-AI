# Aasara AI — Testing Report

## 1. Automated Backend, Multilingual & Voice Test Suite
Executed `python test_aasara_suite.py` in `matsya-aasara-backend`: **14/14 tests passed**.

| Test | Result | Observed Output |
| --- | --- | --- |
| Health endpoint | PASS | `healthy` |
| Schemes API (Education filter) | PASS | `count=4` |
| Deterministic Eligibility Check | PASS | `status=preliminary_eligible_verify_officially` |
| Scenario 1: Missing Person (Telugu) | PASS | `lang=Telugu, cat=fisheries, urgent=True, emergency_nums=True` |
| Scenario 2: Widow & Road Accident (English) | PASS | `cat=assistance, schemes=4, plan_steps=6` |
| Scenario 3: Education (Telugu) | PASS | `conv_id=13, lang=Telugu, provider=gemini` |
| Scenario 4: Cross-category (Education -> Certificates in Tenglish) | PASS | `primary=education, cross=certificates, lang=Tenglish` |
| Pensions category check | PASS | `cat=pensions, intent=widow_pension` |
| Certificates category check | PASS | `cat=certificates` |
| Case persistence & Action Plan toggle | PASS | `ref=AS-20261229-AFD610, followups=4, toggled=True` |
| Document upload & Citizen confirmation | PASS | `before='Uploaded - OCR not confirmed', after='Citizen confirmed'` |
| Government Office Locator (Visakhapatnam) | PASS | `offices_found=10` |
| Provider 429 Quota Resilience (Deterministic Fallback) | PASS | `provider=deterministic_fallback, unavailable=True` |
| Real Voice Pipeline (Sarvam STT + Orchestrator + Sarvam TTS) | PASS | `recognized='నా కొడుకు బీటెక్ చదువుతున్నాడు, స్కాలర్షిప్ కావాలి.', audio_b64_len=4898176` |

## 2. Frontend TypeScript & Production Build
Executed `npm run build` (`tsc -b && vite build`) in `matsya-aasara-frontend`:
- **Result**: Passed with 0 TypeScript or Vite bundling errors (`dist/` generated).
