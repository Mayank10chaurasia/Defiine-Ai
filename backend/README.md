# Define.ai Go backend — account profiles and private uploads

Based on the Go backend from the supplied Defiine-Ai-main.zip. Existing auth, OAuth, interview engine, recruiter routes, store snapshot, and CA-bundle handling are retained. No live credentials, session database, or uploaded files are included.

## Structure

- cmd/server/main.go — configuration, dependency wiring, HTTP lifecycle
- internal/auth — existing authentication/password hashing/token implementation
- internal/adaptive — existing interview engine
- internal/models — shared models and new account profile/academic/file metadata
- internal/httpapi — existing HTTP handlers and new profile/password-reset handlers
- internal/store — existing store, DynamoDB snapshots, per-account DynamoDB profile metadata, reset-token persistence
- internal/profile — validation, role-specific profile service, repository and replaceable blob-storage interfaces, private S3 adapter and metadata-only development fallback
- internal/mailer — optional TLS SMTP reset-mail delivery

## Storage

The original backend writes a complete state JSON snapshot to the configured DATA_FILE (default data/store.json) and, when DynamoDB is enabled, to the single SNAPSHOT / v1 item. It did not contain any binary upload capability.

The new profile service stores profile metadata separately: in DynamoDB using pk PROFILE#<user-id> and sk ROLE#<role>, or in atomic, private per-account JSON files under PROFILE_STORAGE_DIR/metadata when DynamoDB is disabled. The authenticated account ID and role determine ownership. Existing snapshots are not migrated or replaced. Candidate addresses and birth dates are optional and accessible only via the authenticated owner's profile API.

Company logos, candidate photos and resume PDFs live in a private AWS S3 bucket, under `profiles/<random-128-bit-key>`. Validated uploads go through the authenticated Go API to S3, with AES256 server-side encryption. DynamoDB retains metadata only (filename, MIME type, size, timestamp and internal object key). Replacing or deleting a file removes the old object on a best-effort basis. No permanent local binary fallback exists. With AWS_S3_BUCKET unset, the server can start but file operations are disabled; when it is set, DynamoDB profile persistence is required.

### Configure S3
- Create a general-purpose S3 bucket in AWS_REGION, enable Block Public Access and default encryption (SSE-S3), and set AWS_S3_BUCKET to its name.
- Keep the AWS credentials on the backend only. The backend principal needs `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` restricted to `arn:aws:s3:::YOUR_BUCKET/profiles/*`, along with existing DynamoDB access. No public bucket policy or ACL is needed.
- Authenticated file responses are proxied through Go; alternatively the owner may request a five-minute signed download URL. Treat signed URLs as temporary bearer credentials. No S3 CORS setting is needed for the existing proxy upload/download UI.
- Existing disk uploads are not automatically migrated or deleted. To migrate, stop writes, back up and migrate profile metadata into DynamoDB if necessary, copy each original 32-character hexadecimal object key from the old files directory into the bucket at `profiles/<same-key>`, test authenticated downloads, then retire the old copy according to your retention policy. Never enable public access.
- Configure retention, orphan-object reconciliation, encryption policy, malware scanning and monitoring before public production. Signature/dimension validation is not malware scanning. S3 and IAM resources must be created in your own AWS account; this source package does not provision them.

## New API routes

All profile routes require a valid bearer session regardless of STRICT_AUTH.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | /api/profile | Own role-specific profile |
| PUT | /api/profile | Candidate fields and completion state; company setup marks completed once logo exists |
| PUT | /api/profile/files/{kind} | Multipart file field; kind logo (recruiter), resume or photo (candidate) |
| GET | /api/profile/files/{kind} | Private file response |
| GET | /api/profile/files/{kind}/url | Owner-authorized five-minute signed download URL |
| DELETE | /api/profile/files/{kind} | Remove current file, mark setup incomplete |
| POST | /api/auth/password-reset/request | Request 30-minute single-use email link |
| POST | /api/auth/password-reset/confirm | Consume token and revoke previous sessions |

File constraints: logo PNG/JPEG up to 2 MiB and 4096 x 4096 pixels; resume PDF up to 10 MiB. Metadata is returned without the internal blob key. Marks support percentage, 10-point and 4-point CGPA; semesters 1–12 can be added separately. Password reset is available for password sign-in accounts, not OAuth-only accounts. A SHA-256 token hash is persisted, the plain token goes only to the configured mail transport, and the confirmation invalidates tokens and sessions. SMTP must be configured (STARTTLS or TLS); it is not enabled by default. Request responses are generic to avoid exposing account existence. Use a trusted deployment CORS origin and rate limiting at the reverse proxy.

## Run and verify

