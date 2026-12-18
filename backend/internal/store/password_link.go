package store

import (
	"errors"
	"time"

	"defineai-backend/internal/auth"
)

var ErrPasswordAlreadySet = errors.New("password already set")
var ErrPasswordLinkUnavailable = errors.New("password linking unavailable")
var ErrRecentAuthentication = errors.New("recent authentication required")

// CreateGooglePassword adds a password to the same verified Google account.
// Only a recently issued session may perform this sensitive operation.
func (s *Store) CreateGooglePassword(userID, sessionID, password string) error {
	if len(password) < 8 || len(password) > 128 { return ErrPasswordLinkUnavailable }
	s.mu.Lock()
	defer s.mu.Unlock()
	sess, ok := s.sessions[sessionID]
	now := time.Now()
	if !ok || sess.UserID != userID || sess.ExpiresAt <= now.Unix() { return ErrRecentAuthentication }
	created, err := time.Parse(time.RFC3339, sess.CreatedAt)
	if err != nil || created.After(now) || now.Sub(created) > 15*time.Minute { return ErrRecentAuthentication }
	for i := range s.users {
		u := &s.users[i]
		if u.ID != userID { continue }
		if u.VerificationPending || u.AuthProvider != "google" { return ErrPasswordLinkUnavailable }
		if u.SupportsPassword() { return ErrPasswordAlreadySet }
		hash, err := auth.HashPassword(password)
		if err != nil { return err }
		prior := *u
		u.PasswordHash, u.PasswordEnabled = hash, true
		if err := s.persistLocked(); err != nil { *u = prior; return err }
		return nil
	}
	return ErrPasswordLinkUnavailable
}
