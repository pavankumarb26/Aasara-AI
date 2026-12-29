# Aasara AI — Setup & Run Instructions

## Prerequisites
- Python 3.11+
- Node.js 20+ and npm
- Environment variables in `matsya-aasara-backend/.env`:
  - `SARVAM_API_KEY` (required for Telugu/English/Tenglish STT & TTS)
  - `GEMINI_API_KEY` and/or `GROQ_API_KEY` (for LLM orchestration; deterministic fallback works even if quota is exhausted)
  - `AI_PROVIDER=auto` (optional: `auto`, `gemini`, or `groq`)

## 1. Start the Backend
```powershell
cd "c:\Users\Pavan Teja\OneDrive\Desktop\matsya-aasara\matsya-aasara-backend"
pip install -r requirements.txt
python app.py
```
Backend runs at `http://127.0.0.1:5000`.

## 2. Start the Frontend
```powershell
cd "c:\Users\Pavan Teja\OneDrive\Desktop\matsya-aasara\matsya-aasara-frontend"
npm install
npm run dev
```
Frontend runs at `http://localhost:5173`.

## 3. Run Automated Verification
```powershell
cd "c:\Users\Pavan Teja\OneDrive\Desktop\matsya-aasara\matsya-aasara-backend"
python test_aasara_suite.py
```
```powershell
cd "c:\Users\Pavan Teja\OneDrive\Desktop\matsya-aasara\matsya-aasara-frontend"
npm run build
```
