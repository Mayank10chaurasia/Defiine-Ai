package main

import (
	"testing"

	"github.com/internt/ai-interviewer-gateway/internal/models"
)

func TestValidateCreateSession(t *testing.T) {
	req := models.CreateSessionRequest{}
	if msg := validateCreateSession(&req); msg == "" {
		t.Fatal("expected validation error for empty role_title")
	}

	req.Recruiter.RoleTitle = "Backend Engineer"
	if msg := validateCreateSession(&req); msg == "" {
		t.Fatal("expected validation error for empty candidate.full_name")
	}

	req.Candidate.FullName = "Aarav Sharma"
	if msg := validateCreateSession(&req); msg != "" {
		t.Fatalf("unexpected validation error: %s", msg)
	}
	if req.Recruiter.MaxQuestions != 5 {
		t.Fatalf("expected default MaxQuestions=5, got %d", req.Recruiter.MaxQuestions)
	}
}

func TestResolveRubricContext(t *testing.T) {
	rec := models.RecruiterProfile{
		RequiredSkills: []string{"Go", "DynamoDB"},
		RubricQuestions: []models.RubricQuestion{
			{
				ID:               "q1",
				Topic:            "Caching",
				ExpectedConcepts: []string{"TTL", "Eviction"},
				ReferenceAnswer:  "Use Redis with LRU eviction.",
			},
		},
	}
	concepts, ref := resolveRubricContext(rec, 0)
	if len(concepts) != 2 || concepts[0] != "TTL" || ref == "" {
		t.Fatalf("expected rubric concepts for turn 0, got %v, %q", concepts, ref)
	}
	concepts2, _ := resolveRubricContext(rec, 1)
	if len(concepts2) != 2 || concepts2[0] != "Go" {
		t.Fatalf("expected fallback to RequiredSkills for turn 1, got %v", concepts2)
	}
}

func TestApplyProctoringStrike(t *testing.T) {
	rec := models.SessionRecord{Status: "IN_PROGRESS"}

	term1, _ := applyProctoringStrike(&rec, "multiple faces detected")
	if term1 || rec.WarningCount != 1 || rec.Status != "IN_PROGRESS" {
		t.Fatalf("strike 1 should warn only, got term=%v count=%d status=%s", term1, rec.WarningCount, rec.Status)
	}

	term2, _ := applyProctoringStrike(&rec, "multiple faces detected")
	if term2 || rec.WarningCount != 2 || rec.Status != "IN_PROGRESS" {
		t.Fatalf("strike 2 should warn only, got term=%v count=%d status=%s", term2, rec.WarningCount, rec.Status)
	}

	term3, _ := applyProctoringStrike(&rec, "multiple faces detected")
	if !term3 || rec.WarningCount != 3 || rec.Status != "TERMINATED_VIOLATION" {
		t.Fatalf("strike 3 should terminate, got term=%v count=%d status=%s", term3, rec.WarningCount, rec.Status)
	}
}
