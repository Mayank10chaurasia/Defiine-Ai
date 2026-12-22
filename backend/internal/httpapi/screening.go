package httpapi

import (
	"context"
	"defineai-backend/internal/models"
	"defineai-backend/internal/store"
	"log"
	"time"
)

// The application and its retry time live in the same snapshot. The worker
// never holds the store lock while reading a PDF or waiting on the provider.
func (s *Server) RunScreenings(ctx context.Context) {
	if s.workbench == nil || !s.workbench.HasATS() || s.profiles == nil {
		return
	}
	ticker := time.NewTicker(3 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if err := s.processScreening(ctx, time.Now().UTC()); err != nil && ctx.Err() == nil {
				log.Printf("ATS worker: %v", err)
			}
		}
	}
}

func (s *Server) processScreening(ctx context.Context, now time.Time) error {
	if !s.store.HasDueScreening(now) {
		return nil
	}
	if err := s.store.RefreshFromDynamo(ctx); err != nil {
		return err
	}
	claim, err := s.store.ClaimScreening(now)
	if err != nil || claim == nil {
		return err
	}
	var score *models.ATSScreening
	if !claim.Cancelled {
		score = s.scoreSubmission(ctx, claim)
		if score == nil {
			log.Print("ATS unavailable, scheduling another attempt")
		}
	}
	if err = s.store.RefreshFromDynamo(ctx); err != nil {
		return err
	}
	record, done, err := s.store.FinishScreening(claim, score, time.Now().UTC())
	if err != nil || !done {
		return err
	}
	s.profiles.RemoveScreeningResume(claim.ResumeKey)
	if score != nil && record.ATSScore != nil && s.applicationMailer != nil {
		mailCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
		defer cancel()
		if err := s.applicationMailer.SendApplicationNotice(mailCtx, record.Email, record.RoleTitle, record.Status); err != nil {
			log.Print("ATS decision email delivery failed")
		}
	}
	return nil
}

func (s *Server) scoreSubmission(parent context.Context, claim *store.ScreeningClaim) *models.ATSScreening {
	ctx, cancel := context.WithTimeout(parent, 330*time.Second)
	defer cancel()
	file, err := s.profiles.OpenScreeningResume(ctx, claim.ResumeKey)
	if err != nil {
		return nil
	}
	defer file.Close()
	res, err := s.workbench.Analyze(ctx, "ats", file, claim.Filename, claim.Description)
	if err != nil || res.Score == nil || *res.Score < 0 || *res.Score > 100 {
		return nil
	}
	if res.Parsed != nil {
		_, _ = s.cacheParsedResume(ctx, claim.Applicant, claim.OriginalKey, res.Parsed)
	}
	return &models.ATSScreening{Score: *res.Score, MatchedSkills: res.MatchedSkills, MissingSkills: res.MissingSkills, Recommendations: res.Recommendations}
}
