package store

import (
	"defineai-backend/internal/models"
	"errors"
	"strings"
	"time"
)

var ErrGoogleLinkConflict = errors.New("google account or verified email conflicts")
var ErrGoogleLinkRequired = errors.New("connect google from your verified account settings")

func validGoogleSubject(subject string) bool {
	if subject == "" || len(subject) > 255 || strings.TrimSpace(subject) != subject {
		return false
	}
	for _, r := range subject {
		if r < 33 || r > 126 {
			return false
		}
	}
	return true
}
func (s *Store) recentGoogleLinkSessionLocked(userID, sessionID string) bool {
	session, ok := s.sessions[sessionID]
	now := time.Now().UTC()
	if !ok || session.UserID != userID || session.ExpiresAt <= now.Unix() {
		return false
	}
	created, err := time.Parse(time.RFC3339, session.CreatedAt)
	return err == nil && !created.After(now) && now.Sub(created) <= 15*time.Minute
}
func (s *Store) CanLinkGoogle(userID, sessionID string) error {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if !s.recentGoogleLinkSessionLocked(userID, sessionID) {
		return ErrRecentAuthentication
	}
	for _, u := range s.users {
		if u.ID == userID && !u.VerificationPending {
			return nil
		}
	}
	return ErrGoogleLinkConflict
}

// LinkGoogleAccount never changes the primary provider, email, role, password or session.
func (s *Store) LinkGoogleAccount(userID, sessionID, email, subject string) (models.User, error) {
	if !validGoogleSubject(subject) || strings.TrimSpace(email) == "" {
		return models.User{}, ErrGoogleLinkConflict
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.recentGoogleLinkSessionLocked(userID, sessionID) {
		return models.User{}, ErrRecentAuthentication
	}
	index := -1
	for i, u := range s.users {
		if u.GoogleSubject == subject && u.ID != userID {
			return models.User{}, ErrGoogleLinkConflict
		}
		if u.ID == userID {
			index = i
		}
	}
	if index < 0 {
		return models.User{}, ErrNotFound
	}
	prior := s.users[index]
	if prior.VerificationPending || !strings.EqualFold(prior.Email, strings.TrimSpace(email)) || (prior.GoogleSubject != "" && prior.GoogleSubject != subject) {
		return models.User{}, ErrGoogleLinkConflict
	}
	next := prior
	next.GoogleSubject = subject
	s.users[index] = next
	if err := s.persistLocked(); err != nil {
		s.users[index] = prior
		_ = s.persistLocalLocked(s.buildSnapshotLocked())
		return models.User{}, err
	}
	return next.ToPublic(), nil
}
