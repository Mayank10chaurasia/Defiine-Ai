package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"log"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/internt/ai-interviewer-gateway/internal/models"
	"github.com/internt/ai-interviewer-gateway/internal/store"
	"github.com/internt/ai-interviewer-gateway/internal/worker"
)

type activeSession struct {
	mu              sync.Mutex
	record          models.SessionRecord
	currentQuestion string
	turnIndex       int
	interviewStage  string
	topicIndex      int
	followUpCount   int
	telemetryBuf    []models.TelemetrySample
	history         []map[string]string
	turns           []models.TurnRecord
}

type server struct {
	py       *worker.Client
	ddb      *store.DynamoStore
	mu       sync.RWMutex
	sessions map[string]*activeSession
	upgrader websocket.Upgrader
}

func newSessionID() string {
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	return "sess_" + hex.EncodeToString(b)
}

func validateCreateSession(req *models.CreateSessionRequest) string {
	if strings.TrimSpace(req.Recruiter.RoleTitle) == "" {
		return "recruiter.role_title is required"
	}
	if strings.TrimSpace(req.Candidate.FullName) == "" {
		return "candidate.full_name is required"
	}
	if req.Recruiter.MaxQuestions <= 0 {
		req.Recruiter.MaxQuestions = 5
	}
	if req.Recruiter.RequiredSkills == nil {
		req.Recruiter.RequiredSkills = []string{}
	}
	if req.Recruiter.NiceToHaveSkills == nil {
		req.Recruiter.NiceToHaveSkills = []string{}
	}
	if req.Recruiter.RubricQuestions == nil {
		req.Recruiter.RubricQuestions = []models.RubricQuestion{}
	}
	if req.Candidate.ClaimedSkills == nil {
		req.Candidate.ClaimedSkills = []string{}
	}
	if req.Candidate.Projects == nil {
		req.Candidate.Projects = []string{}
	}
	return ""
}

func resolveRubricContext(recruiter models.RecruiterProfile, turnIdx int) ([]string, string) {
	if turnIdx >= 0 && turnIdx < len(recruiter.RubricQuestions) {
		rq := recruiter.RubricQuestions[turnIdx]
		return rq.ExpectedConcepts, rq.ReferenceAnswer
	}
	return recruiter.RequiredSkills, ""
}

func (s *server) handleHealth(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 6*time.Second)
	defer cancel()

	pyHealth, pyErr := s.py.Health(ctx)
	ddbStatus := "connected"
	if s.ddb == nil {
		ddbStatus = "disabled"
	} else if err := s.ddb.Ping(ctx); err != nil {
		ddbStatus = "error: " + err.Error()
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"gateway":       "ok",
		"python_worker": pyHealth,
		"python_error":  errStr(pyErr),
		"dynamodb":      ddbStatus,
	})
}

func (s *server) handleCreateSession(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var req models.CreateSessionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid JSON: "+err.Error(), http.StatusBadRequest)
		return
	}
	if msg := validateCreateSession(&req); msg != "" {
		http.Error(w, msg, http.StatusBadRequest)
		return
	}

	sid := newSessionID()
	ctx, cancel := context.WithTimeout(r.Context(), 25*time.Second)
	defer cancel()

	plan, err := s.py.PlanInterview(ctx, worker.PlanInterviewRequest{
		SessionID: sid,
		Recruiter: req.Recruiter,
		Candidate: req.Candidate,
	})
	if err != nil {
		http.Error(w, "AI worker error: "+err.Error(), http.StatusBadGateway)
		return
	}

	rec := models.SessionRecord{
		SessionID:     sid,
		Status:        "IN_PROGRESS",
		CreatedAt:     time.Now().UTC().Format(time.RFC3339),
		Recruiter:     req.Recruiter,
		Candidate:     req.Candidate,
		PlannedTopics: plan.PlannedTopics,
	}

	as := &activeSession{
		record:          rec,
		currentQuestion: plan.OpeningText,
		turnIndex:       0,
		interviewStage:  "INTRO",
		topicIndex:      0,
		followUpCount:   0,
		history: []map[string]string{
			{"role": "assistant", "content": plan.OpeningText},
		},
	}

	s.mu.Lock()
	s.sessions[sid] = as
	s.mu.Unlock()

	if s.ddb != nil {
		go func() {
			if err := s.ddb.SaveSession(context.Background(), rec); err != nil {
				log.Printf("[DDB SaveSession] %v", err)
			}
		}()
	}

	writeJSON(w, http.StatusCreated, map[string]interface{}{
		"session_id":        sid,
		"opening_text":      plan.OpeningText,
		"opening_audio_b64": plan.OpeningAudioB64,
		"planned_topics":    plan.PlannedTopics,
		"model_used":        plan.ModelUsed,
	})
}

