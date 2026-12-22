# AI Resume & ATS FastAPI Server

Headless **FastAPI** backend server (no frontend UI) designed for third-party integrations. It ingests **Job Descriptions (requirements)** and **Resumes** via REST API endpoints, extracts strictly-typed normalized JSON using NVIDIA's **Nemotron 3.5**, and performs privacy-aware **Applicant Tracking System (ATS)** matching, scoring, and candidate ranking.

---

## Features

- **Headless REST API (`app.py`)**: Pure JSON API server with OpenAPI schema at `/openapi.json` and interactive API reference at `/docs`.
- **Multi-Format Document Parsing**:
  - PDF (`pymupdf`, `pdfplumber`)
  - Word (`python-docx`)
  - Plain Text (`.txt`, `.md`) and raw pasted text
  - Scanned PDFs / Images (`pytesseract` or optional `paddleocr`)
- **Strict Type-Safe Schemas (`pydantic` v2)**: Guarantees consistent types (`float | None`, `int | None`, `bool`, `list[...]` never `null`, ISO `YYYY-MM` / `YYYY-MM-DD` dates, normalized enums).
- **Privacy-Aware Hybrid ATS Engine (`ATS/`)**:
  - **Blind Screening**: Redacts candidate PII (name, email, phone, URLs, IDs) via `GLiNER2PIIProvider` before scoring.
  - **Mandatory Gates & Rules**: Evaluates required skills (canonical taxonomy + aliases + RapidFuzz fallback), experience years, and education level.
  - **Semantic & Cross-Encoder Scoring**: Section-chunked dense retrieval (`nvidia/nemotron-3.5-embed-1b`) and reranking (`nvidia/nemotron-3.5-rerank-1b`).

---

## System Requirements

- **Python**: `3.11` or `3.12` (tested on Python `3.12.4`)
- **NVIDIA NIM API Key**: Required for Nemotron LLM extraction, embeddings, and reranking (`NVIDIA_API_KEY`)
- **Optional System Dependencies**:
  - **Tesseract OCR** (only needed if processing scanned PDFs or image resumes):
    - Windows: Install from UB Mannheim Tesseract releases and add to `PATH`
    - Linux (Ubuntu/Debian): `sudo apt-get install tesseract-ocr`
    - macOS: `brew install tesseract`
  - **AWS Credentials** (only needed if `DATA_SOURCE=dynamodb`)

---

## Installation & Setup

### 1. Create and Activate a Virtual Environment

**Windows (PowerShell):**
```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
```

**Linux / macOS:**
```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 2. Install Python Dependencies

```bash
pip install -r requirements.txt
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

Key variables in `.env`:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NVIDIA_API_KEY` | **Yes** | — | Your NVIDIA NIM API key (`nvapi-...`) |
| `NVIDIA_BASE_URL` | No | `https://integrate.api.nvidia.com/v1` | NVIDIA NIM OpenAI-compatible base URL |
| `NEMOTRON_MODEL` | No | `nvidia/nemotron-3.5-super-vl-120b-a12b` | Extraction LLM model |
| `NEMOTRON_EMBED_MODEL` | No | `nvidia/nemotron-3.5-embed-1b` | Dense embedding model for ATS |
| `NEMOTRON_RERANK_MODEL` | No | `nvidia/nemotron-3.5-rerank-1b` | Cross-encoder rerank model for ATS |
| `NEMOTRON_RERANK_URL` | No | `https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-1b/reranking` | Reranker endpoint URL |
| `DATA_SOURCE` | No | `local` | `local` or `dynamodb` |
| `OUTPUT_DIR` | No | `data/output` | Directory where extracted JSONs are saved |

---

## Running the FastAPI Server

Start the server using `uvicorn`:

```bash
uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```

For production (without `--reload`):

```bash
uvicorn app:app --host 0.0.0.0 --port 8000 --workers 2
```

Once running:
- **Service Info**: `http://localhost:8000/`
- **Health Check**: `http://localhost:8000/api/health`
- **OpenAPI JSON**: `http://localhost:8000/openapi.json`
- **Interactive Swagger UI**: `http://localhost:8000/docs`

---

## API Endpoints for Third-Party Integration

See [docs/API.md](docs/API.md) for full request/response schemas and error codes.

### 1. Health Check
`GET /api/health`

```bash
curl http://localhost:8000/api/health
```

### 2. One-Shot ATS Match (Job + Resume -> Extracted JSON + ATS Score)
`POST /api/ats/match` (`multipart/form-data`)

