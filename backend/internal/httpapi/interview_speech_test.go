package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"defineai-backend/internal/models"
	"defineai-backend/internal/store"
)

func TestSpeechSessionBoundary(t *testing.T) {
	ai := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/ai/plan-interview":
			writeJSON(w, 200, map[string]string{"opening_text": "Hello"})
		case "/ai/tts":
			var in struct{ Text string }
			if decodeJSON(r, &in) != nil || in.Text != "Hello" {
				t.Error("must synthesize saved prompt")
			}
			writeJSON(w, 200, map[string]string{"audio_b64": "AAAA"})
		case "/ai/transcribe":
			writeJSON(w, 200, map[string]string{"text": "draft"})
		default:
			t.Error("unexpected inference")
		}
	}))
	defer ai.Close()
	st, err := store.New(filepath.Join(t.TempDir(), "sessions.json"), "speech-test-secret")
	if err != nil {
		t.Fatal(err)
	}
	st.InterviewAIURL = ai.URL
	token, u, err := st.RegisterUser("Candidate", "speech@example.test", "ExamplePassword!", "candidate", "", false)
	if err != nil {
		t.Fatal(err)
	}
	other, _, err := st.RegisterUser("Other", "other@example.test", "ExamplePassword!", "candidate", "", false)
	if err != nil {
		t.Fatal(err)
	}
	_, owner, err := st.RegisterUser("Recruiter", "owner@example.test", "ExamplePassword!", "recruiter", "Company", false)
	if err != nil {
		t.Fatal(err)
	}
	job, _, err := st.UpsertTemplate(models.InterviewTemplate{HiringOwnerID: owner.ID, RoleTitle: "Engineer", OpenPositions: 1, Questions: []models.InterviewQuestion{{Prompt: "Describe a project"}}})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err = st.ApplyForJobWithATS(u, job.ID, &models.ATSScreening{Score: 80}); err != nil {
		t.Fatal(err)
	}
	h := NewServer(st, Config{StrictAuth: true}).Handler()
	start := doJSON(t, h, "POST", "/api/interviews", token, map[string]string{"roleId": job.ID, "candidateName": u.Name, "candidateEmail": u.Email})
	var result struct{ Interview models.InterviewSession }
	if start.Code != 201 || json.Unmarshal(start.Body.Bytes(), &result) != nil {
		t.Fatal(start.Body.String())
	}
	base := "/api/interviews/" + result.Interview.ID + "/speech/"
	for _, tc := range []struct {
		op, key    string
		turn, code int
	}{{"speak", other, 0, 404}, {"speak", token, 1, 409}, {"speak", token, 0, 200}, {"transcribe", token, 0, 200}} {
		r := doJSON(t, h, "POST", base+tc.op, tc.key, map[string]any{"turn": tc.turn, "text": "override", "audioB64": "AAA="})
		if r.Code != tc.code {
			t.Fatalf("%s %d %s", tc.op, r.Code, r.Body.String())
		}
	}
	current, _, err := st.GetInterview(result.Interview.ID)
	if err != nil || len(current.Turns) != 0 {
		t.Fatal("caption advanced interview")
	}
}
