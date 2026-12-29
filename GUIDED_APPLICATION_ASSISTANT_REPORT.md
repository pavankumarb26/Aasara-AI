# AASARA AI – Guided Application Assistant Report

## 1. Files Created and Modified

### Backend (`matsya-aasara-backend/`)
- **Created:** `services/guided_app_service.py` — Step-by-step government application workflow engine with ephemeral in-memory session state, Telugu/English/Tenglish localization, Aadhaar service disambiguation, official UIDAI URLs, and natural command handling (`Repeat`, `Next step`, `Go back`, `Don't understand`, `What should I enter?`, `Stop`). Reuses `services/visual_guide_service.analyze_screen_frame` for live vision analysis and `services/tts_cleaner.clean_text_for_tts` for speech output.
- **Created:** `routes/guided_app.py` — Flask blueprint exposing `/api/guided-app/session/start`, `/session/<id>`, `/session/action`, `/session/analyze`, and `/session/stop`. Reuses `services/tts_service.text_to_speech_with_metadata` for optional voice audio generation.
- **Modified:** `app.py` — Registered `guided_app_bp` at `/api/guided-app`.

### Frontend (`matsya-aasara-frontend/`)
- **Created:** `src/pages/GuidedApplicationPage.tsx` — Two-panel **AASARA AI – Guided Application Assistant** interface:
  - **Left Panel:** Conversation thread, language switcher (`Telugu` / `English` / `Tenglish`), voice toggle & repeat button, step progress bar, service selection buttons, Previous/Next/Stop/Clarify controls, and free-text input.
  - **Right Panel:** Official URL display with `Open Website` (new tab, safe against iframe-blocking `X-Frame-Options`), Screen Capture API `Share Screen / Tab` & `Stop Sharing`, `Analyze Screen` button, live preview with normalized bounding-box (`bbox_norm`) highlight overlay, error banner, and privacy reminder.
- **Modified:** `src/services/api.ts` — Added `GuidedAppSession`, `GuidedAppStep`, `GuidedAppMessage` types and API client methods (`startGuidedApp`, `guidedAppAction`, `analyzeGuidedAppScreen`, `stopGuidedApp`).
- **Modified:** `src/App.tsx` — Added route `/guided-assistant` pointing to `GuidedApplicationPage`.
- **Modified:** `src/components/Layout.tsx` — Added **Guided Assistant** navigation item next to **Visual Guide**.

## 2. Architecture
- **Browser Architecture:** Government portals (including UIDAI) block iframe embedding via browser security policies. The assistant provides an `Open Website` button to launch the official URL in a new tab and uses the browser Screen Capture API (`getDisplayMedia`) to inspect the shared tab on demand.
- **Privacy & Safety:** Screenshots are captured in memory and sent to the vision endpoint without permanent storage. No passwords or OTPs are requested or collected.
- **Reuse of Existing Services:** Uses the existing Gemini Vision analyzer (`visual_guide_service.py`), TTS provider (`tts_service.py`), and TTS cleaner (`tts_cleaner.py`). No existing chatbot or voice assistant was replaced.

## 3. Official Sources Used
- UIDAI official website: `https://uidai.gov.in/`
- UIDAI appointment portal: `https://bookappointment.uidai.gov.in/`

## 4. Test Results
- **Backend workflow test:** Passed (`start_session` → `select_service` (`new_enrolment`) → `next` → `prev` → `stop` verified via Python unit check).
- **Frontend TypeScript & Vite build:** `tsc -b` passed with 0 errors and `vite build` transformed all modules cleanly.

## 5. Setup Instructions
1. Start the Flask backend in `matsya-aasara-backend`: `python app.py`
2. Start the React frontend in `matsya-aasara-frontend`: `npm run dev`
3. Open **Guided Assistant** in the navigation bar (`/guided-assistant`).
4. Choose `Telugu`, `English`, or `Tenglish` and click **Start Aadhaar Guidance**.
5. Select **New Aadhaar Enrolment**, click **Open Website** (`https://uidai.gov.in/`), share the tab, and click **Analyze Screen** after each action.

## 6. Known Limitations
- Cross-tab DOM access is not possible from a standard web app; screen sharing provides pixel-level vision analysis via `getDisplayMedia`. Full DOM inspection/automation would require a companion browser extension.
- Vision analysis requires a configured `GEMINI_API_KEY` with available quota; otherwise the service returns a graceful fallback message.
- Session state is stored in memory and resets on backend restart.

## 7. Remaining Work
- End-to-end live browser testing with an active `GEMINI_API_KEY` on the live UIDAI portal.
- Optional browser extension companion if direct cross-origin DOM highlighting is desired.
