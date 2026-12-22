# Define‑Ai v9

React/Vite frontend and Go backend, with the original uploaded v8 storage changes integrated into v9. The hosted dashboard preview uses isolated sample data. The full-stack application runs with the Go API and your AWS resources.

## Start the combined project on Windows

Install Go 1.24+, Node.js with npm and Python 3.12. Keep local credentials in `backend/.env`, `ai_resume_extractor/.env` and `Internt_vcfg/.env`. Configure DynamoDB and private S3 storage for live résumé uploads. Run from the repository root.

```powershell
.\start.ps1
```

The launcher installs missing dependencies, creates separate Python environments, reuses healthy listeners and writes logs in `.runtime/`. Open http://127.0.0.1:5173. The main Go API on 8080 calls the ATS service on 8000 and the interview service on 8001. The optional gateway in `Internt_vcfg/backend-go` runs separately if needed. Restart older service processes after changing their code.

Valid applications enter the private store before ATS processing. The worker uses a temporary private copy of the submitted PDF and the original role description. After three failed attempts both dashboards show “Scoring delayed”. Retries start at 15 seconds and double up to 15 minutes. An interrupted worker claim expires after six minutes. A completed accepted score of at least 75% is required to schedule or enter an interview. Use the same backend version for all writers to the AWS snapshot.

## Manual startup

For the full ATS test suite, install `ai_resume_extractor/requirements-test.txt` in its virtual environment. The extra packages run the offline ranking benchmark. Set `NEMOTRON_RERANK_TIMEOUT_SECONDS` in `ai_resume_extractor/.env` to adjust the 90-second reranker timeout. The Go client allows up to 300 seconds per ATS request.

1. In `backend`, copy `.env.example` to `.env`. Configure `AUTH_SECRET` and the SMTP fields for registration and password reset. Configure OAuth credentials only for the providers you enable.
2. In the same file, configure the AWS settings below. Start the API with Go 1.24 or later using `go run ./cmd/server`.
3. In `Frontend`, run `npm ci` and `npm run dev`. Vite forwards `/api` to `http://127.0.0.1:8080` by default. For production, build with `npm run build`. Serve the Go API behind the same origin or configure `VITE_API_BASE_URL` and the API's `CORS_ORIGIN`. Leave `VITE_APPROVED_PREVIEW` disabled for the real application.

## Data layout

| Resource | Key or location | Stored data |
| --- | --- | --- |
| `DYNAMODB_USERS_TABLE` (default `defineai_users`) | `USER#<id>`, with `ACCOUNT` and `PROFILE` sort keys | Candidate account fields, profile details, and object metadata |
| `DYNAMODB_COMPANIES_TABLE` (default `defineai_companies`) | `COMPANY#<id>`, with `ACCOUNT` and `PROFILE` sort keys | Recruiter account fields, company information, and logo metadata |
| `DYNAMODB_TABLE` | `SNAPSHOT` / `v1` | The existing application state and authentication snapshot |
| Private S3 bucket | `candidate-logos/`, `company-logos/`, `resumes/`, and `resumes-json/` | Photos, logos, résumé PDFs, and structured résumé copies |

DynamoDB tables use string partition and sort keys named `pk` and `sk`. Profile items keep the serialized profile payload and separately typed metadata including role, completion, timestamps, and S3 object references. Keep the existing snapshot table configured in `DYNAMODB_TABLE` when upgrading. An older `PROFILE#<id>` profile can be read from that table and subsequently saved under the v8 role-specific key. Legacy S3 object keys remain readable. No data has been copied between your AWS accounts or tables.

Set `DISABLE_DYNAMODB=false`, `AWS_REGION`, `AWS_S3_BUCKET`, and authorized AWS credentials. Keep the bucket private. Allow DynamoDB item reads/writes and batch writes on the configured tables, and S3 reads/writes/deletes for the four object prefixes above plus `profiles/` if legacy objects exist. The frontend uses authenticated Go endpoints and requires no AWS credentials. Candidate-only `GET/PUT /api/profile/resume-json` accepts a structured résumé document independently of the PDF upload.

The account records are projections of the existing single-writer snapshot. The snapshot still uses one DynamoDB item, so it remains subject to that item's size limit. Account projections use a separate batch write with bounded retries. This integration does not replace the snapshot store with a transactional per-entity architecture.

## Verify

- Frontend: `npm run test` and `npm run build`
- Backend: `go test ./...`
- A separate demo build is available through `npm run build:preview`. It uses sample accounts. For a live AWS check, use staging resources and confirm profile metadata and object references after restarting the Go service.

## Career profiles and recruiter access

Candidate Settings saves the optional headline, location, introduction, work experience and certifications in the existing profile record. Work experience and certifications are separate sections. Candidates can turn on career profile sharing in Basic information.

The authenticated recruiter career-profile endpoint checks ownership of the actual application and the candidate’s current sharing choice. The response includes professional history and an education summary, and excludes birth date, street address, document keys, and file contents. Recruiter accounts that own no application cannot read a career profile by knowing its ID. New jobs and applications record ownership on the server. Legacy applications with no verified ownership continue to display existing scorecards, with no career-profile access until ownership is migrated from a trusted source.
