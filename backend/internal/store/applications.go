package store

import (
	"defineai-backend/internal/auth"
	"defineai-backend/internal/models"
	"fmt"
	"strings"
	"time"
)

// ActiveJob returns the job template if it exists and is currently accepting applications.
func (s *Store) ActiveJob(roleID string) (models.InterviewTemplate, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	now := time.Now()
	for _, tpl := range s.templates {
		if tpl.ID == roleID && JobPostingState(tpl, now) == "active" {
			return tpl, true
		}
	}
	return models.InterviewTemplate{}, false
}

// FindApplication returns an existing application for the given applicant and role.
func (s *Store) FindApplication(userID, roleID string) (models.CandidateRecord, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, c := range s.candidates {
		if c.RoleID == roleID && c.ApplicantID == userID {
			return c, true
		}
	}
	return models.CandidateRecord{}, false
}

// ApplyForJob creates a single application using the authenticated identity.
// The same record is visible to the recruiting workflow and the applicant.
func (s *Store) ApplyForJob(user models.User, roleID string) (models.CandidateRecord, bool, error) {
	return s.ApplyForJobWithATS(user, roleID, nil)
}

// ApplyForJobWithATS creates a single application and applies optional ATS screening results.
// When screening is provided, scores >= 75 shortlist the candidate for interview; scores < 75 reject.
func (s *Store) ApplyForJobWithATS(user models.User, roleID string, screening *models.ATSScreening) (models.CandidateRecord, bool, error) {
	return s.applyForJob(user, roleID, screening, nil)
}

func (s *Store) QueueApplication(user models.User, roleID string, task ScreeningTask) (models.CandidateRecord, bool, error) {
	return s.applyForJob(user, roleID, nil, &task)
}

func (s *Store) applyForJob(user models.User, roleID string, screening *models.ATSScreening, task *ScreeningTask) (models.CandidateRecord, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var job *models.InterviewTemplate
	for i := range s.templates {
		if s.templates[i].ID == roleID {
			job = &s.templates[i]
			break
		}
	}
	if job == nil || JobPostingState(*job, time.Now()) != "active" {
		return models.CandidateRecord{}, false, ErrNotFound
	}
	for _, c := range s.candidates {
		if c.RoleID == roleID && c.ApplicantID == user.ID {
			return c, false, nil
		}
	}
	now := time.Now().UTC().Format(time.RFC3339)
	rec := models.CandidateRecord{
		ApplicantID:   user.ID,
		HiringOwnerID: job.HiringOwnerID,
		ID:            auth.GenerateRandomID("cand"),
		Name:          user.Name,
		Email:         user.Email,
		RoleID:        roleID,
		RoleTitle:     job.RoleTitle,
		AppliedAt:     now,
		Status:        "New",
		Summary:       "Application received. Interview pending.",
		Strengths:     []string{},
		Improvements:  []string{},
		Transcript:    []models.TranscriptTurn{},
	}
	rec.Events = []models.ApplicationEvent{{Kind: "applied", At: now}}
	if screening != nil {
		applyScreening(&rec, screening, now)
	}
	if task != nil {
		if s.screenings == nil {
			s.screenings = make(map[string]ScreeningTask)
		}
		task.AvailableAt = time.Now().UTC()
		s.screenings[rec.ID] = *task
		rec.ATSDecision = "pending"
		rec.Summary = "ATS processing"
	}
	previous := s.candidates
	s.candidates = append([]models.CandidateRecord{rec}, s.candidates...)
	if err := s.persistLocked(); err != nil {
		s.candidates = previous
		delete(s.screenings, rec.ID)
		return models.CandidateRecord{}, false, err
	}
	return rec, true, nil
}

func (s *Store) MyApplications(email string, applicantID ...string) []models.CandidateRecord {
	s.mu.RLock()
	defer s.mu.RUnlock()
	result := make([]models.CandidateRecord, 0)
	for _, c := range s.candidates {
		if (len(applicantID) > 0 && c.ApplicantID == applicantID[0]) || (len(applicantID) == 0 && strings.EqualFold(c.Email, email)) {
			result = append(result, c)
		}
	}
	return result
}

// Later rounds also require a new invitation.
func interviewAccess(a models.CandidateRecord) bool {
	return passedScreening(a) && (a.InterviewSchedule != nil || interviewRound(a.InterviewRound) == 1)
}

func interviewRound(n int) int {
	if n < 1 {
		return 1
	}
	return n
}

