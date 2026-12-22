package httpapi

import (
	"context"
	"log"
	"time"

	"defineai-backend/internal/models"
)

// Load only the signed-in candidate's profile. Older profiles may only have the uploaded PDF.
func (s *Server) interviewResume(ctx context.Context, userID string, opening bool) (*models.ResumeDocument, error) {
	if s.profiles == nil {
		return nil, nil
	}
	user := models.User{ID: userID, Role: "candidate"}
	p, err := s.profiles.Get(ctx, user)
	if err != nil {
		return nil, err
	}
	if p.ResumeJSON != nil || !opening || p.Resume == nil || s.workbench == nil || !s.workbench.HasATS() {
		return p.ResumeJSON, nil
	}
	ctx, cancel := context.WithTimeout(ctx, 55*time.Second)
	defer cancel()
	meta, file, err := s.profiles.Open(ctx, user, "resume")
	if err != nil {
		return nil, err
	}
	defer file.Close()
	result, err := s.workbench.Analyze(ctx, "extract", file, meta.Name, "")
	if err != nil {
		return nil, err
	}
	if result.Parsed == nil {
		return nil, nil
	}
	return s.cacheParsedResume(ctx, user, meta.Key, result.Parsed)
}

func (s *Server) cacheParsedResume(ctx context.Context, u models.User, key string, doc *models.ResumeDocument) (*models.ResumeDocument, error) {
	saved, err := s.profiles.CacheExtractedResume(ctx, u, key, *doc)
	if err != nil {
		log.Print("Could not cache extracted resume for interview")
		return nil, err
	}
	return saved.ResumeJSON, nil
}
