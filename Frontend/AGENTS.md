# Define.ai Engineering & Anti-Slop Rules

Project: Define.ai (`OrixkDef`), a full-stack AI hiring and interviewing platform. This is the full-stack application checkout. Keep live application behavior separate from explicit design previews.

## Design and scope
- Preserve existing design system, palette, typography, spacing, layout, assets, icons, and copy unless the user explicitly requests a change. No generic SaaS templates, neon/purple-blue gradients, unrequested dark mode or glassmorphism.
- Edit only the exact components and files necessary. Never duplicate controls or redundant navigation.
- Keep candidate and recruiter/company workspaces separate. Candidate job and interview views must never expose recruiter-only questions or internal rubrics.

- All sentence-style headings and copy must use uniform typography and color. Do not highlight individual words with colored text, gradients, decorative underlines, or cursive/italic emphasis. Prominent underlines animate from a visible partial line to the full text width on hover and keyboard focus. They are for text links only, especially Learn more, never filled/outlined action buttons; navigation may have its separate active indicator.

## Team ownership boundary
- The frontend/backend/UI/UX team owns application interfaces, auth, data persistence, recruitment workflows and integration adapters only.
- The AI team owns adaptive question generation, prompts, rubrics, scoring and evaluation, ATS/resume extraction, bot logic, speech processing, model integrations and recording/media implementation. Do not edit those internals, create substitute engines, or simulate live results. Flag integration issues to the owning team.
- Keep optional remote participation UI explicitly unavailable until a real media service is connected. Preserve the existing API contracts.

## Architecture
- Frontend: React, TypeScript, Vite, Tailwind, Vitest. API calls in `Frontend/src/api/client.ts`; auth state in `Frontend/src/context/AuthContext.tsx`; platform/interview/candidate state in `Frontend/src/context/PlatformContext.tsx` (paths use `src/` in this frontend-only checkout).
- Never hardcode fake or mock runtime API responses when a backend endpoint exists.
- Backend: Go net/http, `cmd/server/main.go`, `internal/httpapi/`, `internal/store/`. Persistence: `internal/store/store.go` and `internal/store/dynamo.go`, configured DynamoDB tables in `ap-south-1` with local `data/store.json` mirror; private media uses the configured S3 bucket.
- Preserve email/password auth, real Google OAuth (`/api/auth/google/*`), real GitHub OAuth (`/api/auth/github/*`), and mismatch errors `oauth_account_google` / `oauth_account_github`.

## Safety
- Never commit, print, or hardcode secrets (`backend/.env`, `env/`, `client_secret_*.json`, `*.csv`, `data/store.json`). Environment examples contain variable names only.
- Preserve `loadCustomCABundlePEM` / `SSL_CERT_FILE` support on Windows; never disable TLS verification or set `InsecureSkipVerify: true`.

## Verification
- Read exact target files before editing; make surgical changes and do not guess symbols, payloads, or props.
- After final edits, run backend `go test ./...` when backend exists and is changed, frontend `npm run test` and `npm run build` (Windows: npm.cmd). Do not claim tests or functionality pass without verification. For these static comparisons use `npm run build:preview` to retain preview routing.

## Prepared Go backend
The `backend/` subdirectory now contains the recovered server source and new candidate application, in-app scheduling and profile photo APIs. It is not part of the hosted static preview build (`dist/`). Preserve the separate AI service integration boundaries. Deploy and integration-test the Go server independently with Go 1.24+ and the configured services. See `backend/README.md` for file storage and production tenancy limitations.