func (s *Store) ScheduleInterview(id string, schedule models.InterviewSchedule, owner ...string) (models.CandidateRecord, error) {
	return s.scheduleRound(id, schedule, false, owner...)
}
func (s *Store) ScheduleNextInterview(id string, schedule models.InterviewSchedule, owner ...string) (models.CandidateRecord, error) {
	return s.scheduleRound(id, schedule, true, owner...)
}
func (s *Store) scheduleRound(id string, schedule models.InterviewSchedule, next bool, owner ...string) (models.CandidateRecord, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i, c := range s.candidates {
		if c.ID == id && passedScreening(c) && c.Status != "Rejected" && c.Status != "Hired" && ((next && (c.InterviewedAt != "" || c.InterviewTerminatedAt != "")) || (!next && c.InterviewedAt == "" && c.InterviewTerminatedAt == "")) && (len(owner) == 0 || c.HiringOwnerID == owner[0]) {
			updated := c
			kind := "scheduled"
			updated.InterviewRound = interviewRound(c.InterviewRound)
			if next {
				if c.InterviewedAt != "" {
					updated.PreviousRounds = append(append([]models.InterviewRoundResult{}, c.PreviousRounds...), models.InterviewRoundResult{
						Round: updated.InterviewRound, Schedule: c.InterviewSchedule, CompletedAt: c.InterviewedAt, OverallScore: c.OverallScore, Scores: c.Scores, Summary: c.Summary, Strengths: c.Strengths, Improvements: c.Improvements, IntegrityNote: c.IntegrityNote, Transcript: c.Transcript,
					})
				}
				updated.InterviewTerminatedAt = ""
				updated.InterviewRound++
				updated.InterviewedAt = ""
				updated.OverallScore = 0
				updated.Scores = models.CompetencyScores{}
				updated.Transcript = []models.TranscriptTurn{}
				updated.Strengths = nil
				updated.Improvements = nil
				updated.IntegrityNote = ""
				updated.Summary = "Next interview round scheduled."
				updated.IsNewSubmission = false
			} else if c.InterviewSchedule != nil {
				kind = "rescheduled"
			}
			updated.Events = appendApplicationEvent(c, models.ApplicationEvent{Kind: kind, At: time.Now().UTC().Format(time.RFC3339), StartsAt: schedule.StartsAt, Round: updated.InterviewRound})
			if c.InterviewSchedule == nil || *c.InterviewSchedule != schedule || next {
				updated.ReminderAttemptedAt = ""
				updated.ReminderDelivery = ""
			}
			updated.InterviewSchedule = &schedule
			s.candidates[i] = updated
			if err := s.persistLocked(); err != nil {
				s.candidates[i] = c
				return models.CandidateRecord{}, err
			}
			return updated, nil
		}
	}
	return models.CandidateRecord{}, ErrNotFound
}

// CareerProfileApplicant resolves only a real application submitted to this job owner.
func (s *Store) CareerProfileApplicant(recruiterID, applicationID string) (models.User, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if recruiterID == "" {
		return models.User{}, false
	}
	for _, application := range s.candidates {
		if application.ID != applicationID || application.HiringOwnerID != recruiterID || application.ApplicantID == "" {
			continue
		}
		for _, account := range s.users {
			if account.ID == application.ApplicantID && account.Role == "candidate" && !account.VerificationPending {
				return account.ToPublic(), true
			}
		}
		break
	}
	return models.User{}, false
}

// For legacy applications retain only dates known to the store. Never invent
// screening or hiring events. Copy the slice so a failed save can be rolled back.
func appendApplicationEvent(c models.CandidateRecord, event models.ApplicationEvent) []models.ApplicationEvent {
	events := append([]models.ApplicationEvent{}, c.Events...)
	if len(events) == 0 && c.AppliedAt != "" {
		events = append(events, models.ApplicationEvent{Kind: "applied", At: c.AppliedAt})
	}
	if len(events) == 0 || events[len(events)-1] != event {
		events = append(events, event)
	}
	return events
}

// Caller holds the store mutex. Final decisions revoke unfinished session access.
func (s *Store) interviewRoundAllowedLocked(session models.InterviewSession) bool {
	for _, a := range s.candidates {
		if a.ID == session.ApplicationID && a.ApplicantID == session.UserID && a.RoleID == session.RoleID && interviewRound(a.InterviewRound) == interviewRound(session.Round) && interviewAccess(a) && a.InterviewedAt == "" && a.InterviewTerminatedAt == "" && a.Status != "Rejected" && a.Status != "Hired" {
			return true
		}
	}
	return false
}

func passedScreening(a models.CandidateRecord) bool {
	return a.ATSDecision == "accepted" && a.ATSScore != nil && *a.ATSScore >= 75
}

func applyScreening(rec *models.CandidateRecord, screening *models.ATSScreening, now string) {
	score := screening.Score
	rec.ATSScore = &score
	rec.ATSMatchedSkills = append([]string(nil), screening.MatchedSkills...)
	rec.ATSMissingSkills = append([]string(nil), screening.MissingSkills...)
	rec.ATSRecommendations = append([]string(nil), screening.Recommendations...)
	if screening.ScreenedAt != "" {
		rec.ATSScreenedAt = screening.ScreenedAt
	} else {
		rec.ATSScreenedAt = now
	}
	if score >= 75 {
		rec.Status = "Shortlisted"
		rec.ATSDecision = "accepted"
		rec.Summary = fmt.Sprintf("ATS match score: %.1f/100 (threshold 75). Accepted for interview.", score)
	} else {
		rec.Status = "Rejected"
		rec.ATSDecision = "rejected"
		rec.Summary = fmt.Sprintf("ATS match score: %.1f/100 (threshold 75). Below interview threshold.", score)
	}
	if len(screening.MatchedSkills) > 0 {
		rec.Strengths = append([]string(nil), screening.MatchedSkills...)
	}
	if len(screening.MissingSkills) > 0 {
		rec.Improvements = append([]string(nil), screening.MissingSkills...)
	} else if len(screening.Recommendations) > 0 {
		rec.Improvements = append([]string(nil), screening.Recommendations...)
	}
	rec.Events = append(rec.Events, models.ApplicationEvent{Kind: "status", At: now, Status: rec.Status})
}
