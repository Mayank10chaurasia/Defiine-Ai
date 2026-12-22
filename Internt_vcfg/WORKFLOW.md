# Define.ai interview integration

The browser uses Define.ai for authentication, eligibility and interview history. Define.ai sends one HTTP request to the Python worker for the opening and one for each submitted answer. The worker receives the context it needs on each request. Define.ai owns the session.

## 1. Application and eligibility

```mermaid
flowchart TD
    R[Recruiter publishes a role with rubric questions] --> A[Candidate applies for an active role]
    A --> B[POST /api/candidate/applications]
    B --> C{ATS and profile services configured?}
    C -->|No| D[Save unscreened application]
    D --> E[Wait for recruiter invitation]
    C -->|Yes| F[Read saved resume and format job description]
    F --> G{Valid resume and ATS result?}
    G -->|No| H[Return error and allow correction]
    G -->|Yes| I{Score at least 75?}
    I -->|No| J[Save rejected decision. No automatic start]
    I -->|Yes| K[Save accepted decision and skills]
    K --> L[Round one appears in Interviews]
    E -->|Scheduled| M[Join interview]
    L --> N[Start Interview]
    M --> O[Device check and fullscreen]
    N --> O
    O --> P[POST /api/interviews]
    P --> Q{Verified candidate, matching application and open round?}
    Q -->|No| S[Block access]
    Q -->|Yes| T{Existing session?}
    T -->|Yes| U[Restore saved prompt, turns and pause state]
    T -->|No| V[Create session and request AI opening]
    V --> W[Save intro and display prompt]
    U --> X[Interview room]
    W --> X
```

The browser and backend both check eligibility. ATS acceptance unlocks only the first round. Scheduling remains a separate entry path. Rejected, hired, terminated and completed applications cannot start that round. A recruiter can schedule a subsequent round and archive the previous result.

## 2. How the services communicate

```mermaid
sequenceDiagram
    actor C as Candidate
    participant UI as Define.ai React 5173
    participant Go as Define.ai Go 8080
    participant DB as Define.ai store
    participant AI as Python FastAPI 8001
    participant ML as Groq or NVIDIA
    C->>UI: Begin interview
    UI->>Go: POST /api/interviews with role ID and auth
    Go->>DB: Check application and create or resume round
    opt New opening needed
        Go->>AI: POST /ai/plan-interview
        AI->>ML: Generate greeting when configured
        AI-->>Go: Opening text
        Go->>DB: Save stage and prompt
    end
    Go-->>UI: Current question and safe session
    loop Until wrap-up
        UI->>Go: Request saved prompt audio when auto-speak or Listen is on
        Go->>AI: POST /ai/tts
        AI-->>Go: Magpie WAV or browser fallback
        Go-->>UI: Play until finished or interrupted
        opt Hands-free mode
            UI->>Go: Send PCM chunks during speech
            Go->>AI: POST /ai/transcribe
            AI-->>Go: Draft text
            Go-->>UI: Display captions without saving a turn
        end
        UI->>Go: GET /api/interviews/{id} for recruiter controls
        C->>UI: Submit voice or text
        UI->>Go: POST /api/interviews/{id}/respond with optional telemetry
        Go->>DB: Check owner, status and eligibility
        Go->>AI: POST /ai/process-turn with rubric and all previous turns
        opt Voice answer
            AI->>ML: Transcribe 16 kHz mono PCM
        end
        AI->>ML: Generate reply and evaluate graded answers when available
        AI-->>Go: Transcript, next stage, prompt, score and observations
        Go->>DB: Recheck round and turn before committing
        Go-->>UI: Follow-up, next question or ready to complete
    end
    UI->>Go: POST /api/interviews/{id}/complete
    Go->>Go: Filter ungraded turns and compute final evaluation
    Go->>DB: Update original application and close session
    Go-->>UI: Return overall score and refresh dashboard
```

## 3. AI decision loop

```mermaid
flowchart TD
    A[Intro answer · ungraded] --> B[Ask first technical question]
    B --> C[Read submitted answer]
    C --> D{Transcript available?}
    D -->|No| E[Retry with voice or text]
    E --> C
    D -->|Yes| F[Evaluate answer against expected concepts]
    F --> G{Probe needed and below the topic limit?}
    G -->|Yes| H[Probe a different aspect of the same topic]
    H --> C
    G -->|No| I{More rubric topics?}
    I -->|Yes| J[Ask next technical question]
    J --> C
    I -->|No| K[Candidate Q&A · ungraded]
    K --> L[Wrap up and mark ready to complete]
    L --> M[Average four competency scores]
    M --> N[Recruiter scorecard and candidate history]
```

The worker normally combines 40% answer similarity and 60% rubric score. With a successful rerank, it uses 35% similarity, 20% rerank and 45% rubric. The score is rounded for each graded turn. Define.ai computes technical, communication, problem-solving and role-alignment scores, then rounds their mean. Its existing formula applies bounds, estimates missing competencies from the overall turn average and adjusts communication for answer length. The final result can differ from a simple average of answers. Camera observations do not enter this formula.

## 4. Code map

Paths beginning with Frontend or backend belong to defiine-ai. Paths beginning with backend-python or backend-go belong to Internt_vcfg.

