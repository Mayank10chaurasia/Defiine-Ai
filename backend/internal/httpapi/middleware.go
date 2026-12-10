package httpapi

import (
	"log"
	"net/http"
	"strings"
	"time"

	"defineai-backend/internal/auth"
	"defineai-backend/internal/models"
)

const maxRequestBytes = 1 << 20 // 1 MiB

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

func (s *Server) withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := s.corsOrigin
		if origin == "" {
			reqOrigin := r.Header.Get("Origin")
			if reqOrigin != "" {
				origin = reqOrigin
			} else {
				origin = "*"
			}
		}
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
			if strings.HasPrefix(r.URL.Path, "/api/media/upload") {
				limit = maxMediaUploadBytes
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