func (s *server) handleGetSession(w http.ResponseWriter, r *http.Request) {
	sid := strings.TrimPrefix(r.URL.Path, "/api/sessions/")
	if sid == "" {
		http.Error(w, "missing session_id", http.StatusBadRequest)
		return
	}

	s.mu.RLock()
	as, ok := s.sessions[sid]
	s.mu.RUnlock()
	if ok {
		as.mu.Lock()
		defer as.mu.Unlock()
		writeJSON(w, http.StatusOK, map[string]interface{}{
			"session": as.record,
			"turns":   as.turns,
		})
		return
	}

	if s.ddb != nil {
		sess, turns, err := s.ddb.GetSessionReport(r.Context(), sid)
		if err == nil {
			writeJSON(w, http.StatusOK, map[string]interface{}{
				"session": sess,
				"turns":   turns,
			})
			return
		}
	}
	http.Error(w, "session not found", http.StatusNotFound)
}

type wsInbound struct {
	Type               string                  `json:"type"`
	Sample             *models.TelemetrySample `json:"sample,omitempty"`
	Reason             string                  `json:"reason,omitempty"`
	FacesDetected      int                     `json:"faces_detected,omitempty"`
	TranscriptOverride string                  `json:"transcript_override,omitempty"`
	AudioB64           string                  `json:"audio_b64,omitempty"`
	AudioSampleRate    int                     `json:"audio_sample_rate,omitempty"`
	ResponseLatencyMs  int                     `json:"response_latency_ms,omitempty"`
}

func applyProctoringStrike(rec *models.SessionRecord, reason string) (terminated bool, msg string) {
	rec.WarningCount++
	if rec.WarningCount <= 2 {
		return false, "Warning " + string(rune('0'+rec.WarningCount)) + " of 2: " + reason + ". Please ensure you are alone and focused on the screen."
	}
	rec.Status = "TERMINATED_VIOLATION"
	rec.TerminationReason = "Exceeded 2 proctoring warnings (" + reason + ")"
	return true, "Interview terminated after exceeding 2 proctoring warnings: " + reason
}

func (s *server) handleWS(w http.ResponseWriter, r *http.Request) {
	sid := strings.TrimPrefix(r.URL.Path, "/ws/interview/")
	s.mu.RLock()
	as, ok := s.sessions[sid]
	s.mu.RUnlock()
	if !ok {
		http.Error(w, "session not found", http.StatusNotFound)
		return
	}

	conn, err := s.upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	defer conn.Close()

	for {
		_, raw, err := conn.ReadMessage()
		if err != nil {
			return
		}
		var msg wsInbound
		if err := json.Unmarshal(raw, &msg); err != nil {
			continue
		}

		switch msg.Type {
		case "telemetry":
			if msg.Sample != nil {
				as.mu.Lock()
				as.telemetryBuf = append(as.telemetryBuf, *msg.Sample)
				if len(as.telemetryBuf) > 120 {
					as.telemetryBuf = as.telemetryBuf[len(as.telemetryBuf)-120:]
				}
				as.mu.Unlock()

				// Persist anomalous proctoring events to DynamoDB asynchronously
				if s.ddb != nil && (msg.Sample.TabHidden || msg.Sample.ClipboardPaste || msg.Sample.FacesDetected > 1 || !msg.Sample.LookingAtScreen) {
					sampleCopy := *msg.Sample
					go func() {
						_ = s.ddb.SaveTelemetryEvent(context.Background(), sid, sampleCopy)
					}()
				}
			}

		case "proctoring_strike":
			reason := msg.Reason
			if reason == "" {
				reason = "multiple faces detected"
			}
			as.mu.Lock()
			if as.record.Status == "TERMINATED_VIOLATION" {
				as.mu.Unlock()
				continue
			}
			terminated, warnMsg := applyProctoringStrike(&as.record, reason)
			snap := as.record
			as.mu.Unlock()

			if s.ddb != nil {
				go func() {
					_ = s.ddb.SaveSession(context.Background(), snap)
				}()
			}

			if terminated {
				_ = conn.WriteJSON(map[string]interface{}{
					"type":          "terminated",
					"warning_count": snap.WarningCount,
					"max_warnings":  2,
					"reason":        snap.TerminationReason,
					"message":       warnMsg,
					"session":       snap,
				})
				return
			}
			_ = conn.WriteJSON(map[string]interface{}{
				"type":          "warning",
				"warning_count": snap.WarningCount,
				"max_warnings":  2,
				"message":       warnMsg,
				"session":       snap,
			})

		case "submit_turn":
			as.mu.Lock()
			if as.record.Status == "TERMINATED_VIOLATION" {
				as.mu.Unlock()
				continue
			}
			turnIdx := as.turnIndex
			currStage := as.interviewStage
			currTopicIdx := as.topicIndex
			currFollowUp := as.followUpCount
			currQ := as.currentQuestion
			recruiter := as.record.Recruiter
			candidate := as.record.Candidate
			telemetry := make([]models.TelemetrySample, len(as.telemetryBuf))
			copy(telemetry, as.telemetryBuf)
			as.telemetryBuf = nil
			history := make([]map[string]string, len(as.history))
			copy(history, as.history)
			as.mu.Unlock()

			sr := msg.AudioSampleRate
			if sr <= 0 {
				sr = 16000
			}
			lat := msg.ResponseLatencyMs
			if lat <= 0 {
				lat = 900
			}
			concepts, refAns := resolveRubricContext(recruiter, currTopicIdx)
			if concepts == nil {
				concepts = []string{}
			}

			ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
			res, err := s.py.ProcessTurn(ctx, worker.TurnProcessRequest{
				SessionID:           sid,
				TurnIndex:           turnIdx,
				InterviewStage:      currStage,
				TopicIndex:          currTopicIdx,
				FollowUpCount:       currFollowUp,
				Recruiter:           recruiter,
				Candidate:           candidate,
				CurrentQuestion:     currQ,
				ExpectedConcepts:    concepts,
				ReferenceAnswer:     refAns,
				AudioB64:            msg.AudioB64,
				AudioSampleRate:     sr,
				TranscriptOverride:  msg.TranscriptOverride,
				ResponseLatencyMs:   lat,
				Telemetry:           telemetry,
				ConversationHistory: history,
			})
			cancel()
			if err != nil {
				_ = conn.WriteJSON(map[string]interface{}{
					"type":  "error",
					"error": err.Error(),
				})
				continue
			}

			turnRec := models.TurnRecord{
				SessionID:  sid,
				TurnIndex:  turnIdx,
				Question:   currQ,
				Transcript: res.CleanedTranscript,
				Confidence: res.Confidence,
				Cheating:   res.Cheating,
				Score:      res.Score,
				NextAIText: res.NextAIText,
				LatencyMs:  res.LatencyMs,
				CreatedAt:  time.Now().UTC().Format(time.RFC3339),
			}

			as.mu.Lock()
			as.turns = append(as.turns, turnRec)
			as.turnIndex++
			as.interviewStage = res.NextStage
			as.topicIndex = res.NextTopicIndex
			as.followUpCount = res.NextFollowUpCount
			as.currentQuestion = res.NextAIText
			as.history = append(as.history,
				map[string]string{"role": "user", "content": res.CleanedTranscript},
				map[string]string{"role": "assistant", "content": res.NextAIText},
			)
			// Update running session aggregates
			var sumScore, sumConf, maxRisk float64
			for _, t := range as.turns {
				sumScore += t.Score.CombinedScore
				sumConf += t.Confidence.OverallConfidence
				if t.Cheating.RiskScore > maxRisk {
					maxRisk = t.Cheating.RiskScore
				}
			}
			n := float64(len(as.turns))
			as.record.OverallScore = round1(sumScore / n)
			as.record.ConfidenceAvg = round1(sumConf / n)
			as.record.CheatingRiskScore = round1(maxRisk)
			if res.ShouldEndInterview {
				as.record.Status = "COMPLETED"
			}
			sessSnapshot := as.record
			as.mu.Unlock()

			if s.ddb != nil {
				go func() {
					_ = s.ddb.SaveTurn(context.Background(), turnRec)
					_ = s.ddb.SaveSession(context.Background(), sessSnapshot)
				}()
			}

			_ = conn.WriteJSON(map[string]interface{}{
				"type":    "turn_result",
				"turn":    turnRec,
				"result":  res,
				"session": sessSnapshot,
			})
		}
	}
}

