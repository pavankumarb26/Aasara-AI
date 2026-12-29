# Matsya Aasara AI — Frontend

Responsive React + TypeScript + Vite + Tailwind CSS frontend for **Matsya Aasara AI**, a voice-first assistance platform for fishermen and their families in Andhra Pradesh.

This frontend is kept strictly separate from the Python Flask backend (`../matsya-aasara-backend`).

## Features

1. **Home Page** (`/`) — Branding, introduction, prominent "Talk to Matsya Aasara" CTA, quick access cards, and prototype honesty notice.
2. **Voice Assistant** (`/voice`) — Browser microphone recording encoded to 16kHz mono WAV (plus audio file upload fallback), connected directly to the Flask backend (`/api/voice/conversations`, `/api/voice/transcribe`, `/api/voice/chat`) with recognized speech transcripts, AI replies, inline WAV audio playback, and conversation history.
3. **Incident Reporting** (`/report`) — Submit missing fisherman, fishing accident, injury, or other incidents via `POST /api/cases` and receive the generated case reference number.
4. **Case Tracking** (`/track`) — Search by case reference or browse all recorded cases, update case status (`PATCH /api/cases/{reference}/status`), add follow-ups (`POST /api/cases/{reference}/followups`), and upload supporting documents (`POST /api/cases/{reference}/documents`, PDF/PNG/JPG/JPEG up to 5 MB).
5. **Government Assistance** (`/assistance`) — Fetches verified schemes from `GET /api/assistance/` and visually separates verified scheme facts (benefits, timelines, eligibility, official PIB source) from unverified items that must be confirmed with the local Fisheries Department.
6. **User Profile** (`/profile`) — Create a profile (`POST /api/users`) or load an existing one by User ID (`GET /api/users/{user_id}`), switch preferred language (`Telugu` / `English`), and view associated cases (`GET /api/users/{user_id}/cases`).

## Configuration

Vite selects the API base URL by mode, so source changes are not needed when switching environments:

```env
# .env.development
VITE_API_BASE_URL=http://127.0.0.1:5000

# .env.production (also set as a Render build environment variable)
VITE_API_BASE_URL=https://aasara-ai-hji1.onrender.com
```

All frontend API requests go through the shared client in `src/services/api.ts`. Keep secrets out of Vite variables; values prefixed with `VITE_` are included in the browser build.

## Setup & Run

```powershell
# 1. Open the frontend folder
cd "C:\Users\Pavan Teja\OneDrive\Desktop\matsya-aasara-frontend"

# 2. Install dependencies
npm install

# 3. Start the development server
npm run dev
```

Make sure your Flask backend is running in a separate terminal:

```powershell
cd "C:\Users\Pavan Teja\OneDrive\Desktop\matsya-aasara-backend"
python app.py
```

Open the local URL printed by Vite (default: `http://localhost:5173`).

## Available Scripts

- `npm run dev` — Start Vite dev server
- `npm run build` — Type-check and build for production
- `npm run typecheck` — Run TypeScript type checking only
- `npm run preview` — Preview the production build locally
