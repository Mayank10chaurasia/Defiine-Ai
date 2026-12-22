# AI Resume & ATS FastAPI Server — API Documentation

Base URL (local): `http://localhost:8000`

Interactive OpenAPI docs (when the server is running):
- **Swagger UI**: `GET /docs`
- **ReDoc**: `GET /redoc`
- **OpenAPI JSON**: `GET /openapi.json`

---

## 1. Service & Health Endpoints

### `GET /`
Returns basic server metadata.

**Response (`200 OK`):**
```json
{
  "service": "AI Resume & ATS FastAPI Server",
  "version": "2.0.0",
  "status": "ok",
  "health": "/api/health",
  "docs": "/docs",
  "openapi": "/openapi.json"
}
```

---

### `GET /api/health`
Returns server health status and active NVIDIA NIM model configuration.

**Response (`200 OK`):**
```json
{
  "status": "ok",
  "model": "nvidia/nemotron-3.5-super-vl-120b-a12b",
  "embed_model": "nvidia/nemotron-3.5-embed-1b",
  "rerank_model": "nvidia/nemotron-3.5-rerank-1b",
  "data_source": "local"
}
```

---

## 2. Document Extraction Endpoints

### `POST /api/extract/job`
Extracts a strictly-typed `JobDescriptionSchema` from an uploaded file (`.pdf`, `.docx`, `.txt`, `.md`, or image) or raw text.

- **Content-Type**: `multipart/form-data`
- **Form Fields**:
  | Field | Type | Required | Default | Description |
  | --- | --- | --- | --- | --- |
  | `file` | File | No* | `null` | Job description document file |
  | `raw_text` | String | No* | `null` | Raw job description text (*provide `file` or `raw_text`) |
  | `save_output` | Boolean | No | `true` | Save extracted JSON to `data/output/jobs/` |
  | `output_language` | String | No | `"auto"` | Output language (`"auto"`, `"en"`, etc.) |
  | `job_id` | String | No | `null` | Custom ID for the saved job JSON |

**Example (`curl`):**
```bash
curl -X POST http://localhost:8000/api/extract/job \
  -F "file=@data/jobs/sample_jd.txt" \
  -F "save_output=true"
```

**Response (`200 OK`):**
```json
{
  "status": "success",
  "kind": "job",
  "saved_path": "data/output/jobs/sample_jd.json",
  "data": {
    "job_id": "sample_jd",
    "job_title": "Senior Python Engineer",
    "required_skills": [],
    "preferred_skills": []
  }
}
```

---

### `POST /api/extract/resume`
Extracts a strictly-typed `ResumeSchema` from an uploaded file or raw text. Optionally scores the resume against a saved job if `job_id` is supplied.

- **Content-Type**: `multipart/form-data`
- **Form Fields**:
  | Field | Type | Required | Default | Description |
  | --- | --- | --- | --- | --- |
  | `file` | File | No* | `null` | Resume document file |
  | `raw_text` | String | No* | `null` | Raw resume text (*provide `file` or `raw_text`) |
  | `save_output` | Boolean | No | `true` | Save extracted JSON to `data/output/resumes/` |
  | `output_language` | String | No | `"auto"` | Output language |
  | `resume_id` | String | No | `null` | Custom ID for the saved resume JSON |
  | `job_id` | String | No | `null` | Optional saved `job_id` to immediately run ATS scoring |

**Example (`curl`):**
```bash
curl -X POST http://localhost:8000/api/extract/resume \
  -F "file=@data/resumes/sample_resume.txt" \
  -F "job_id=sample_jd" \
  -F "save_output=true"
```

**Response (`200 OK`):**
```json
{
  "status": "success",
  "kind": "resume",
  "saved_path": "data/output/resumes/sample_resume.json",
  "data": {
    "resume_id": "sample_resume",
    "full_name": "Jane Doe",
    "skills": []
  },
  "ats_score": {
    "overall_score": 82.4,
    "decision": "shortlist"
  },
  "scored_job_id": "sample_jd",
  "scored_job_title": "Senior Python Engineer",
  "ats_error": null
}
```

---

## 3. ATS Matching, Scoring & Ranking Endpoints

### `POST /api/application/screen`
Application-backend integration endpoint. Send the candidate's uploaded résumé and the role description in the same request. The endpoint extracts both documents, runs privacy-aware ATS scoring, and returns a UI-ready `application` summary.

This endpoint is intentionally unauthenticated because it is for server-to-server use. Put it behind the authenticated application backend; do not call it from a browser.

- **Content-Type**: `multipart/form-data`
- Required: `resume_file`, `job_text`
- Optional: `candidate_id`, `role_id`, `save_output`, `output_language`, `use_embeddings`, `use_reranker`, `blind_screening`

```bash
curl -X POST http://localhost:8000/api/application/screen \
  -F "resume_file=@candidate-resume.pdf" \
  -F "job_text=Go platform engineer with Kubernetes experience" \
  -F "candidate_id=cand_abc123" \
  -F "role_id=tmpl_123"
```

The response includes `application.ats.score`, `application.ats.decision` (`accepted` at 75 or above), `matched_skills`, `missing_skills`, `recommendations`, and `screened_at`, in addition to the full `ats_score` breakdown.

### `POST /api/ats/match`
**One-shot third-party endpoint.** Accepts both a job requirement and a resume (via uploaded files, raw text, or saved IDs), extracts structured JSON if needed, applies GLiNER PII blind-screening redaction, and computes the full ATS score breakdown.

