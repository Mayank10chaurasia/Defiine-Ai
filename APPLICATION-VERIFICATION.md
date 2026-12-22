# Define-Ai application handoff

## Ownership
Application frontend, Go APIs, storage integration, authentication, recruitment workflows and UI/UX are the scope of this development branch. AI/ATS internals, scoring, adaptive prompts, model connections, bot implementation, voice processing and recording/media service belong to the other team. Do not merge without owner approval.

## Automated checks
The development workflow runs Go tests, vet and compilation; frontend unit tests and production build; and a separate Playwright application smoke suite at desktop and mobile sizes. Browser fixtures use fresh temporary local storage and explicitly disable AWS and external OAuth. The new smoke suite is separate from legacy design-era E2E assertions; those are not asserted to pass.

## Required live acceptance checks
Before production or merge approval, run the application in a controlled environment with authorized test credentials and non-production DynamoDB/S3 resources. Confirm:
- registration, OTP/link verification, expiry, password reset and login persistence;
- Google/GitHub callbacks using registered URLs, GitHub connection from Settings, role and identity preservation;
- S3 image, photo, cover and resume upload, read, replacement and removal; access denial for unrelated users;
- applicant and recruiter workflow, scheduling and archived rounds; session pause/resume/termination; private data separation;
- application and scheduling email delivery and reminder behavior with the configured SMTP service;
- rendered desktop/mobile comparison against all approved design references.

The optional HR tile is a design preview, not remote video. Live participation remains disabled until the separate media service is supplied. Browser smoke tests do not certify live cloud, real email delivery, OAuth provider behavior or full visual parity.

Do not place secrets, live data files or credentials in the repository. Rotate any credentials previously exposed in conversation before using them. The reminder worker assumes a running single-writer backend. Use dedicated test accounts and resources, not the live database.


## Opt-in staging service checks
The following tests never run against external services in regular CI. Use freshly rotated, least-privilege staging credentials supplied through the environment (not committed, not pasted into chat). The integration package does not load .env files or discover credential CSVs. Run from backend/.

AWS: set DEFINEAI_STAGING_AWS=1, AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY and AWS_SESSION_TOKEN if temporary; set DEFINEAI_STAGING_USERS_TABLE, DEFINEAI_STAGING_COMPANIES_TABLE, DEFINEAI_STAGING_SNAPSHOT_TABLE and DEFINEAI_STAGING_BUCKET. Every resource name must start with defineai-staging-. Use dedicated resources only. DynamoDB checks write a unique conditional test item, read it consistently and delete it in each distinct table. S3 checks use the application's actual private blob implementation to upload, read and delete a unique test object, and verify unsigned access is denied. Grant only staging table and staging object permissions (GetItem, PutItem, DeleteItem; s3:GetObject, PutObject, DeleteObject on the staging test prefix, and s3:ListBucket on the dedicated staging bucket so S3 returns 404 rather than 403 for a deleted object). Cleanup failures are test failures; versioned buckets retain prior versions, so use a staging lifecycle policy. These are service connectivity/permission probes, not full application snapshot or profile acceptance tests.

    go test ./internal/integration -run '^TestStagingAWS$' -count=1 -v

SMTP: set DEFINEAI_STAGING_SMTP=1, SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD, SMTP_FROM, PUBLIC_APP_URL and DEFINEAI_STAGING_MAIL_TO (an owned test mailbox). The following command sends exactly one labeled test application email via the real application's mail transport. Verify receipt in that mailbox; SMTP acceptance alone is not proof of delivery.

    go test ./internal/integration -run '^TestStagingSMTP$' -count=1 -v

OAuth: use dedicated Google/GitHub OAuth apps, set GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REDIRECT_URI, GITHUB_OAUTH_CLIENT_ID, GITHUB_OAUTH_CLIENT_SECRET, GITHUB_OAUTH_REDIRECT_URI and DEFINEAI_STAGING_OAUTH=1. Disable flags must be unset or false. The test verifies the application generates provider URLs with the configured callback, existing-account role and signed state, without transmitting credentials or logging URLs. It cannot certify the provider accepts the credentials. Complete the actual sign-in and linking flow in a staging browser with authorized test identities, checking that the callback URI exactly matches the registered provider URI.

    go test ./internal/integration -run '^TestStagingOAuthConfiguration$' -count=1 -v

No live service results are asserted until these checks are executed using authorized staging resources. Do not reuse previously disclosed secrets.