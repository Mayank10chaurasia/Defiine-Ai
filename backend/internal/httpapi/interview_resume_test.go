package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"defineai-backend/internal/models"
	"defineai-backend/internal/profile"
	"defineai-backend/internal/store"
	"defineai-backend/internal/workbench"
)

func TestInterviewUsesOwnedDocuments(t *testing.T) {
	ctx := context.Background()
	root := t.TempDir()
	st, err := store.New(filepath.Join(root, "db.json"), "test-documents")
	if err != nil {
		t.Fatal(err)
	}
	repo, err := profile.NewDiskRepository(filepath.Join(root, "profiles"))
	if err != nil {
		t.Fatal(err)
	}
	blobs, err := profile.NewDiskBlobs(filepath.Join(root, "blobs"))
	if err != nil {
		t.Fatal(err)
	}
	service := profile.NewService(repo, blobs)
	token, u, err := st.RegisterUser("Alex", "owner@example.test", "ExamplePassword!", "candidate", "", false)
	if err != nil {
		t.Fatal(err)
	}
	_, hr, err := st.RegisterUser("Recruiter", "hr@example.test", "ExamplePassword!", "recruiter", "Company", false)
	if err != nil {
		t.Fatal(err)
	}
	upload := func() {
		if _, err := service.Upload(ctx, u, "resume", "cv.pdf", bytes.NewBufferString("%PDF-1.7 example")); err != nil {
			t.Fatal(err)
		}
	}
	upload()
	job, _, err := st.UpsertTemplate(models.InterviewTemplate{HiringOwnerID: hr.ID, RoleTitle: "Chartered Accountant", Description: "Perform inventory audits", OpenPositions: 1, Questions: []models.InterviewQuestion{{Prompt: "Describe an error", ExpectedSignals: []string{"trace evidence"}}}})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err = st.ApplyForJobWithATS(u, job.ID, &models.ATSScreening{Score: 88, MatchedSkills: []string{"Audit"}, MissingSkills: []string{"tax"}}); err != nil {
		t.Fatal(err)
	}
	worker := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/extract/resume":
			w.Header().Set("Content-Type", "application/json")
			w.Write([]byte(`{"data":{"full_name":"Alex","total_years_experience":4.5,"skills":[{"name":"Audit"}],"contact":{"email":"secret@example.test"},"projects":[{"name":"Inventory","url":"private-link"}],"work_experience":[{"title":"Associate","responsibilities":["Review ledgers"]}]}}`))
		case "/ai/plan-interview", "/ai/process-turn":
			var request map[string]any
			if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
				t.Error(err)
			}
			raw, _ := json.Marshal(request)
			for _, expected := range []string{"Perform inventory audits", "Inventory", "Review ledgers", "4.5", "tax", "trace evidence"} {
				if !strings.Contains(string(raw), expected) {
					t.Error("missing", expected)
				}
			}
			if strings.Contains(string(raw), "secret@example.test") || strings.Contains(string(raw), "private-link") {
				t.Error("contact details forwarded")
			}
			if r.URL.Path == "/ai/plan-interview" {
				writeJSON(w, 200, map[string]string{"opening_text": "Hello"})
			} else {
				w.Header().Set("Content-Type", "application/json")
				w.Write([]byte(`{"cleaned_transcript":"Intro","next_ai_text":"Which controls?","next_stage":"TECHNICAL","next_topic_index":0,"score":{"combined_score":100}}`))
			}
		default:
			t.Error(r.URL.Path)
		}
	}))
	defer worker.Close()
	st.InterviewAIURL = worker.URL
	h := NewServer(st, Config{Profiles: service, StrictAuth: true, Workbench: workbench.NewService(worker.URL, "")}).Handler()
	r := doJSON(t, h, "POST", "/api/interviews", token, map[string]string{"roleId": job.ID, "candidateName": u.Name, "candidateEmail": u.Email})
	var result struct{ Interview models.InterviewSession }
	if r.Code != 201 || json.Unmarshal(r.Body.Bytes(), &result) != nil || strings.Contains(r.Body.String(), "trace evidence") {
		t.Fatal("start", r.Code)
	}
	p, err := service.Get(ctx, u)
	if err != nil || p.ResumeJSON == nil {
		t.Fatal("not cached", err)
	}
	r = doJSON(t, h, "POST", "/api/interviews/"+result.Interview.ID+"/respond", token, map[string]string{"answer": "Intro", "responseMode": "tts"})
	if r.Code != 200 {
		t.Fatal("answer", r.Code)
	}
	upload()
	p, err = service.Get(ctx, u)
	if err != nil || p.ResumeJSON != nil {
		t.Fatal("stale cached resume")
	}
}
