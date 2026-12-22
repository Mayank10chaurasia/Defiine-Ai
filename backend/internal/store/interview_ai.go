package store

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"math"
	"net/http"
	"strings"
	"time"

	"defineai-backend/internal/adaptive"
	"defineai-backend/internal/auth"
	"defineai-backend/internal/models"
)

var ErrAI = errors.New("interview service unavailable")
var ErrVoice = errors.New("speech not recognized")
var ErrChanged = errors.New("interview changed")

type Media struct {
	Audio   string           `json:"audioB64"`
	Samples []map[string]any `json:"telemetry"`
}

type aiReply struct {
	Opening    string `json:"opening_text"`
	Transcript string `json:"cleaned_transcript"`
	Next       string `json:"next_ai_text"`
	Stage      string `json:"next_stage"`
	Index      int    `json:"next_topic_index"`
	End        bool   `json:"should_end_interview"`
	Score      struct {
		Combined *float64 `json:"combined_score"`
		Feedback string   `json:"evaluator_feedback"`
	} `json:"score"`
	Observations struct {
		Flags []string `json:"flags"`
	} `json:"cheating"`
}

func (s *Store) aiCall(ctx context.Context, sess models.InterviewSession, t models.InterviewTemplate, answer string, media Media) (aiReply, error) {
	var out aiReply
	s.mu.RLock()
	company := "the hiring organization"
	skills, missing := []string{}, []string{}
	found := false
	for _, u := range s.users {
		if u.ID == t.HiringOwnerID && u.Company != "" {
			company = u.Company
			break
		}
	}
	for _, a := range s.candidates {
		if a.ID == sess.ApplicationID && a.ApplicantID == sess.UserID && a.RoleID == t.ID && a.HiringOwnerID == t.HiringOwnerID {
			found = true
			missing = append(missing, a.ATSMissingSkills...)
			skills = append(skills, a.ATSMatchedSkills...)
			break
		}
	}
	s.mu.RUnlock()
	if !found {
		return out, ErrInterviewNotInvited
	}
	var doc *models.ResumeDocument
	if s.InterviewResume != nil {
		var loadErr error
		doc, loadErr = s.InterviewResume(ctx, sess.UserID, sess.AIStage == "")
		if loadErr != nil {
			log.Print("Interview resume unavailable; using job and ATS context")
		}
	}
	rubric := []any{}
	for _, q := range t.Questions {
		rubric = append(rubric, map[string]any{"id": q.ID, "topic": q.Competency, "question_prompt": q.Prompt, "expected_concepts": append([]string{}, q.ExpectedSignals...)})
	}
	data := map[string]any{"session_id": sess.ID, "include_audio": false, "review_only": true,
		"candidate": candidateContext(sess, doc, skills, missing),
		"recruiter": map[string]any{"extra_context": map[string]any{"job": roleContext(t)}, "nice_to_have_skills": append([]string{}, t.PreferredSkills...), "company_name": company, "role_title": t.RoleTitle, "seniority": t.Seniority, "required_skills": append([]string{}, t.RequiredSkills...), "rubric_questions": rubric, "max_questions": len(rubric)}}
	path := "/ai/plan-interview"
	if sess.AIStage != "" {
		path = "/ai/process-turn"
		data["interview_stage"] = sess.AIStage
		data["turn_index"] = len(sess.Turns)
		data["topic_index"] = sess.CurrentQuestionIndex
		data["current_question"] = sess.AIPrompt
		data["follow_up_count"] = followUpCount(sess)
		data["max_follow_ups"] = 2
		if t.FollowUpDepth == "Deep Technical" {
			data["max_follow_ups"] = 3
		}
		if i := sess.CurrentQuestionIndex; i >= 0 && i < len(t.Questions) {
			data["expected_concepts"] = append([]string{}, t.Questions[i].ExpectedSignals...)
		}
		data["transcript_override"] = answer
		if media.Audio != "" {
			data["audio_b64"] = media.Audio
		}
		if len(media.Samples) > 0 {
			data["telemetry"] = media.Samples
		}
		history := []map[string]string{}
		scores := []int{}
		for _, turn := range sess.Turns {
			if !turn.Ungraded {
				scores = append(scores, turn.TurnScore)
			}
			history = append(history, map[string]string{"role": "assistant", "content": turn.Question}, map[string]string{"role": "user", "content": turn.CandidateAnswer})
		}
		data["conversation_history"] = history
		data["graded_scores"] = scores
	}
	body, err := json.Marshal(data)
	if err != nil {
		return out, ErrAI
	}
	req, err := http.NewRequestWithContext(ctx, "POST", s.InterviewAIURL+path, bytes.NewReader(body))
	if err != nil {
		return out, ErrAI
	}
	req.Header.Set("Content-Type", "application/json")
	client := http.Client{Timeout: 85 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	resp, err := client.Do(req)
	if err != nil {
		return out, ErrAI
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 || json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&out) != nil {
		return out, ErrAI
	}
	return out, nil
}

// Recheck authorization and the turn after inference, without holding the store lock during HTTP.
func (s *Store) commitAI(prior, next models.InterviewSession) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i, cur := range s.interviews {
		if cur.ID != prior.ID {
			continue
		}
		if !s.interviewRoundAllowedLocked(cur) {
			return ErrInterviewNotInvited
		}
		if cur.Status == "paused" {
			return ErrSessionPaused
		}
		if cur.Status == "terminated" {
			return ErrSessionTerminated
		}
		if cur.Status != "in_progress" || cur.AIStage != prior.AIStage || len(cur.Turns) != len(prior.Turns) {
			return ErrChanged
		}
		s.interviews[i] = next
		if err := s.persistLocked(); err != nil {
			s.interviews[i] = cur
			return err
		}
		return nil
	}
	return ErrNotFound
}