Go 1.24+ is required by the supplied backend. Copy .env.example to .env, set your own permitted credentials and CORS origin, and configure DynamoDB plus S3 for file uploads. For metadata-only development, leave AWS_S3_BUCKET blank and set DISABLE_DYNAMODB=true. Configure the existing AWS table and allow access to the per-user PROFILE keys. Configure PUBLIC_APP_URL and SMTP settings before testing password-reset delivery.

```sh
go mod download
gofmt -w cmd internal
go test ./...
go run ./cmd/server
```

The matching frontend uses VITE_API_BASE_URL to target this service; build without VITE_APPROVED_PREVIEW for real connections. The hosted visual preview intentionally uses sample data and never uploads or sends email. Go test execution must be performed in a Go-enabled environment; this source change was not compiled in the preview workspace because no Go toolchain was available.

## Account verification and AI workbench integration

New native email registrations require SMTP verification in the server entrypoint.
Both OTP and link are hashed, single-use and expire two hours after signup.
Existing accounts are intentionally valid for migration compatibility; OAuth is
handled by its existing callbacks. The waiting browser polls authenticated
/api/auth/me and checks on cross-tab signals; a separate link tab tries to close
after four seconds (browser-created tabs may require manual close).
Production configuration requires SMTP and a real HTTPS PUBLIC_APP_URL.

The standalone resume extraction, ATS matching and interview practice-agent tools
are removed from both workspace menus. Their adapter source is retained for a future
separate integration. `/api/workbench/{kind}` is registered only for authenticated
application users and proxies to the headless FastAPI service; it never exposes
the ATS service or its API key to a browser.

Set these values in `backend/.env` to enable it:

```dotenv
# Base URL of the headless FastAPI ATS/extraction server (no endpoint suffix).
AI_ATS_URL=http://127.0.0.1:8000
# Maximum time for resume/JD extraction plus ATS scoring.
AI_ATS_TIMEOUT_SECONDS=300
# Optional, separate interview-agent endpoint.
INTERVIEW_AGENT_URL=
```

The adapter sends `POST /api/workbench/extract` to FastAPI's
`POST /api/extract/resume`, and `POST /api/workbench/ats` to
`POST /api/ats/match`. The FastAPI endpoints are normal unauthenticated service
endpoints; the Go adapter forwards only the uploaded resume and job text, applies
the configurable `AI_ATS_TIMEOUT_SECONDS` upstream timeout, and rejects non-JSON, oversized, redirect, or
invalid-score responses. The extractor must implement the endpoint contract in the project
plan (including `resume_data` and `ats_score.overall_score`). The normal private
resume upload, applications, interview scheduling and the existing interview room
are retained. The Support form uses the existing `POST /api/contact` endpoint
to persist requests; no support notification email is automatically sent.

### Scaling plan (not provisioned)
The legacy snapshot store is still single-instance: do not deploy independent
writers to it. Migrate users, sessions, applications and interviews to individual
DynamoDB items with conditional writes and tenant keys; use the included S3 adapter for private objects.
Redis is useful for shared rate limiting, short-lived cache and event fan-out.
Durable records and verification truth must stay in the database. Use durable
queues/streams with idempotent workers for resume/ATS processing, and authenticated
WebSocket connections for streaming interview audio/transcript only when the actual
agent protocol is provided. Reconcile durable state on reconnect.

### Application and interview scheduling contract

The candidate application flow now uses `GET /api/candidate/applications` and `POST /api/candidate/applications` (`{"roleId":"..."}`). An authenticated candidate is identified by the server's session, not by client-supplied email. Repeat applications are idempotent. The candidate response omits recruiter notes and rubric evidence. Recruiters can schedule an in-app video interview via `PUT /api/recruiter/candidates/{id}/schedule` (`{"startsAt":"2026-12-09T10:00:00Z","durationMinutes":35}`). Dates are stored in UTC. The completed interview updates the original application rather than adding a second record. Interview invitation email is not sent by this endpoint; the candidate sees the schedule in their account. The separate AI workbench services are not enabled in this release.

`photo` is now an optional candidate profile file, with the same private PNG/JPEG and 2 MiB limits as company logos. `PUT /api/profile/files/photo`, `GET /api/profile/files/photo`, and `DELETE /api/profile/files/photo` require the owner session. Removing the photo does not invalidate completed onboarding. `resume` accepts PDF up to 10 MiB. All actual binary files use private S3; metadata uses DynamoDB when S3 is configured. The recruitment snapshot store currently represents a single hiring workspace; before a public multi-company deployment, migrate records to tenant-specific ownership, authorize every recruiter query and mutation by tenant, and add database conditional writes and deployment-level safeguards for the private S3 bucket. Do not deploy this single-workspace storage model as a multi-tenant public service. The dashboard preview uses browser-local shared sample data, not a live Go process.
