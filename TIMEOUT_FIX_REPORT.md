# Aasara AI — Timeout, Slow API & Conversation Loading Fix Report

## 1. Actual Root Causes Identified
1. **Synchronous TTS Blocking Text Chat (>60s hang)**: `POST /api/voice/text` previously ran Sarvam TTS synchronously on full 1,000+ character LLM responses when `include_audio=True` (which was enabled by default in the frontend), causing requests to hang past 60s and trigger `AbortError`.
2. **Oversized LLM Context & Missing Provider Timeouts**: `orchestrator.py` injected 12 full government offices and 6 full scheme records on every turn (~14.5s Gemini latency), and `ai_provider.py` had no explicit HTTP timeout on `genai.Client`, allowing hung upstream calls to stall workers indefinitely.
3. **Database Bottlenecks (`N+1` Queries & Repeated Sessions)**:
   - `get_all_conversations()` executed 1 + N queries (fetching the first message per conversation in a Python loop).
   - Each chat turn opened/closed 6 separate SQLAlchemy sessions without SQLite WAL mode or `busy_timeout`, risking lock contention under concurrent Gunicorn threads.
4. **Frontend Timeout & Production URL Configuration**:
   - `src/services/api.ts` defaulted to `http://127.0.0.1:5000` even in production builds unless `VITE_API_BASE_URL` was set, and `checkHealth()` used an 8s timeout (too short for Render cold starts).
   - `AbortError` always reported `"The request timed out. Please check if the Flask backend is running."`, mistaking slow AI/cold-start responses for a dead backend.
   - `AssistantPage.tsx` cleared the user's typed input before receiving a response and had no Retry button or double-submit lock.
5. **Render Deployment Status**: Live probing of `https://matsya-aasara.onrender.com/api/health` returned `404 Not Found` (`x-render-routing: no-server`), indicating the Render web service at that hostname is currently not running/deployed and needs to be redeployed with the new `Procfile` and `gunicorn.conf.py`.

## 2. Files Modified / Added
- **Backend**:
  - `matsya-aasara-backend/database.py`: Added SQLite WAL mode, `busy_timeout=15000`, `timeout=30`, `pool_pre_ping=True`, and safe `psycopg` check for `DATABASE_URL`.
  - `matsya-aasara-backend/services/conversation_service.py`: Replaced N+1 loop with `GROUP BY` subquery (`O(1)` queries), added `get_conversation_for_turn()` and `save_turn_atomic()` with rollback and 10s duplicate-message protection.
  - `matsya-aasara-backend/services/orchestrator.py`: Trimmed KB prompt payload (max 4 concise schemes, 4 offices) and capped `max_tokens=450`.
  - `matsya-aasara-backend/services/ai_provider.py`: Added `HttpOptions(timeout=18000)` for Gemini and `timeout=15` for Groq.
  - `matsya-aasara-backend/services/tts_service.py`: Added sentence-boundary truncation (`max_chars=480`) so Sarvam TTS never hangs on long responses.
  - `matsya-aasara-backend/routes/voice.py`: Switched `voice_chat` and `text_chat` to `get_conversation_for_turn` + `save_turn_atomic`.
  - `matsya-aasara-backend/gunicorn.conf.py` & `matsya-aasara-backend/Procfile`: Added Gunicorn config (`workers=2`, `threads=4`, `timeout=90`).
- **Frontend**:
  - `matsya-aasara-frontend/src/services/api.ts`: Default production `API_BASE_URL` to `https://matsya-aasara.onrender.com`, increased `checkHealth` timeout to `35000ms` for Render cold starts, distinguished timeout vs network/cancelled errors, and added external `AbortSignal` support.
  - `matsya-aasara-frontend/src/pages/AssistantPage.tsx`: Made TTS non-blocking (async `/api/voice/tts` after text arrives), preserved typed message on failure, added a **Retry** button, and added `sendingTextRef` double-submit lock + unmount `AbortController` cleanup.

## 3. Measured Performance & Test Results
- **Local Endpoint Benchmarks** (Flask `test_client()`):
  - `GET /api/health`: `200` in **2.4 ms**
  - `GET /api/voice/conversations` (22 conversations): `200` in **48.4 ms**
  - `POST /api/voice/conversations`: `201` in **11.2 ms**
  - `POST /api/voice/text` (turn 1, Gemini): `200` in **2.91 s** (down from >60s hang)
  - `POST /api/voice/text` (turn 2, cross-category): `200` in **6.30 s**
  - `GET /api/voice/conversations/23` (4 messages): `200` in **4.0 ms**
- **Full Backend, Multilingual & Voice Suite** (`python test_aasara_suite.py`): **14/14 tests passed**.
- **Frontend Production Build** (`npm run build`): Passed with 0 TypeScript or Vite errors.

## 4. Remaining Limitations
- `https://matsya-aasara.onrender.com` currently returns `404 Not Found` (`x-render-routing: no-server`) from Render's edge router — the updated backend (`matsya-aasara-backend` with `Procfile` and `gunicorn.conf.py`) must be deployed/restarted on Render for live production connectivity.