func (s *Store) OpenAIInterview(ctx context.Context, sess models.InterviewSession, t models.InterviewTemplate) (models.InterviewSession, error) {
	if s.InterviewAIURL == "" || sess.ApplicationID == "" || sess.AIStage != "" || len(sess.Turns) > 0 || sess.Status != "in_progress" {
		return sess, nil
	}
	reply, err := s.aiCall(ctx, sess, t, "", Media{})
	if err != nil || strings.TrimSpace(reply.Opening) == "" {
		return sess, ErrAI
	}
	next := sess
	next.AIStage = "INTRO"
	next.AIPrompt = reply.Opening
	return next, s.commitAI(sess, next)
}

func (s *Store) RespondWithMedia(ctx context.Context, id, answer, mode string, seconds int, media Media) (RespondResult, error) {
	sess, t, err := s.GetInterview(id)
	var res RespondResult
	if err != nil {
		return res, err
	}
	if sess.AIStage == "" {
		if s.InterviewAIURL != "" && sess.ApplicationID != "" && len(sess.Turns) == 0 {
			return res, ErrAI
		}
		if strings.TrimSpace(answer) == "" {
			return res, ErrVoice
		}
		return s.RespondInterview(id, answer, mode, seconds)
	}
	if sess.Status == "paused" {
		return res, ErrSessionPaused
	}
	if sess.Status == "terminated" {
		return res, ErrSessionTerminated
	}
	if sess.Status != "in_progress" || sess.ReadyToComplete {
		return res, ErrSessionCompleted
	}
	s.mu.RLock()
	allowed := s.interviewRoundAllowedLocked(sess)
	s.mu.RUnlock()
	if !allowed {
		return res, ErrInterviewNotInvited
	}
	reply, err := s.aiCall(ctx, sess, t, answer, media)
	if err != nil {
		return res, err
	}
	if strings.TrimSpace(reply.Transcript) == "" || reply.Transcript == "(No speech detected)" {
		return res, ErrVoice
	}
	if reply.Score.Combined == nil || *reply.Score.Combined < 0 || *reply.Score.Combined > 100 || strings.TrimSpace(reply.Next) == "" {
		return res, ErrAI
	}
	switch reply.Stage {
	case "TECHNICAL", "FOLLOW_UP":
		if reply.Index < 0 || reply.Index >= len(t.Questions) {
			return res, ErrAI
		}
	case "CANDIDATE_QA", "WRAP_UP":
		if reply.Index != len(t.Questions) {
			return res, ErrAI
		}
	default:
		return res, ErrAI
	}
	if reply.End != (reply.Stage == "WRAP_UP") {
		return res, ErrAI
	}
	turn := models.TranscriptTurn{ID: auth.GenerateRandomID("turn"), QuestionIndex: sess.CurrentQuestionIndex, Question: sess.AIPrompt, CandidateAnswer: reply.Transcript, IsFollowUp: sess.AIStage == "FOLLOW_UP", ResponseMode: mode, DurationSeconds: seconds, Timestamp: time.Now().UTC().Format(time.RFC3339), Ungraded: sess.AIStage == "INTRO" || sess.AIStage == "CANDIDATE_QA", Observations: reply.Observations.Flags}
	if !turn.Ungraded {
		turn.TurnScore = int(math.Round(*reply.Score.Combined))
		turn.RubricSignal = reply.Score.Feedback
	}
	next := sess
	next.Turns = append(append([]models.TranscriptTurn{}, sess.Turns...), turn)
	next.AIPrompt = reply.Next
	next.AIStage = reply.Stage
	next.CurrentQuestionIndex = reply.Index
	next.ReadyToComplete = reply.End
	next.ActiveFollowUp = nil
	res = RespondResult{Turn: turn, Evaluation: models.TurnEvaluation{TurnScore: turn.TurnScore}, NextQuestionIndex: reply.Index + 1, NextAction: "next_question"}
	if reply.End {
		res.NextAction = "ready_to_complete"
	} else {
		res.NextQuestion = &models.InterviewQuestion{Prompt: reply.Next}
		if reply.Stage == "FOLLOW_UP" {
			res.NextAction = "follow_up"
			next.ActiveFollowUp = &models.ActiveFollowUp{Prompt: reply.Next}
			res.FollowUp = next.ActiveFollowUp
		}
	}
	res.Interview = next
	return res, s.commitAI(sess, next)
}

func finalEvaluation(t models.InterviewTemplate, turns []models.TranscriptTurn) models.FinalInterviewEvaluation {
	graded := make([]models.TranscriptTurn, 0, len(turns))
	for _, turn := range turns {
		if !turn.Ungraded {
			graded = append(graded, turn)
		}
	}
	return adaptive.BuildFinalEvaluation(t, graded)
}

func (s *Store) CanStreamInterview(snapshot models.InterviewSession) bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, cur := range s.interviews {
		if cur.ID == snapshot.ID {
			return cur.UserID == snapshot.UserID && cur.Status == "in_progress" && !cur.ReadyToComplete && len(cur.Turns) == len(snapshot.Turns) && s.interviewRoundAllowedLocked(cur)
		}
	}
	return false
}
