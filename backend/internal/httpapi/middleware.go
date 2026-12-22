package httpapi

import (
	"log"
	"net/http"
	"strings"
	"time"

	"defineai-backend/internal/auth"
	"defineai-backend/internal/models"
	"defineai-backend/internal/profile"
)

const maxRequestBytes = 1 << 20 // 1 MiB

func (s *Server) withCurrentStore(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/health" && strings.HasPrefix(r.URL.Path, "/api/") {
			if err := s.store.RefreshFromDynamo(r.Context()); err != nil {
				log.Printf("refresh application store: %v", err)
				writeError(w, http.StatusServiceUnavailable, "storage_unavailable", "Could not load the current workspace. Try again shortly.")
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

type authContext struct {
	user      *models.User
	sessionID string
	hasHeader bool
	invalid   bool
}

func (s *Server) withRecovery(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				log.Printf("panic recovered: %v", rec)
				writeError(w, http.StatusInternalServerError, "internal_error", "An unexpected server error occurred.")
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func resolveCORSOrigin(configured, requestOrigin string) string {
	trimmed := strings.TrimSpace(configured)
	if trimmed == "" {
		if requestOrigin != "" {
			return requestOrigin
		}
		return "*"
	}
	var first string
	for _, part := range strings.Split(trimmed, ",") {
		candidate := strings.TrimSpace(part)
		if candidate == "" {
			continue
		}
		if first == "" {
			first = candidate
		}
		if candidate == "*" || (requestOrigin != "" && candidate == requestOrigin) {
			return candidate
		}
	}
	if first != "" {
		return first
	}
	return "*"
}

func (s *Server) withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := resolveCORSOrigin(s.corsOrigin, strings.TrimSpace(r.Header.Get("Origin")))
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Vary", "Origin")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) withMaxBody(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Body != nil {
			limit := int64(maxRequestBytes)
   if r.Method == http.MethodPost && strings.HasPrefix(r.URL.Path,"/api/interviews/") && strings.HasSuffix(r.URL.Path,"/respond") {limit=9<<20}
			if r.Method == http.MethodPost && (r.URL.Path == "/api/workbench/ats" || r.URL.Path == "/api/workbench/extract") {
				limit = profile.MaxResumeBytes + (128 << 10)
			}
			if r.Method == http.MethodPut && (r.URL.Path == "/api/profile/files/logo" || r.URL.Path == "/api/profile/files/photo" || r.URL.Path == "/api/profile/files/cover") {
				limit = profile.MaxLogoBytes + (64 << 10)
			}
			if r.Method == http.MethodPut && r.URL.Path == "/api/profile/files/resume" {
				limit = profile.MaxResumeBytes + (64 << 10)
			}
			if r.Method == http.MethodPut && strings.HasPrefix(r.URL.Path, "/api/recruiter/jobs/") && strings.Contains(r.URL.Path, "/images/") {
				limit = profile.MaxJobImageBytes + (128 << 10)
			}
			r.Body = http.MaxBytesReader(w, r.Body, limit)
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) resolveAuth(r *http.Request) authContext {
	rawHeader := strings.TrimSpace(r.Header.Get("Authorization"))
	if rawHeader == "" {
		return authContext{}
	}
	const prefix = "Bearer "
	if len(rawHeader) <= len(prefix) || !strings.EqualFold(rawHeader[:len(prefix)], prefix) {
		return authContext{hasHeader: true, invalid: true}
	}
	token := strings.TrimSpace(rawHeader[len(prefix):])
	claims, err := auth.VerifyToken(token, s.store.AuthSecret(), time.Now().UTC())
	if err != nil {
		return authContext{hasHeader: true, invalid: true}
	}
	user, ok := s.store.ValidateSession(claims)
	if !ok {
		return authContext{hasHeader: true, invalid: true}
	}
	if user.VerificationPending && r.URL.Path != "/api/auth/me" && r.URL.Path != "/api/auth/logout" && !strings.HasPrefix(r.URL.Path, "/api/auth/verification/") {
		return authContext{hasHeader: true, invalid: true}
	}
	return authContext{
		user:      &user,
		sessionID: claims.SessionID,
		hasHeader: true,
	}
}

func (s *Server) requireAuth(w http.ResponseWriter, r *http.Request) (*models.User, string, bool) {
	ac := s.resolveAuth(r)
	if !ac.hasHeader || ac.invalid || ac.user == nil {
		writeError(w, http.StatusUnauthorized, "unauthorized", "Valid Bearer token is required.")
		return nil, "", false
	}
	return ac.user, ac.sessionID, true
}

func (s *Server) checkRecruiterAccess(w http.ResponseWriter, r *http.Request) bool {
	ac := s.resolveAuth(r)
	if ac.hasHeader {
		if ac.invalid || ac.user == nil {
			writeError(w, http.StatusUnauthorized, "unauthorized", "Invalid or expired Bearer token.")
			return false
		}
		if ac.user.Role != "recruiter" {
			writeError(w, http.StatusForbidden, "forbidden", "Recruiter role is required for this endpoint.")
			return false
		}
		return true
	}
	if s.strictAuth {
		writeError(w, http.StatusUnauthorized, "unauthorized", "Authentication is required when STRICT_AUTH is enabled.")
		return false
	}
	return true
}
