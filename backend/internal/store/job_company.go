package store

import (
	"defineai-backend/internal/models"
	"time"
)

// JobCompany resolves the employer through the posting, not an arbitrary user ID.
// Candidates may inspect active postings and their own prior applications.
func (s *Store) JobCompany(candidateID, jobID string) (models.User, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, job := range s.templates {
		if job.ID != jobID {
			continue
		}
		allowed := JobPostingState(job, time.Now()) == "active"
		if !allowed {
			for _, a := range s.candidates {
				if a.ApplicantID == candidateID && a.RoleID == jobID && a.HiringOwnerID == job.HiringOwnerID {
					allowed = true
					break
				}
			}
		}
		if !allowed {
			return models.User{}, false
		}
		// Seed postings predate ownership. Resolve their display profile only,
		// leaving application ownership and recruiter permissions unchanged.
		ownerID := job.HiringOwnerID
		if ownerID == "" {
			for _, seed := range SeedTemplates() {
				if seed.ID == job.ID {
					ownerID = demoRecruiterID
					break
				}
			}
			if ownerID == "" {
				return models.User{}, false
			}
		}
		for _, u := range s.users {
			if u.ID == ownerID && u.Role == "recruiter" && !u.VerificationPending {
				return u.ToPublic(), true
			}
		}
	}
	return models.User{}, false
}