Send a job requirement (`job_file`, `job_text`, or existing `job_id`) and a resume (`resume_file`, `resume_text`, or existing `resume_id`) in a single call.

**Example with raw text:**
```bash
curl -X POST http://localhost:8000/api/ats/match \
  -F "job_text=Senior Python Backend Engineer. 4+ years FastAPI, PostgreSQL, Docker." \
  -F "resume_text=Jane Doe. 5 years Python, FastAPI, PostgreSQL, AWS, Docker." \
  -F "save_output=false"
```

**Example with uploaded files:**
```bash
curl -X POST http://localhost:8000/api/ats/match \
  -F "job_file=@data/jobs/sample_jd.txt" \
  -F "resume_file=@data/resumes/sample_resume.txt" \
  -F "save_output=true"
```

**Optional form fields:**
- `save_output` (`bool`, default `false`)
- `output_language` (`str`, default `"auto"`)
- `use_embeddings` (`bool`, default `true`)
- `use_reranker` (`bool`, default `true`)
- `blind_screening` (`bool`, default `true`)

### Application submission integration

The browser should upload the résumé to your authenticated application backend, not directly to this service. The backend then sends the file and the formatted job description to `POST /api/application/screen`. It returns the complete ATS breakdown and a small `application` object designed for direct persistence/UI display: score, accepted/rejected decision (75-point threshold), matched skills, missing skills, recommendations, and screening timestamp.

```bash
curl -X POST http://localhost:8000/api/application/screen \
  -F "resume_file=@candidate-resume.pdf" \
  -F "job_text=Go platform engineer with Kubernetes experience" \
  -F "candidate_id=cand_abc123" \
  -F "role_id=tmpl_123"
```

For the Define.ai Go API, copy [`docs/defineai-go.env.example`](docs/defineai-go.env.example) to that backend's environment and set `AI_ATS_URL` to the deployed FastAPI base URL. Proxy the candidate's stored résumé as `resume_file`, together with the formatted role text as `job_text`. Keep the session authentication and application persistence in Go; this FastAPI service intentionally remains a headless internal worker.

### 3. Extract Job Description Only
`POST /api/extract/job` (`multipart/form-data`)

```bash
curl -X POST http://localhost:8000/api/extract/job \
  -F "file=@data/jobs/sample_jd.txt" \
  -F "save_output=true"
```

### 4. Extract Resume Only (with Optional ATS Score vs Saved Job)
`POST /api/extract/resume` (`multipart/form-data`)

```bash
curl -X POST http://localhost:8000/api/extract/resume \
  -F "file=@data/resumes/sample_resume.txt" \
  -F "job_id=sample_jd" \
  -F "save_output=true"
```

### 5. Score Pre-Extracted JSON or Saved IDs
`POST /api/ats/score` (`application/json`)

Score using saved IDs:
```bash
curl -X POST http://localhost:8000/api/ats/score \
  -H "Content-Type: application/json" \
  -d '{
    "job_id": "sample_jd",
    "resume_id": "sample_resume",
    "use_embeddings": true,
    "use_reranker": true,
    "blind_screening": true
  }'
```

Or pass inline `job` (`JobDescriptionSchema`) and `resume` (`ResumeSchema`) JSON objects directly.

### 6. Batch Rank Multiple Candidates
`POST /api/ats/rank` (`application/json`)

Ranks specified `resume_ids` (or all saved resumes in `data/output/resumes/` if omitted) against a `job_id` or inline `job`:

```bash
curl -X POST http://localhost:8000/api/ats/rank \
  -H "Content-Type: application/json" \
  -d '{
    "job_id": "sample_jd",
    "save_result": true
  }'
```

### 7. List & Retrieve Extracted Records
- `GET /api/jobs` — List saved job descriptions
- `GET /api/jobs/{job_id}` — Get a saved job description JSON
- `GET /api/resumes` — List saved resumes
- `GET /api/resumes/{resume_id}` — Get a saved resume JSON

---

## CLI Utilities (Optional)

You can also run extraction and ATS ranking from the command line:

```bash
# Extract a local resume or job
python main.py resume --id sample_resume
python main.py job --id sample_jd

# Run ATS batch ranking for a job
python ATS/main.py --job-id sample_jd
```

---

## Running Tests

Run tests using `python -m pytest` (ensures the project root is on `PYTHONPATH`):

```bash
# Run API server tests
python -m pytest tests/test_web.py -v

# Run all core extraction & API tests
python -m pytest tests/ -v

# Run all ATS engine tests
python -m pytest ATS/tests/ -v
```
