# Aasara AI — Implementation Report

## 1. Existing Functionality Reused & Preserved
- **Voice Pipeline**: Preserved Sarvam AI `saaras:v4` Speech-to-Text (`services/sarvam_service.py`), Sarvam AI `bulbul:v3` Text-to-Speech (`services/tts_service.py`), and the Web Audio API 16kHz mono PCM16 WAV recorder (`src/utils/audioRecorder.ts`).
- **Database & Migrations**: Preserved SQLite (`data/matsya.db`) with additive, non-destructive schema migrations (`migrations.py`).
- **Authentication & Coastal Features**: Preserved `services/auth_service.py` (scrypt + Bearer `AuthSession`), live weather (`routes/weather.py`), market prices (`routes/market_prices.py`), safety tracking (`routes/tracking.py`), and emergency SOS (`routes/emergency.py`).

## 2. New Functionality Implemented
- **Structured AP Citizen Knowledge Base** (`data/schemes_kb.json`, `services/knowledge_service.py`): Covers all 6 categories — Education, Pensions, Assistance (death, bereavement, road/workplace/BOCW/ESIC accidents, missing person), Certificates & Government Services, Policies & Schemes, and Fisheries — with official portals, verification status, last verified dates, and deterministic eligibility evaluation.
- **Expanded Government Office Locator** (`data/government_offices.json`): Added MeeSeva centres, Village/Ward Secretariats, Tahsildar/MRO offices, Police Stations, District Hospitals, Labour/BOCW offices, and ESIC offices across AP districts, distinguishing `issuing_authority` vs `submission_authority` and never inventing unverified phone numbers.
- **Central Conversation Orchestrator** (`services/orchestrator.py`): Shared by both voice and text endpoints; detects Telugu, Tenglish, and English; supports category-first, problem-first, and cross-category transitions (e.g., Education → Certificates while preserving Education context); enforces urgent rescue-first guidance for missing-person incidents; and generates tailored action plans and follow-ups.
- **AI Provider Resilience & Quota Handling** (`services/ai_provider.py`): Supports `GEMINI_API_KEY` and `GROQ_API_KEY` via environment variables with per-provider HTTP 429 cooldown circuit-breakers, automatic provider fallback, and deterministic KB fallback when all LLM providers are unavailable.
- **Document OCR & Citizen Confirmation** (`services/ocr_service.py`, `routes/cases.py`): Supports PDF/image upload with OCR extraction, 4 distinct document statuses (`Missing`, `Uploaded - OCR not confirmed`, `Citizen confirmed`, `Officially verified`), and never auto-marks OCR documents as officially verified.
- **Forest Green & Teal Citizen UI**: Upgraded `src/index.css`, `src/components/Layout.tsx`, `src/pages/HomePage.tsx`, `src/pages/AssistantPage.tsx` (unified voice+text with VAD auto-stop & barge-in), `src/pages/SchemesPage.tsx`, `src/pages/DocumentsPage.tsx`, and `src/pages/HelpPage.tsx`.

## 3. Files Changed / Added
- **Backend**: `app.py`, `models.py`, `migrations.py`, `data/schemes_kb.json`, `data/government_offices.json`, `services/ai_provider.py`, `services/knowledge_service.py`, `services/orchestrator.py`, `services/ocr_service.py`, `services/gemini_service.py`, `services/conversation_service.py`, `routes/voice.py`, `routes/cases.py`, `routes/schemes.py`, `test_aasara_suite.py`.
- **Frontend**: `src/index.css`, `src/App.tsx`, `src/components/Layout.tsx`, `src/types/api.ts`, `src/services/api.ts`, `src/pages/HomePage.tsx`, `src/pages/AssistantPage.tsx`, `src/pages/SchemesPage.tsx`, `src/pages/DocumentsPage.tsx`, `src/pages/HelpPage.tsx`.

## 4. Database & API Changes
- **Database**: Added additive columns to `cases` (`category`, `title`, `citizen_name`, `collected_facts_json`, `recommended_schemes_json`, `conversation_id`), `conversations` (`category`, `title`, `facts_json`, `recommended_schemes_json`, `action_plan_json`, `case_id`), and `documents` (`user_id`, `document_type`, `extracted_data_json`, `citizen_confirmed`).
- **New/Updated APIs**: `POST /api/voice/text`, `POST /api/voice/tts`, `POST /api/voice/conversations/<id>/save-case`, `GET /api/schemes`, `GET /api/schemes/categories`, `POST /api/schemes/<id>/eligibility`, `GET /api/schemes/provider-status`, `GET/POST /api/cases/documents`, `POST /api/cases/documents/<id>/confirm`, `PATCH /api/cases/<ref>/followups/<id>`.

## 5. Remaining Limitations
- Exact scheme income ceilings, monthly pension rates, and active academic-year deadlines vary by Government Order (GO) and must be confirmed on official portals (`jnanabhumi.ap.gov.in`, `sspensions.ap.gov.in`, `scholarships.gov.in`).
- Office phone numbers not publicly verified on official directories are intentionally `null` and displayed as `"Contact information unavailable – please verify with the department."`.
- OCR extraction uses Gemini Vision when available and falls back to manual citizen confirmation when offline/quota-limited.
