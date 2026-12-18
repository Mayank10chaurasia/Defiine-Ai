package httpapi

import (
	"errors"
	"log"
	"net/http"
	"strings"

	"defineai-backend/internal/store"
)

type registerRequest struct {
	Name     string `json:"name"`
	Email    string `json:"email"`
	Password string `json:"password"`
	Role     string `json:"role"`
	Company  string `json:"company"`
}

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func isValidEmail(email string) bool {
	trimmed := strings.TrimSpace(email)
	at := strings.Index(trimmed, "@")
	if at <= 0 {
		return false
	}
	domain := trimmed[at+1:]
	return strings.Contains(domain, ".") && !strings.HasPrefix(domain, ".") && !strings.HasSuffix(domain, ".")
}

func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	var req registerRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Request body must be valid JSON.")
		return
	}

	if strings.TrimSpace(req.Name) == "" {
		writeError(w, http.StatusBadRequest, "invalid_name", "Full name is required.")
		return
	}
	if !isValidEmail(req.Email) {
		writeError(w, http.StatusBadRequest, "invalid_email", "A valid email address is required.")
		return
	}
	if len(req.Password) < 8 {
		writeError(w, http.StatusBadRequest, "weak_password", "Password must be at least 8 characters.")
		return
	}
	if req.Role != "candidate" && req.Role != "recruiter" {
		writeError(w, http.StatusBadRequest, "invalid_role", "Role must be either 'candidate' or 'recruiter'.")
		return
	}

	if s.requireVerification && s.verificationMailer==nil {writeError(w,http.StatusServiceUnavailable,"verification_unavailable","Email verification service is not configured.");return}
 if err:=s.store.PurgeExpiredPending();err!=nil{writeError(w,503,"storage_unavailable","Account storage is unavailable.");return}
 token, user, err := s.store.RegisterUser(req.Name, req.Email, req.Password, req.Role, req.Company,s.requireVerification)
	if err != nil {
		if errors.Is(err, store.ErrEmailExists) {
			writeError(w, http.StatusConflict, "email_exists", "An account with that email already exists.")
			return
		}
		writeError(w, http.StatusInternalServerError, "register_failed", "Failed to create account.")
		return
	}

	if user.VerificationPending {
		if err := s.sendVerification(r.Context(), user.ID, user.Email); err != nil {
			log.Printf("verification email delivery failed for %s: %v", user.ID, err)
		}
	}
 writeJSON(w, http.StatusCreated, map[string]any{
		"token": token,
		"user":  user,
	})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var req loginRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Request body must be valid JSON.")
		return
	}
	if strings.TrimSpace(req.Email) == "" || req.Password == "" {
		writeError(w, http.StatusBadRequest, "missing_credentials", "Email and password are required.")
		return
	}

	if err:=s.store.PurgeExpiredPending();err!=nil{writeError(w,503,"storage_unavailable","Account storage is unavailable.");return}
 token, user, err := s.store.LoginUser(req.Email, req.Password)
	if err != nil {
		if errors.Is(err, store.ErrOAuthAccountGoogle) {
			writeError(w, http.StatusConflict, "oauth_account_google", "This account was created with Google login. Please sign in using Google.")
			return
		}
		if errors.Is(err, store.ErrOAuthAccountGitHub) {
			writeError(w, http.StatusConflict, "oauth_account_github", "This account was created with GitHub login. Please sign in using GitHub.")
			return
		}
		if errors.Is(err, store.ErrBadCredentials) {
			writeError(w, http.StatusUnauthorized, "invalid_credentials", "Invalid email or password.")
			return
		}
		writeError(w, http.StatusInternalServerError, "login_failed", "Failed to sign in.")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"token": token,
		"user":  user,
	})
}

type oauthRequest struct {
	Provider string `json:"provider"`
	Role     string `json:"role"`
}

func (s *Server) handleOAuth(w http.ResponseWriter, r *http.Request) {
 if s.strictAuth {writeError(w,400,"oauth_configuration_required","Use the configured OAuth provider callback.");return}
	var req oauthRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Request body must be valid JSON.")
		return
	}
	provider := strings.ToLower(strings.TrimSpace(req.Provider))
	if provider != "google" && provider != "github" {
		writeError(w, http.StatusBadRequest, "invalid_provider", "Provider must be 'google' or 'github'.")
		return
	}
	role := strings.ToLower(strings.TrimSpace(req.Role))
	if role != "candidate" && role != "recruiter" {
		role = "candidate"
	}

	token, user, err := s.store.OAuthLoginOrRegister(provider, role)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "oauth_failed", "Failed to sign in with OAuth provider.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"token": token,
		"user":  user,
	})
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	_, sid, ok := s.requireAuth(w, r)
	if !ok {
		return
	}
	if err := s.store.RevokeSession(sid); err != nil {
		writeError(w, http.StatusInternalServerError, "logout_failed", "Failed to revoke session.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	user, _, ok := s.requireAuth(w, r)
	if !ok {
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": user})
}
