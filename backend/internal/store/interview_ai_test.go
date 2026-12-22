package store

import (
	"context"
	"defineai-backend/internal/models"
	"os"
	"testing"
)

func TestATSUnlock(t *testing.T) {
	score := 75.0
	a := models.CandidateRecord{ATSDecision: "accepted", ATSScore: &score}
	if !interviewAccess(a) {
		t.Fatal("ATS pass did not unlock interview")
	}
	a.InterviewRound = 2
	if interviewAccess(a) {
		t.Fatal("ATS cannot unlock later rounds")
	}
	a.InterviewRound = 1
	a.InterviewSchedule = &models.InterviewSchedule{}
	score = 74
	if interviewAccess(a) {
		t.Fatal("below threshold")
	}
}

func TestWorkerInterview(t *testing.T) {
	url := os.Getenv("TEST_INTERVIEW_AI_URL")
	if url == "" {
		t.Skip("set TEST_INTERVIEW_AI_URL to a local offline worker")
	}
	score := 85.0
	s := Store{InterviewAIURL: url, templates: []models.InterviewTemplate{{ID: "job", RoleTitle: "Engineer", HiringOwnerID: "owner", Questions: []models.InterviewQuestion{{ID: "q", Prompt: "How do you test a service?", Competency: "technical", ExpectedSignals: []string{"unit tests"}}}}}, candidates: []models.CandidateRecord{{ID: "app", RoleID: "job", ApplicantID: "user", HiringOwnerID: "owner", ATSDecision: "accepted", ATSScore: &score, Status: "Shortlisted"}}}
	ctx := context.Background()
	sess, tpl, err := s.CreateInterview("user", "Alex", "example@example.test", "job", true)
	if err != nil {
		t.Fatal(err)
	}
	sess, err = s.OpenAIInterview(ctx, sess, tpl)
	if err != nil || sess.AIStage != "INTRO" {
		t.Fatal(err, sess.AIStage)
	}
	resumed, _, err := s.CreateInterview("user", "Alex", "example@example.test", "job", true)
	if err != nil || resumed.AIPrompt != sess.AIPrompt {
		t.Fatal("resume")
	}
	for i := 0; i < 5 && !sess.ReadyToComplete; i++ {
		result, err := s.RespondWithMedia(ctx, sess.ID, "I use unit tests and contract tests with a local service.", "tts", 5, Media{Samples: []map[string]any{{"timestamp_ms": 123, "faces_detected": 2}}})
		if err != nil {
			t.Fatal(err)
		}
		sess = result.Interview
	}
	_, record, _, _, err := s.CompleteInterview(sess.ID, "test", nil, true)
	if err != nil || record.ID != "app" || record.ATSScore == nil || len(record.Transcript) < 3 || !record.Transcript[0].Ungraded || record.Transcript[1].Ungraded || !record.Transcript[len(record.Transcript)-1].Ungraded {
		t.Fatal(err, "invalid transcript")
	}
	if _, _, err = s.CreateInterview("user", "Alex", "example@example.test", "job", true); err != ErrInterviewNotInvited {
		t.Fatal("completed interview reopened")
	}
}

func TestCountFollowUpsForCurrentTopic(t *testing.T) {
	s := models.InterviewSession{AIStage: "FOLLOW_UP", CurrentQuestionIndex: 1, Turns: []models.TranscriptTurn{{QuestionIndex: 0, IsFollowUp: true}, {QuestionIndex: 1}, {QuestionIndex: 1, IsFollowUp: true}}}
	if followUpCount(s) != 2 {
		t.Fatal("second follow-up not tracked")
	}
	s.AIStage = "TECHNICAL"
	if followUpCount(s) != 0 {
		t.Fatal("new topic did not reset follow-ups")
	}
}
