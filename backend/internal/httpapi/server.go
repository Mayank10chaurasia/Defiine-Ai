package httpapi

import (
	"crypto/rand"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"defineai-backend/internal/mailer"
	"defineai-backend/internal/profile"
	"defineai-backend/internal/store"
	"defineai-backend/internal/workbench"
)

// Server wires the Define.ai REST JSON API using Go 1.22+ ServeMux routing.
type Server struct {
	store               *store.Store
	profiles            *profile.Service
	resetMailer         mailer.ResetSender
	verificationMailer  mailer.VerificationSender
	invitationMailer    mailer.InterviewInvitationSender
	applicationMailer   mailer.ApplicationNoticeSender
	requireVerification bool
	workbench           *workbench.Service
	resetRequests       resetLimiter
	strictAuth          bool
	corsOrigin          string
	googleOAuth         GoogleOAuthConfig
	githubOAuth         GitHubOAuthConfig
	oauthStateSecret    []byte
	mux                 *http.ServeMux
}

// Config configures the HTTP API server.
type Config struct {
	Profiles            *profile.Service
	ResetMailer         mailer.ResetSender
	VerificationMailer  mailer.VerificationSender
	InvitationMailer    mailer.InterviewInvitationSender
	ApplicationMailer   mailer.ApplicationNoticeSender
	RequireVerification bool
	Workbench           *workbench.Service
	StrictAuth          bool
	CORSOrigin          string
	GoogleOAuth         GoogleOAuthConfig
	GitHubOAuth         GitHubOAuthConfig
	OAuthStateSecret    string
}

// NewServer constructs a configured HTTP API handler.
func NewServer(st *store.Store, cfg Config) *Server {
	stateSecret := []byte(strings.TrimSpace(cfg.OAuthStateSecret))
	if len(stateSecret) == 0 {
		stateSecret = make([]byte, 32)
		_, _ = rand.Read(stateSecret)
	}
	s := &Server{
		store:             st,
		profiles:          cfg.Profiles,
		resetMailer:       cfg.ResetMailer,
		applicationMailer: cfg.ApplicationMailer, invitationMailer: cfg.InvitationMailer, verificationMailer: cfg.VerificationMailer, requireVerification: cfg.RequireVerification, workbench: cfg.Workbench,
		strictAuth:       cfg.StrictAuth,
		corsOrigin:       cfg.CORSOrigin,
		googleOAuth:      cfg.GoogleOAuth,
		githubOAuth:      cfg.GitHubOAuth,
		oauthStateSecret: stateSecret,
		mux:              http.NewServeMux(),
	}
	st.InterviewResume = s.interviewResume
 s.registerRoutes()
	return s
}

// Handler returns the root http.Handler wrapped with recovery, CORS, and body limit middleware.
func (s *Server) Handler() http.Handler {
	return s.withRecovery(s.withCORS(s.withMaxBody(s.withCurrentStore(s.mux))))
}

