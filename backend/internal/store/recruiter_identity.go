package store

import (
	"defineai-backend/internal/models"
	"errors"
	"strings"
	"unicode"
	"unicode/utf8"
)

var ErrInvalidRecruiterIdentity = errors.New("invalid recruiter identity")

func validIdentityText(value string) bool {
	return value != "" && utf8.RuneCountInString(value) <= 120 && strings.IndexFunc(value, unicode.IsControl) < 0
}

// UpdateRecruiterIdentity updates display fields only; credentials, role and owner IDs remain unchanged.
func (s *Store) UpdateRecruiterIdentity(userID string, name, company *string) (models.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if name != nil {
		v := strings.TrimSpace(*name)
		if !validIdentityText(v) {
			return models.User{}, ErrInvalidRecruiterIdentity
		}
		name = &v
	}
	if company != nil {
		v := strings.TrimSpace(*company)
		if !validIdentityText(v) {
			return models.User{}, ErrInvalidRecruiterIdentity
		}
		company = &v
	}
	for i, u := range s.users {
		if u.ID != userID {
			continue
		}
		if u.Role != "recruiter" || u.VerificationPending {
			return models.User{}, ErrInvalidRecruiterIdentity
		}
		next := u
		if name != nil {
			next.Name = *name
		}
		if company != nil {
			next.Company = *company
		}
		s.users[i] = next
		if err := s.persistLocked(); err != nil {
			s.users[i] = u
			_ = s.persistLocalLocked(s.buildSnapshotLocked())
			return models.User{}, err
		}
		return next.ToPublic(), nil
	}
	return models.User{}, ErrNotFound
}