| Responsibility | Source | Key operation |
|---|---|---|
| Job application | Frontend/src/context/PlatformContext.tsx | applyForJob updates candidate state |
| ATS integration | backend/internal/httpapi/handlers_applications.go | handleApplyForJob reads resume and invokes Workbench |
| Admission | backend/internal/store/applications.go | ApplyForJobWithATS, interviewAccess, interviewRoundAllowedLocked |
| Interviews list | Frontend/src/pages/CandidateDashboardPage.tsx and Frontend/src/components/dashboard/CandidateInterviews.tsx | canStartInterview filters records and opens the room |
| Device setup and answers | Frontend/src/pages/InterviewRoomPage.tsx | handleBeginInterview and submitAnswer |
| Audio and tracking | Frontend/src/components/interview/InterviewMedia.tsx | InterviewRecorder, encodeVoice, useInterviewTracking |
| HTTP client | Frontend/src/api/client.ts | startInterviewSession, submitInterviewTurn, completeInterviewSession |
| Routing and identity | backend/internal/httpapi/server.go and handlers_interviews.go | Authenticate, check ownership, remove private rubric fields |
| Worker address | backend/cmd/server/main.go | INTERVIEW_AI_URL defaults to http://127.0.0.1:8001 |
| AI adapter | backend/internal/store/interview_ai.go | OpenAIInterview, aiCall, RespondWithMedia, commitAI, finalEvaluation |
| Worker contracts | backend-python/app/models.py | PlanInterviewRequest and TurnProcessRequest |
| Conversation | backend-python/app/main.py | plan_interview, process_turn, _build_question_plan |
| Inference | backend-python/app/nvidia_clients.py | Transcription, next action, answer scoring, rerank and reply |
| Signals | backend-python/app/analyzers.py | Confidence and camera or attention observations |
| Session and persistence | backend/internal/store/store.go and dynamo.go | CreateInterview, CompleteInterview, local snapshot and optional DynamoDB |
| Report | backend/internal/adaptive/engine.go and Frontend/src/components/recruiter/CandidateScorecardDrawer.tsx | BuildFinalEvaluation and recruiter review |

## 5. Data boundaries and recovery

- The ATS service uses the resume. The interview adapter supplies the candidate ID, name, ATS-matched skills, role, company, rubric, current prompt and the full prior dialogue. It does not forward the original resume file.
- The camera runs MediaPipe locally. For recorded voice answers the browser samples face counts and calibrated gaze and head offsets about five times per second. Tab and focus events are tracked separately. Camera video stays on the device. The worker receives measurements. Define.ai stores returned observation flags for review. These observations can be wrong.
- Voice recording is capped at three minutes. Submitted audio can reach Groq Whisper or NVIDIA speech recognition. Magpie reads saved questions with browser speech synthesis as fallback. Hands-free mode streams three-second chunks for draft captions and submits the whole answer after 2.2 seconds of silence. Define.ai stores the transcript, not the raw recording, in the interview session.
- If speech recognition yields no transcript, the API returns 422. A worker failure returns 503. Neither advances the turn. A stale response, paused session or terminated session is blocked. The client can retry final submission without answering again.
- The worker can use template replies and lexical scoring on provider failures. A successful health check alone cannot establish live model quality.
- The original sample frontend, static file route and Docker frontend mount were removed. The optional backend-go WebSocket gateway remains separate. Define.ai calls Python directly. Legacy in-progress sessions that already contain local turns can continue on the original Define.ai evaluation path.

## 6. Verification at handoff

Both Go suites passed. Fifteen Python tests passed, including a synthetic audio and camera test with mocked transcription. The offline integration test covered ATS entry, resume, completion and prevention of a second attempt. The production frontend build passed. Of 52 frontend tests, 49 passed. The same three workspace preview tests failed in the original checkout.

A synthetic Magpie greeting passed through Groq Whisper. Physical devices and an authenticated browser interview remain unverified. The two backends were restarted for speech and attention review. See [startup instructions](README.md).


## 7. Voice response review

Define.ai sends review_only=true to the worker. The separate legacy gateway uses a different analysis path. In Define.ai, candidates look at the screen center for about three seconds and can recalibrate after moving the device. The browser estimates relative movement from both eyes, eye corners, nose and chin. It omits raw camera video. Typed answers send no gaze samples.

The worker looks for matching head and eye shifts lasting at least six seconds or three distinct shifts of at least two seconds each within 45 seconds of one answer. It requires at least 25 valid samples and 70% valid coverage. A separate observation records multiple faces visible for four seconds. These are conservative engineering defaults and have not been validated against real-world copying. Looking down cannot identify a phone. Review any concern independently and allow the candidate to explain. Observations do not reduce the grade, stop the interview or reject an application.

## 8. Domain and personalization

Define.ai uses the verified session owner and role ID. The job template comes from the existing store backed by the DynamoDB snapshot, which also projects job records to the jobs table. The candidate profile repository reads USER#<userID> / PROFILE. No browser-provided resume ID or local JSON file selects a candidate.

New applications can reuse resume_data from the extractor's ATS response. For older profiles without resumeJson the opening request tries the saved PDF through /api/extract/resume with a 55-second timeout. The backend checks that the file still belongs to that profile before saving. Cache failures leave the job and ATS fallback available. Manual resume JSON is preserved. Automatically cached JSON expires on replacement or deletion of the source PDF.

The model receives professional resume fields, work history, projects, responsibilities, seniority, role requirements, matched and missing skills and all prior exchanges. Contact blocks and document URLs are excluded. Free-text descriptions may contain information the candidate included. The active rubric question guides generation, and expected criteria guide evaluation. The job determines the domain, including roles beyond software and accounting.

The opening difficulty uses job seniority and experience. The mean of up to three recent graded turns sets the next level. Below 50 uses fundamentals, 50 through 79 uses applied scenarios and 80 or above uses harder constraints. These are configurable in app/interview_context.py. The default limit is two follow-ups per topic, or three for Deep Technical. A skip can advance the interview. A missing ATS skill is a question opportunity, never proof of inability.
