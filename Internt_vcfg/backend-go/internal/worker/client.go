package worker

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/internt/ai-interviewer-gateway/internal/models"
)

type Client struct {
	baseURL    string
	httpClient *http.Client
}

func NewClient(baseURL string) *Client {
	return &Client{
		baseURL: baseURL,
		httpClient: &http.Client{
			Timeout: 60 * time.Second,
		},
	}
}

type PlanInterviewRequest struct {
	SessionID string                  `json:"session_id"`
	Recruiter models.RecruiterProfile `json:"recruiter"`
	Candidate models.CandidateProfile `json:"candidate"`
}

type PlanInterviewResponse struct {
	OpeningText     string   `json:"opening_text"`
	OpeningAudioB64 string   `json:"opening_audio_b64,omitempty"`
	PlannedTopics   []string `json:"planned_topics"`
	ModelUsed       string   `json:"model_used"`
}

type TurnProcessRequest struct {
	SessionID           string                   `json:"session_id"`
	TurnIndex           int                      `json:"turn_index"`
	InterviewStage      string                   `json:"interview_stage"`
	TopicIndex          int                      `json:"topic_index"`
	FollowUpCount       int                      `json:"follow_up_count"`
	Recruiter           models.RecruiterProfile  `json:"recruiter"`
	Candidate           models.CandidateProfile  `json:"candidate"`
	CurrentQuestion     string                   `json:"current_question"`
	ExpectedConcepts    []string                 `json:"expected_concepts"`
	ReferenceAnswer     string                   `json:"reference_answer"`
	AudioB64            string                   `json:"audio_b64,omitempty"`
	AudioSampleRate     int                      `json:"audio_sample_rate"`
	TranscriptOverride  string                   `json:"transcript_override,omitempty"`
	ResponseLatencyMs   int                      `json:"response_latency_ms"`
	Telemetry           []models.TelemetrySample `json:"telemetry"`
	ConversationHistory []map[string]string      `json:"conversation_history"`
}

type TurnProcessResponse struct {
	CleanedTranscript  string                     `json:"cleaned_transcript"`
	NoiseRemoved       bool                       `json:"noise_removed"`
	Confidence         models.ConfidenceBreakdown `json:"confidence"`
	Cheating           models.CheatingBreakdown   `json:"cheating"`
	Score              models.ScoreBreakdown      `json:"score"`
	NextAIText         string                     `json:"next_ai_text"`
	NextAIAudioB64     string                     `json:"next_ai_audio_b64,omitempty"`
	NextQuestionTopic  string                     `json:"next_question_topic"`
	NextStage          string                     `json:"next_stage"`
	NextTopicIndex     int                        `json:"next_topic_index"`
	NextFollowUpCount  int                        `json:"next_follow_up_count"`
	ShouldEndInterview bool                       `json:"should_end_interview"`
	FastLLMModel       string                     `json:"fast_llm_model"`
	AIThinking         string                     `json:"ai_thinking"`
	BenchModelsUsed    []string                   `json:"bench_models_used"`
	SafetyFlags        []string                   `json:"safety_flags"`
	LatencyMs          int                        `json:"latency_ms"`
}

func (c *Client) Health(ctx context.Context) (map[string]interface{}, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.baseURL+"/health", nil)
	if err != nil {
		return nil, err
	}
	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	var out map[string]interface{}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return nil, err
	}
	return out, nil
}

func (c *Client) PlanInterview(ctx context.Context, payload PlanInterviewRequest) (*PlanInterviewResponse, error) {
	var out PlanInterviewResponse
	if err := c.postJSON(ctx, "/ai/plan-interview", payload, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) ProcessTurn(ctx context.Context, payload TurnProcessRequest) (*TurnProcessResponse, error) {
	var out TurnProcessResponse
	if err := c.postJSON(ctx, "/ai/process-turn", payload, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) postJSON(ctx context.Context, path string, body interface{}, out interface{}) error {
	raw, err := json.Marshal(body)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+path, bytes.NewReader(raw))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := c.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("worker %s returned %d: %s", path, resp.StatusCode, string(b))
	}
	return json.NewDecoder(resp.Body).Decode(out)
}
