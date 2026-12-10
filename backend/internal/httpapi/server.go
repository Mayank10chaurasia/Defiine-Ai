package httpapi

import (
	"crypto/rand"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"defineai-backend/internal/store"
)

// Server wires the Define.ai REST JSON API using Go 1.22+ ServeMux routing.
type Server struct {
	store            *store.Store
	s3               *store.S3Backend
	strictAuth       bool
	corsOrigin       string
	googleOAuth      GoogleOAuthConfig
	githubOAuth      GitHubOAuthConfig
	oauthStateSecret []byte
	mux              *http.ServeMux
}

// Config configures the HTTP API server.
type Config struct {
	StrictAuth       bool
	CORSOrigin       string
	GoogleOAuth      GoogleOAuthConfig
	GitHubOAuth      GitHubOAuthConfig
	OAuthStateSecret string
	S3               *store.S3Backend
}

// NewServer constructs a configured HTTP API handler.
func NewServer(st *store.Store, cfg Config) *Server {
	stateSecret := []byte(strings.TrimSpace(cfg.OAuthStateSecret))
	if len(stateSecret) == 0 {
		stateSecret = make([]byte, 32)
		_, _ = rand.Read(stateSecret)
	}
	s := &Server{
		store:            st,
		s3:               cfg.S3,
		strictAuth:       cfg.StrictAuth,
		corsOrigin:       cfg.CORSOrigin,
		googleOAuth:      cfg.GoogleOAuth,
		githubOAuth:      cfg.GitHubOAuth,
		oauthStateSecret: stateSecret,
		mux:              http.NewServeMux(),
	}
	s.registerRoutes()
	return s
}

// Handler returns the root http.Handler wrapped with recovery, CORS, and body limit middleware.
func (s *Server) Handler() http.Handler {
	return s.withRecovery(s.withCORS(s.withMaxBody(s.mux)))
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
	s.mux.HandleFunc("GET /api/auth/github/start", s.handleGitHubOAuthStart)
	s.mux.HandleFunc("POST /api/auth/github/callback", s.handleGitHubOAuthCallback)
	s.mux.HandleFunc("POST /api/auth/logout", s.handleLogout)
	s.mux.HandleFunc("GET /api/auth/me", s.handleMe)
	s.mux.HandleFunc("PUT /api/auth/company-profile", s.handleUpdateCompanyProfile)

	// Public Templates
	s.mux.HandleFunc("GET /api/templates", s.handleListTemplates)

	// Interviews & Server-side Adaptive Q&A
	s.mux.HandleFunc("GET /api/interviews", s.handleListInterviews)
	s.mux.HandleFunc("POST /api/interviews", s.handleCreateInterview)
	s.mux.HandleFunc("GET /api/interviews/{id}", s.handleGetInterview)
	s.mux.HandleFunc("POST /api/interviews/{id}/respond", s.handleRespondInterview)
	s.mux.HandleFunc("POST /api/interviews/{id}/complete", s.handleCompleteInterview)

	// Recruiter Hub
	s.mux.HandleFunc("GET /api/recruiter/dashboard", s.handleRecruiterDashboard)
	s.mux.HandleFunc("GET /api/recruiter/requisitions", s.handleListRequisitions)
	s.mux.HandleFunc("POST /api/recruiter/requisitions", s.handleCreateOrUpdateRequisition)
	s.mux.HandleFunc("PATCH /api/recruiter/requisitions/{id}", s.handlePatchRequisition)
	s.mux.HandleFunc("GET /api/recruiter/candidates", s.handleListCandidates)
	s.mux.HandleFunc("PATCH /api/recruiter/candidates/{id}", s.handlePatchCandidate)
	s.mux.HandleFunc("GET /api/recruiter/scorecards", s.handleListScorecards)
	s.mux.HandleFunc("POST /api/recruiter/scorecards", s.handleCreateScorecard)
	s.mux.HandleFunc("GET /api/recruiter/templates", s.handleRecruiterListTemplates)
	s.mux.HandleFunc("POST /api/recruiter/templates", s.handleRecruiterUpsertTemplate)
	s.mux.HandleFunc("DELETE /api/recruiter/templates/{id}", s.handleRecruiterDeleteTemplate)
	s.mux.HandleFunc("PUT /api/recruiter/voice-settings", s.handleUpdateVoiceSettings)
	s.mux.HandleFunc("POST /api/recruiter/reset", s.handleResetDemo)

	// S3 Media Storage (company logos, candidate logos, resumes, interview recordings)
	s.mux.HandleFunc("POST /api/media/upload", s.handleMediaUpload)
	s.mux.HandleFunc("GET /api/media/file", s.handleMediaFile)
	s.mux.HandleFunc("GET /api/media/list", s.handleMediaList)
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
