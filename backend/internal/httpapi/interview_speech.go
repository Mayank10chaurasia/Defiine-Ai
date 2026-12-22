package httpapi

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"time"
)

// Only the saved question can be synthesized. Draft captions never advance the session.
func (s *Server) handleInterviewSpeech(w http.ResponseWriter, r *http.Request) {
	user, ok := s.candidateUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	sess, _, err := s.store.GetInterview(id)
	if err != nil || sess.UserID != user.ID || sess.ApplicationID == "" {
		writeError(w, 404, "interview_not_found", "Interview not found.")
		return
	}
	if !s.store.CanStreamInterview(sess) || sess.AIPrompt == "" {
		writeError(w, 409, "inactive", "Interview unavailable.")
		return
	}
	var input struct {
		Turn  int    `json:"turn"`
		Audio string `json:"audioB64"`
	}
	if decodeJSON(r, &input) != nil || input.Turn != len(sess.Turns) {
		writeError(w, 409, "changed", "Question changed.")
		return
	}
	endpoint := "/ai/tts"
	payload := map[string]string{"text": sess.AIPrompt}
	if r.PathValue("operation") == "transcribe" {
		if len(input.Audio) > 256000 {
			writeError(w, 413, "audio_size", "Audio chunk too large.")
			return
		}
		pcm, err := base64.StdEncoding.DecodeString(input.Audio)
		if err != nil || len(pcm) == 0 || len(pcm)%2 != 0 {
			writeError(w, 400, "invalid_audio", "Expected PCM16.")
			return
		}
		endpoint = "/ai/transcribe"
		payload = map[string]string{"audio_b64": input.Audio}
	} else if r.PathValue("operation") != "speak" {
		http.NotFound(w, r)
		return
	}
	body, _ := json.Marshal(payload)
	req, err := http.NewRequestWithContext(r.Context(), "POST", s.store.InterviewAIURL+endpoint, bytes.NewReader(body))
	if err != nil {
		writeError(w, 503, "speech_service", "Speech unavailable.")
		return
	}
	req.Header.Set("Content-Type", "application/json")
	client := http.Client{Timeout: 10 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	resp, err := client.Do(req)
	if err != nil {
		writeError(w, 503, "speech_service", "Speech unavailable.")
		return
	}
	defer resp.Body.Close()
	var output struct {
		Text  string `json:"text"`
		Audio string `json:"audio_b64"`
	}
	if resp.StatusCode != 200 || json.NewDecoder(io.LimitReader(resp.Body, 8<<20)).Decode(&output) != nil {
		writeError(w, 503, "speech_service", "Speech unavailable.")
		return
	}
	if !s.store.CanStreamInterview(sess) {
		writeError(w, 409, "changed", "Question changed.")
		return
	}
	writeJSON(w, 200, output)
}