func round1(v float64) float64 {
	return float64(int(v*10+0.5)) / 10.0
}

func errStr(err error) string {
	if err == nil {
		return ""
	}
	return err.Error()
}

func writeJSON(w http.ResponseWriter, status int, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func loadDotEnv() {
	for _, p := range []string{".env", "../.env"} {
		data, err := os.ReadFile(p)
		if err != nil {
			continue
		}
		for _, line := range strings.Split(string(data), "\n") {
			line = strings.TrimSpace(line)
			if line == "" || strings.HasPrefix(line, "#") {
				continue
			}
			parts := strings.SplitN(line, "=", 2)
			if len(parts) == 2 && os.Getenv(strings.TrimSpace(parts[0])) == "" {
				_ = os.Setenv(strings.TrimSpace(parts[0]), strings.TrimSpace(parts[1]))
			}
		}
		return
	}
}

func main() {
	loadDotEnv()
	port := os.Getenv("GO_PORT")
	if port == "" {
		port = "8080"
	}
	pyURL := os.Getenv("PYTHON_WORKER_URL")
	if pyURL == "" {
		pyURL = "http://127.0.0.1:8001"
	}

	ddb, err := store.NewDynamoStore(context.Background())
	if err != nil {
		log.Printf("[WARN] DynamoDB init failed (%v) — running with in-memory store", err)
	}

	srv := &server{
		py:       worker.NewClient(pyURL),
		ddb:      ddb,
		sessions: make(map[string]*activeSession),
		upgrader: websocket.Upgrader{
			CheckOrigin: func(r *http.Request) bool { return true },
		},
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/api/health", srv.handleHealth)
	mux.HandleFunc("/api/sessions", srv.handleCreateSession)
	mux.HandleFunc("/api/sessions/", srv.handleGetSession)
	mux.HandleFunc("/ws/interview/", srv.handleWS)

	log.Printf("Go AI Interviewer Gateway listening on :%s (Python worker: %s)", port, pyURL)
	log.Fatal(http.ListenAndServe(":"+port, mux))
}
