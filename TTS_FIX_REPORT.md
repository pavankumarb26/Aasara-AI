# Aasara AI — Complete TTS & Markdown Cleaning Report

## 1. Root Cause of Incomplete Speech
- `matsya-aasara-backend/services/tts_service.py` previously called `_truncate_for_tts(text, max_chars=480)`, which cut off any assistant response longer than 480 characters and discarded all remaining sentences.
- Additionally, `AssistantPage.tsx` lacked a session cancellation guard for background `/api/voice/tts` requests, so late-resolving TTS responses could overlap or play after interruption.

## 2. Root Cause of Markdown Symbol Reading
- Raw Markdown (`**bold**`, `### Heading`, `1. Item`, `- Item`, `[Title](url)`) was sent directly to Sarvam `bulbul:v3` TTS with no cleaning step, causing formatting symbols and URLs to be spoken aloud.

## 3. Files Modified / Added
- **Added** `matsya-aasara-backend/services/tts_cleaner.py`:
  - `clean_text_for_tts(text)`: Removes Markdown delimiters (`**`, `*`, `#`, `` ` ``, `~~`, `>`), strips HTML tags, converts `[Title](url)` to `Title`, strips bare URLs, converts ordered lists (`1.`, `2.`, `3.`) into natural spoken ordinals (`First, ...`, `Second, ...`, `Third, ...`) in English/Tenglish and clean sentences in Telugu, and preserves all Telugu characters, numbers, amounts, and dates. Chat display text is never modified.
  - `split_text_for_tts(text, max_chars=450)`: Splits cleaned text at natural sentence boundaries (`. ! ? ।`) into sequential chunks without discarding any text.
- **Modified** `matsya-aasara-backend/services/tts_service.py`:
  - Synthesizes every chunk sequentially via Sarvam `bulbul:v3`, validates non-empty audio on every chunk, and concatenates all PCM WAV frames into one seamless WAV file via Python's `wave` module.
- **Modified** `matsya-aasara-backend/routes/voice.py`:
  - Updated `POST /api/voice/tts` to use `text_to_speech_with_metadata` and return `cleaned_text` and `chunk_count` alongside the complete WAV.
- **Modified** `matsya-aasara-frontend/src/services/api.ts` & `matsya-aasara-frontend/src/pages/AssistantPage.tsx`:
  - Updated `synthesizeTts` to accept `AbortSignal` with `timeoutMs: 90000` for multi-chunk long responses.
  - Added `playbackSessionRef` + `ttsAbortRef` in `AssistantPage.tsx` so barge-in, Stop, New Conversation, or sending a new message immediately aborts in-flight TTS requests and prevents stale audio playback.
  - Added `loadingTtsTurnId` loading indicator on the Play/Replay button.
- **Added** `matsya-aasara-backend/test_tts_complete.py`.

## 4. Test Results
Executed `python test_tts_complete.py` against live Sarvam `bulbul:v3`:
- **TEST 1 (English)**: `PASS` — `chunks=1`, full response spoken.
- **TEST 2 (Markdown)**: `PASS` — cleaned to `'Important Information. Required Documents. First, Aadhaar Card. Second, Income Certificate. Bank Passbook. AP MeeSeva.'` (no `*`, `#`, or URLs).
- **TEST 3 (Telugu)**: `PASS` — `chunks=1`, complete Telugu preserved (`cleaned_len=124`).
- **TEST 4 (Long 500+ words)**: `PASS` — `words=609, chunks=11, wav_duration=229.18s` (complete concatenated WAV).
- **TEST 5 (Tenglish)**: `PASS` — `dur=7.51s`, clean natural Tenglish.
- **Frontend Build**: `npm run build` (`tsc -b && vite build`) passed with 0 errors.

## 5. Remaining Limitations
- Very long responses (e.g., 600+ words requiring 11 sequential Sarvam API calls) take proportionally longer to synthesize on the server before playback begins; the frontend displays a `"Generating audio..."` spinner while waiting.
