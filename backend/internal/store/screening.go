package store

import (
	"defineai-backend/internal/auth"
	"defineai-backend/internal/models"
	"errors"
	"time"
)

var ErrScreeningPending = errors.New("ATS screening is pending")

// Only the private store snapshot contains these fields, never the dashboard DTO.
type ScreeningTask struct {
	ResumeKey, OriginalKey, Filename, Description string
	Attempts                                      int
	AvailableAt                                   time.Time
	Lease                                         string
}

type ScreeningClaim struct {
	ScreeningTask
	ID        string
	Applicant models.User
	Cancelled bool
}

func (s *Store) ClaimScreening(now time.Time) (*ScreeningClaim, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	// Prioritize the earliest due task. Failed attempts move behind new submissions.
	var nextID string
	for id, task := range s.screenings {
		if !now.Before(task.AvailableAt) && (nextID == "" || task.AvailableAt.Before(s.screenings[nextID].AvailableAt)) {
			nextID = id
		}
	}
	for i := len(s.candidates) - 1; i >= 0; i-- {
		c := s.candidates[i]
		if nextID == "" || c.ID != nextID {
			continue
		}
		task := s.screenings[c.ID]
		prior := task
		task.Lease = auth.GenerateRandomID("lease")
		task.AvailableAt = now.Add(6 * time.Minute)
		s.screenings[c.ID] = task
		if err := s.persistLocked(); err != nil {
			s.screenings[c.ID] = prior
			return nil, err
		}
		claim := &ScreeningClaim{ScreeningTask: task, ID: c.ID, Cancelled: c.Status != "New" || c.ATSScore != nil}
		for _, u := range s.users {
			if u.ID == c.ApplicantID {
				claim.Applicant = u.ToPublic()
				break
			}
		}
		if claim.Applicant.ID == "" {
			claim.Cancelled = true
		}
		return claim, nil
	}
	return nil, nil
}

// A nil result schedules another attempt. Only the current lease may commit a decision.
func (s *Store) FinishScreening(claim *ScreeningClaim, result *models.ATSScreening, now time.Time) (models.CandidateRecord, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	prior, ok := s.screenings[claim.ID]
	if !ok || prior.Lease != claim.Lease || claim.Lease == "" {
		return models.CandidateRecord{}, false, nil
	}
	for i, c := range s.candidates {
		if c.ID != claim.ID {
			continue
		}
		updated := c
		cancelled := claim.Cancelled || c.Status != "New" || c.ATSScore != nil
		done := cancelled || result != nil
		if done {
			delete(s.screenings, c.ID)
			if !cancelled {
				updated.Events = append([]models.ApplicationEvent(nil), c.Events...)
				applyScreening(&updated, result, now.UTC().Format(time.RFC3339))
			} else if c.ATSScore == nil {
				updated.ATSDecision = "cancelled"
				updated.Summary = "Screening cancelled."
			}
		} else {
			task := prior
			task.Lease = ""
			task.AvailableAt = now.Add(min(15*time.Second<<min(task.Attempts, 6), 15*time.Minute))
			task.Attempts++
			if task.Attempts >= 3 {
				updated.ATSDecision = "delayed"
				updated.Summary = "Scoring delayed"
			}
			s.screenings[c.ID] = task
		}
		s.candidates[i] = updated
		if err := s.persistLocked(); err != nil {
			s.candidates[i] = c
			s.screenings[c.ID] = prior
			return models.CandidateRecord{}, false, err
		}
		return updated, done, nil
	}
	return models.CandidateRecord{}, false, nil
}

func (s *Store) HasDueScreening(now time.Time) bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, task := range s.screenings {
		if !now.Before(task.AvailableAt) {
			return true
		}
	}
	return false
}
