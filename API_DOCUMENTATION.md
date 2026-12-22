# Define.ai and FastAPI ATS API reference

## Service boundary

The browser calls the Define.ai Go API. The Go API authenticates the user, then
proxies résumé extraction and ATS matching to the separately deployed FastAPI
ATS service. The FastAPI API key stays on the Go server and is never sent to a
browser.

```
Browser → Define.ai Go API → Headless FastAPI ATS API
          Bearer token          normal HTTP endpoint
```

## Configuration

Add the following values to `backend/.env` before starting the Go server:

```dotenv
AI_ATS_URL=http://127.0.0.1:8000
```

`AI_ATS_URL` is the FastAPI service base URL, without an endpoint suffix. The
ATS service uses normal unauthenticated HTTP endpoints; no API-key configuration
or headers are required.

## Define.ai application API

Base URL: `http://127.0.0.1:8080`

All workbench and application endpoints require an authenticated Define.ai session:

```http
Authorization: Bearer <defineai-session-token>
```

### Automatic ATS screening on job application

`POST /api/candidate/applications`

Requires a `candidate` session token. Content type: `application/json`.

```json
{
  "roleId": "tmpl_123"
}
```

When `AI_ATS_URL` is configured, the Go backend automatically screens new applications against the Python ATS service before saving the application:

1. Checks if the candidate already applied to `roleId` (if so, returns `200 OK` with the existing application without re-running ATS).
2. Verifies the job posting is `active` and formats its `InterviewTemplate` fields (`RoleTitle`, `Department`, `Seniority`, `Location`, `EmploymentType`, `WorkMode`, `ExperienceRequired`, `Education`, `RequiredSkills`, `PreferredSkills`, `Description`, `Responsibilities`, `Requirements`) into `job_text` (up to 12,000 characters).
3. Reads the candidate's uploaded profile résumé (uploaded via `PUT /api/profile/files/resume`) and sends `resume_file` + `job_text` as `multipart/form-data` to `POST {AI_ATS_URL}/api/ats/match`.
4. Applies the **75-point interview acceptance threshold** to `ats_score.overall_score`:
   - `>= 75`: sets `status` to `"Shortlisted"` and `atsDecision` to `"accepted"` (candidate is accepted for interview scheduling).
   - `< 75`: sets `status` to `"Rejected"` and `atsDecision` to `"rejected"` (candidate cannot be scheduled for an interview).
5. Persists the ATS fields (`atsScore`, `atsDecision`, `atsMatchedSkills`, `atsMissingSkills`, `atsRecommendations`, `atsScreenedAt`) and sends an application status email notification.

If `AI_ATS_URL` is not configured, the application is saved with `status: "New"` without ATS screening.

Example `201 Created` response (accepted for interview):

```json
{
  "candidate": {
    "id": "cand_abc123",
    "name": "Asha Patel",
    "email": "asha@example.com",
    "roleId": "tmpl_123",
    "roleTitle": "Go Backend Engineer",
    "appliedAt": "2026-12-17T13:00:00Z",
    "status": "Shortlisted",
    "overallScore": 0,
    "atsScore": 82.4,
    "atsDecision": "accepted",
    "atsMatchedSkills": ["Go", "REST"],
    "atsMissingSkills": ["Kubernetes"],
    "atsScreenedAt": "2026-12-17T13:00:00Z",
    "summary": "ATS screening passed. Accepted for interview."
  },
  "emailDelivery": "sent"
}
```

Application ATS error responses:

| HTTP | Error code | Cause |
| --- | --- | --- |
| 400 | `missing_resume` | Candidate has not uploaded a profile résumé yet (`PUT /api/profile/files/resume`). |
| 400 | `invalid_application` | Missing or invalid `roleId`. |
| 404 | `role_not_available` | Job posting does not exist or is not active. |
| 502 | `analysis_unavailable` | FastAPI ATS service failed or returned an invalid score. |
| 503 | `service_not_configured` | `AI_ATS_URL` is missing or invalid. |

### Extract a résumé

`POST /api/workbench/extract`

Content type: `multipart/form-data`

| Field | Required | Description |
| --- | --- | --- |
| `file` | No for a candidate with an uploaded profile résumé; otherwise yes | PDF, DOCX, TXT, MD, or an image, maximum 10 MB. |

Example:

```bash
curl -X POST http://127.0.0.1:8080/api/workbench/extract \
  -H "Authorization: Bearer $DEFINEAI_TOKEN" \
  -F "file=@candidate-resume.pdf"
```

Successful response:

```json
{
  "name": "Asha Patel",
  "summary": "Backend engineer with distributed-systems experience.",
  "skills": ["Go", "PostgreSQL", "Kubernetes"],
  "education": ["B.Tech, Computer Science"],
  "experience": ["Senior Backend Engineer, Example Ltd."]
}
```

### Match a résumé to a job

`POST /api/workbench/ats`

Content type: `multipart/form-data`