func (s *Server) registerRoutes() {
	s.mux.HandleFunc("GET /api/health", s.handleHealth)
	s.mux.HandleFunc("POST /api/contact", s.handleContact)

	// Auth
	s.mux.HandleFunc("POST /api/auth/register", s.handleRegister)
	s.mux.HandleFunc("POST /api/auth/login", s.handleLogin)
	s.mux.HandleFunc("POST /api/auth/oauth", s.handleOAuth)
	s.mux.HandleFunc("GET /api/auth/google/start", s.handleGoogleOAuthStart)
	s.mux.HandleFunc("POST /api/auth/google/callback", s.handleGoogleOAuthCallback)
	s.mux.HandleFunc("POST /api/auth/google/link", s.handleGoogleLinkStart)
	s.mux.HandleFunc("GET /api/auth/github/start", s.handleGitHubOAuthStart)
	s.mux.HandleFunc("POST /api/auth/github/link", s.handleGitHubLinkStart)
	s.mux.HandleFunc("POST /api/auth/github/callback", s.handleGitHubOAuthCallback)
	s.mux.HandleFunc("POST /api/auth/logout", s.handleLogout)
	s.mux.HandleFunc("GET /api/auth/me", s.handleMe)
	s.mux.HandleFunc("POST /api/auth/verification/resend", s.handleResendVerification)
	s.mux.HandleFunc("POST /api/auth/verification/otp", s.handleVerifyOTP)
	s.mux.HandleFunc("POST /api/auth/verification/link", s.handleVerifyLink)
	s.mux.HandleFunc("POST /api/auth/verification/cancel", s.handleCancelVerification)
	s.mux.HandleFunc("POST /api/auth/password-reset/request", s.handlePasswordResetRequest)
	s.mux.HandleFunc("POST /api/auth/password-reset/confirm", s.handlePasswordResetConfirm)
	s.mux.HandleFunc("POST /api/auth/password/create", s.handleCreateGooglePassword)

	// Authenticated AI workbench routes proxy only to the separately deployed
	// FastAPI ATS service. The Go API remains the browser-facing trust boundary.
	s.mux.HandleFunc("POST /api/workbench/{kind}", s.handleWorkbench)

	// Authenticated role-specific account profile and private files.
	s.mux.HandleFunc("GET /api/profile", s.handleProfile)
	s.mux.HandleFunc("PUT /api/profile", s.handleUpdateProfile)
	s.mux.HandleFunc("PUT /api/profile/files/{kind}", s.handleUploadProfileFile)
	s.mux.HandleFunc("GET /api/profile/files/{kind}", s.handleDownloadProfileFile)
	s.mux.HandleFunc("GET /api/profile/files/{kind}/url", s.handleProfileFileURL)
	s.mux.HandleFunc("DELETE /api/profile/files/{kind}", s.handleDeleteProfileFile)
	s.mux.HandleFunc("GET /api/profile/resume-json", s.handleGetResumeJSON)
	s.mux.HandleFunc("PUT /api/profile/resume-json", s.handlePutResumeJSON)

	s.mux.HandleFunc("GET /api/candidate/applications", s.handleMyApplications)
	s.mux.HandleFunc("POST /api/candidate/applications", s.handleApplyForJob)
	s.mux.HandleFunc("GET /api/notifications/read", s.handleNotificationRead)
	s.mux.HandleFunc("PUT /api/notifications/read", s.handleMarkNotificationsRead)
	s.mux.HandleFunc("GET /api/candidate/job-activity", s.handleJobActivity)
	s.mux.HandleFunc("GET /api/candidate/jobs/{id}/company", s.handleJobCompany)
	s.mux.HandleFunc("GET /api/candidate/jobs/{id}/company/logo", s.handleJobCompanyLogo)
	s.mux.HandleFunc("GET /api/jobs/{id}/images/{slot}", s.handleJobImage)
	s.mux.HandleFunc("PUT /api/recruiter/jobs/{id}/images/{slot}", s.handleUploadJobImage)
	s.mux.HandleFunc("DELETE /api/recruiter/jobs/{id}/images/{slot}", s.handleDeleteJobImage)
	s.mux.HandleFunc("PUT /api/candidate/job-activity/{id}", s.handleUpdateJobActivity)

	// Public Templates
	s.mux.HandleFunc("GET /api/templates", s.handleListTemplates)

	// Interviews & Server-side Adaptive Q&A
	s.mux.HandleFunc("GET /api/interviews", s.handleListInterviews)
	s.mux.HandleFunc("POST /api/interviews", s.handleCreateInterview)
	s.mux.HandleFunc("GET /api/interviews/{id}", s.handleGetInterview)
	s.mux.HandleFunc("POST /api/interviews/{id}/respond", s.handleRespondInterview)
 s.mux.HandleFunc("POST /api/interviews/{id}/speech/{operation}", s.handleInterviewSpeech)
	s.mux.HandleFunc("POST /api/interviews/{id}/complete", s.handleCompleteInterview)

	// Recruiter Hub
	s.mux.HandleFunc("GET /api/recruiter/dashboard", s.handleRecruiterDashboard)
	s.mux.HandleFunc("GET /api/recruiter/requisitions", s.handleListRequisitions)
	s.mux.HandleFunc("POST /api/recruiter/requisitions", s.handleCreateOrUpdateRequisition)
	s.mux.HandleFunc("PATCH /api/recruiter/requisitions/{id}", s.handlePatchRequisition)
	s.mux.HandleFunc("GET /api/recruiter/candidates", s.handleListCandidates)
	s.mux.HandleFunc("GET /api/recruiter/candidates/{id}/career-profile", s.handleRecruiterCareerProfile)
	s.mux.HandleFunc("GET /api/recruiter/candidates/{id}/files/{kind}", s.handleRecruiterSharedFile)
	s.mux.HandleFunc("PATCH /api/recruiter/candidates/{id}", s.handlePatchCandidate)
	s.mux.HandleFunc("PUT /api/recruiter/candidates/{id}/schedule", s.handleScheduleInterview)
	s.mux.HandleFunc("GET /api/recruiter/candidates/{id}/session", s.handleRecruiterSession)
	s.mux.HandleFunc("PUT /api/recruiter/candidates/{id}/session", s.handleRecruiterSessionControl)
	s.mux.HandleFunc("GET /api/recruiter/scorecards", s.handleListScorecards)
	s.mux.HandleFunc("POST /api/recruiter/scorecards", s.handleCreateScorecard)
	s.mux.HandleFunc("GET /api/recruiter/templates", s.handleRecruiterListTemplates)
	s.mux.HandleFunc("POST /api/recruiter/templates", s.handleRecruiterUpsertTemplate)
	s.mux.HandleFunc("DELETE /api/recruiter/templates/{id}", s.handleRecruiterDeleteTemplate)
	s.mux.HandleFunc("PUT /api/recruiter/voice-settings", s.handleUpdateVoiceSettings)
	s.mux.HandleFunc("POST /api/recruiter/reset", s.handleResetDemo)
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status":    "ok",
		"service":   "defineai-backend",
		"version":   "1.0.0",
		"timestamp": time.Now().UTC().Format(time.RFC3339),
	})
}

func (s *Server) handleContact(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name    string `json:"name"`
		Email   string `json:"email"`
		Message string `json:"message"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Request body must be valid JSON.")
		return
	}
	if strings.TrimSpace(body.Name) == "" || !isValidEmail(body.Email) || strings.TrimSpace(body.Message) == "" {
		writeError(w, http.StatusBadRequest, "invalid_contact", "Name, valid email, and message are required.")
		return
	}
	saved, err := s.store.SaveContactMessage(body.Name, body.Email, body.Message)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "contact_failed", "Failed to save message.")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"contact": saved})
}

type apiErrorBody struct {
	Error apiErrorDetail `json:"error"`
}

type apiErrorDetail struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, apiErrorBody{
		Error: apiErrorDetail{
			Code:    code,
			Message: message,
		},
	})
}

func decodeJSON(r *http.Request, dst any) error {
	dec := json.NewDecoder(r.Body)
	return dec.Decode(dst)
}