- **Content-Type**: `multipart/form-data`
- **Form Fields**:
  | Field | Type | Required | Default | Description |
  | --- | --- | --- | --- | --- |
  | `job_file` | File | No* | `null` | Job description file |
  | `job_text` | String | No* | `null` | Raw job description text |
  | `job_id` | String | No* | `null` | Existing saved `job_id` (*provide exactly one of `job_file`, `job_text`, or `job_id`) |
  | `resume_file` | File | No** | `null` | Resume file |
  | `resume_text` | String | No** | `null` | Raw resume text |
  | `resume_id` | String | No** | `null` | Existing saved `resume_id` (**provide exactly one of `resume_file`, `resume_text`, or `resume_id`) |
  | `save_output` | Boolean | No | `false` | Save extracted job/resume JSONs to `data/output/` |
  | `output_language` | String | No | `"auto"` | Output language |
  | `use_embeddings` | Boolean | No | `true` | Enable `nemotron-3.5-embed-1b` semantic similarity |
  | `use_reranker` | Boolean | No | `true` | Enable `nemotron-3.5-rerank-1b` cross-encoder reranking |
  | `blind_screening` | Boolean | No | `true` | Redact candidate PII before scoring |

**Example (`curl` with raw text):**
```bash
curl -X POST http://localhost:8000/api/ats/match \
  -F "job_text=Senior Python Backend Engineer. 4+ years FastAPI, PostgreSQL, Docker." \
  -F "resume_text=Jane Doe. 5 years Python, FastAPI, PostgreSQL, AWS, Docker." \
  -F "save_output=false"
```

**Example (`curl` with files):**
```bash
curl -X POST http://localhost:8000/api/ats/match \
  -F "job_file=@data/jobs/sample_jd.txt" \
  -F "resume_file=@data/resumes/sample_resume.txt"
```

**Response (`200 OK`):**
```json
{
  "status": "success",
  "job_id": "pasted_job",
  "resume_id": "pasted_resume",
  "job_saved_path": null,
  "resume_saved_path": null,
  "blind_screening_applied": true,
  "ats_score": {
    "overall_score": 82.4,
    "decision": "shortlist",
    "needs_human_review": false,
    "mandatory_gate_passed": true,
    "gate_flags": [],
    "shortlist_threshold": 75.0,
    "review_threshold": 65.0,
    "thresholds_calibrated": false,
    "skill_score": 90.0,
    "required_skill_coverage": 0.9,
    "preferred_skill_coverage": 0.5,
    "experience_detail": {
      "candidate_years": 5.0,
      "required_min_years": 4.0,
      "required_max_years": null,
      "freshers_accepted": null,
      "meets_minimum": true,
      "score": 100.0
    },
    "education_detail": {
      "required_level": null,
      "candidate_highest_level": null,
      "meets_mandatory_education": true,
      "score": 100.0
    },
    "semantic_similarity_score": 78.5,
    "rerank_score": 81.2,
    "matched_required_skills": [],
    "missing_required_skills": [],
    "matched_preferred_skills": [],
    "pii_redacted_fields_count": 1
  },
  "job_data": {},
  "resume_data": {}
}
```

---

### `POST /api/ats/score`
Scores an already-extracted `ResumeSchema` against a `JobDescriptionSchema` (inline JSON or saved IDs) without re-running LLM extraction.

- **Content-Type**: `application/json`
- **Request Body**:
  ```json
  {
    "job_id": "sample_jd",
    "resume_id": "sample_resume",
    "use_embeddings": true,
    "use_reranker": true,
    "blind_screening": true
  }
  ```
  *(You may pass `"job": { ...JobDescriptionSchema... }` and/or `"resume": { ...ResumeSchema... }` inline instead of IDs.)*

**Response (`200 OK`):**
```json
{
  "status": "success",
  "job_id": "sample_jd",
  "resume_id": "sample_resume",
  "blind_screening_applied": true,
  "ats_score": {
    "overall_score": 82.4,
    "decision": "shortlist"
  }
}
```

---

### `POST /api/ats/rank`
Batch-ranks multiple saved resumes against a job description and returns candidates sorted by `overall_score` descending.

- **Content-Type**: `application/json`
- **Request Body**:
  ```json
  {
    "job_id": "sample_jd",
    "resume_ids": ["resume_1", "resume_2"],
    "save_result": true,
    "use_embeddings": true,
    "use_reranker": true,
    "blind_screening": true
  }
  ```
  - Pass `"job": { ...JobDescriptionSchema... }` instead of `"job_id"` if using an inline job.
  - Omit `"resume_ids"` to rank all saved resumes in `data/output/resumes/`.

**Response (`200 OK`):**
```json
{
  "status": "success",
  "saved_path": "ATS/output/ats_ranking_sample_jd.json",
  "result": {
    "job_id": "sample_jd",
    "job_title": "Senior Python Engineer",
    "total_candidates": 2,
    "ranked_candidates": [
      {
        "rank": 1,
        "resume_id": "resume_1",
        "job_id": "sample_jd",
        "blind_screening_applied": true,
        "breakdown": {}
      }
    ]
  }
}
```

---

## 4. Saved Resource Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/jobs` | List all saved jobs (`job_id`, `job_title`, `company_name`) |
| `GET` | `/api/jobs/{job_id}` | Fetch a saved `JobDescriptionSchema` JSON by ID |
| `GET` | `/api/resumes` | List all saved resumes (`resume_id`, `full_name`) |
| `GET` | `/api/resumes/{resume_id}` | Fetch a saved `ResumeSchema` JSON by ID |

---

## 5. Error Responses

| Status Code | Cause |
| --- | --- |
| `400 Bad Request` | Missing required file/text/ID, empty uploaded file, or unsupported file format |
| `404 Not Found` | Requested `job_id`, `resume_id`, or candidate pool not found |
| `422 Unprocessable Entity` | Request payload failed Pydantic schema validation |
| `500 Internal Server Error` | Extraction or NVIDIA NIM API call failed |
