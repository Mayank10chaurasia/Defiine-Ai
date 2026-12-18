# Define‑Ai v9

React/Vite frontend and Go backend, with the original uploaded v8 storage changes integrated into v9. The hosted dashboard preview uses isolated sample data. The full-stack application runs with the Go API and your AWS resources.

## Run the full-stack application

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