| Field | Required | Description |
| --- | --- | --- |
| `file` | No for a candidate with an uploaded profile résumé; otherwise yes | Supported résumé file, maximum 10 MB. |
| `description` | Yes | Job description, maximum 12,000 characters. |

Example:

```bash
curl -X POST http://127.0.0.1:8080/api/workbench/ats \
  -H "Authorization: Bearer $DEFINEAI_TOKEN" \
  -F "file=@candidate-resume.docx" \
  -F "description=We need a Go platform engineer with Kubernetes experience."
```

Successful response:

```json
{
  "name": "Asha Patel",
  "summary": "Backend engineer with distributed-systems experience.",
  "skills": ["Go", "PostgreSQL", "Kubernetes"],
  "score": 82.4,
  "matchedSkills": ["Go", "Kubernetes"],
  "missingSkills": ["Terraform"]
}
```

The Go API normalizes FastAPI's extraction `data`, matching `resume_data`, and
`ats_score.overall_score` fields into this existing application response.

### Proxy errors

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `missing_file`, `invalid_file`, `invalid_description` | The submitted input is invalid. |
| 401 | `unauthorized` | A valid Define.ai bearer token is required. |
| 502 | `analysis_unavailable` | The FastAPI service did not return a valid successful response. |
| 503 | `service_not_configured` | `AI_ATS_URL` is missing or invalid. |

## Headless FastAPI ATS API

Base URL example: `http://127.0.0.1:8000`

This is the contract for the separate FastAPI service. It is intended for direct
third-party server-to-server use and does not require an API key.

### Discovery and health

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | JSON service descriptor with documentation links. |
| GET | `/api/health` | Server, model, and datasource health information. |
| GET | `/docs` | Swagger UI. |
| GET | `/openapi.json` | OpenAPI document. |

### Extract structured documents

| Method | Path | Content type | Inputs |
| --- | --- | --- | --- |
| POST | `/api/extract/job` | `multipart/form-data` | `file` or `raw_text`; optional `save_output`, `output_language`, `job_id`. |
| POST | `/api/extract/resume` | `multipart/form-data` | `file` or `raw_text`; optional `save_output`, `output_language`, `resume_id`, `job_id`. |

`file` supports PDF, DOCX, TXT, MD, and image inputs. The response envelope
contains the service's strict schema in `data`, together with `status`, `kind`,
and `saved_path`. Resume extraction can also return `ats_score` when `job_id`
is supplied.

```bash
curl -X POST http://127.0.0.1:8000/api/extract/resume \
  -F "file=@candidate-resume.pdf" \
  -F "save_output=true"
```

### One-shot matching

`POST /api/ats/match`

Content type: `multipart/form-data`

Provide exactly one job source: `job_file`, `job_text`, or `job_id`; and exactly
one résumé source: `resume_file`, `resume_text`, or `resume_id`.

Optional controls: `save_output=false`, `output_language=auto`,
`use_embeddings=true`, `use_reranker=true`, and `blind_screening=true`.

```bash
curl -X POST http://127.0.0.1:8000/api/ats/match \
  -F "job_text=Go platform engineer with Kubernetes experience" \
  -F "resume_file=@candidate-resume.pdf" \
  -F "blind_screening=true"
```

Response shape:

```json
{
  "status": "success",
  "job_id": "job_123",
  "resume_id": "resume_456",
  "blind_screening_applied": true,
  "ats_score": {
    "overall_score": 82.4,
    "decision": "shortlist"
  },
  "job_data": {},
  "resume_data": {}
}
```

### Score already-extracted JSON

`POST /api/ats/score`

Content type: `application/json`

Supply `job_id` and `resume_id`, inline strict schemas as `job` and `resume`,
or a combination of IDs and inline schemas. This endpoint does not repeat file
or LLM extraction.

```json
{
  "job_id": "job_123",
  "resume_id": "resume_456",
  "use_embeddings": true,
  "use_reranker": true,
  "blind_screening": true
}
```

### Rank candidates for a job

`POST /api/ats/rank`

Content type: `application/json`

```json
{
  "job_id": "job_123",
  "resume_ids": ["resume_456", "resume_789"],
  "save_result": true,
  "use_embeddings": true,
  "use_reranker": true
}
```

If `resume_ids` is omitted, the service ranks all saved résumés. The response
contains `job_id`, `job_title`, `total_candidates`, and
`ranked_candidates` ordered by ATS score.

### Read saved extraction outputs

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/jobs` | List saved extracted jobs. |
| GET | `/api/jobs/{job_id}` | Fetch one extracted job. |
| GET | `/api/resumes` | List saved extracted résumés. |
| GET | `/api/resumes/{resume_id}` | Fetch one extracted résumé. |

## Operational guidance

Use `/api/ats/match` only when a file/raw document still needs extraction. For
repeat scoring or bulk ranking, save the extraction result once and use
`/api/ats/score` or `/api/ats/rank` with IDs. This avoids repeating LLM/OCR
work and is the appropriate large-scale integration path.
