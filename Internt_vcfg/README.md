# Interview AI server

Define.ai runs the candidate room. Its Go backend calls this Python service over HTTP. The service has no candidate UI.

## Start on Windows

From this folder, run the following in PowerShell. Keep the existing .env file. On a new installation, copy .env.example to .env and configure NVIDIA_API_KEY plus GROQ_API_KEY or NVIDIA Whisper credentials for voice transcription.

```powershell
Set-Location backend-python
# First installation only
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
# Each start
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

Alternatively run `docker compose up --build python-ai` from this folder. Keep the worker on a private interface. Its endpoints have no user authentication.

Use separate PowerShell terminals for the existing Define.ai services when they are stopped.

```powershell
Set-Location "$HOME\OneDrive\Desktop\defiine-ai\backend"
go run ./cmd/server
```

```powershell
Set-Location "$HOME\OneDrive\Desktop\defiine-ai\Frontend"
npm.cmd ci
npm.cmd run dev
```

The backend defaults to http://127.0.0.1:8001. Set INTERVIEW_AI_URL in the Define.ai backend environment to change it. GET /health reports configuration. It does not verify provider credentials.

## Candidate flow

A first-round application with an accepted ATS decision and score of at least 75 appears under Interviews. Scheduled invitations still work. Completed and terminated rounds cannot be restarted. Define.ai stores session state, transcripts, scored answers and review observations. The original Go WebSocket gateway is optional and uses a separate DynamoDB flow.

POST /ai/plan-interview generates the greeting. POST /ai/process-turn receives rubric questions, professional résumé fields, matched and missing skills, job details, full dialogue, answer text or base64 mono 16 kHz PCM16 and optional camera measurements. Define.ai requests Magpie audio for the current saved question through POST /api/interviews/{id}/speech/speak and /ai/tts. The default NVIDIA function is 877104f7-e885-42b9-8de8-f6e4c6303969. Set NVCF_MAGPIE_TTS_FN_ID or MAGPIE_VOICE_NAME to override it. Browser speech synthesis provides fallback. The auto-speak setting controls automatic playback. Listen replays a prompt and Interrupt stops it.

Hands-free mode is opt-in. Use headphones and a browser supporting AudioWorklet on localhost or HTTPS. Speech interrupts playback. During speech the browser sends three-second PCM chunks to POST /api/interviews/{id}/speech/transcribe and /ai/transcribe for draft captions. Slow requests can skip draft chunks. After 2.2 seconds of silence, Send now, or the three-minute limit, the complete recording goes to /respond for final transcription and scoring. Draft captions do not advance the interview. Hands-free mode can use additional transcription credits. Manual recording and text remain available.
 The worker may send submitted audio to Groq or NVIDIA for transcription and interview text to NVIDIA. Video stays in the browser. Camera estimates are noisy and require human review. They do not change technical scores. The existing worker uses template and lexical fallbacks if model calls fail.

## Offline verification

Start a separate worker from backend-python with NVIDIA_API_KEY and GROQ_API_KEY set to a single space in that terminal and use port 18061. In the Define.ai backend terminal run:

```powershell
$env:TEST_INTERVIEW_AI_URL="http://127.0.0.1:18061"
go test ./internal/store -run TestWorkerInterview -count=1
```
