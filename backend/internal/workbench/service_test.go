package workbench

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestAnalyzeUsesFastAPIATSMatchContract(t *testing.T) {
	fastAPI := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/ats/match" || r.Method != http.MethodPost {
			t.Fatalf("unexpected request %s %s", r.Method, r.URL.Path)
		}
		if r.Header.Get("X-API-Key") != "" || r.Header.Get("Authorization") != "" {
			t.Fatalf("credentials must not be sent to the unauthenticated ATS API")
		}
		if err := r.ParseMultipartForm(1 << 20); err != nil {
			t.Fatal(err)
		}
		if r.FormValue("job_text") != "Platform engineer" {
			t.Fatalf("wrong job text: %q", r.FormValue("job_text"))
		}
		file, _, err := r.FormFile("resume_file")
		if err != nil {
			t.Fatal(err)
		}
		defer file.Close()
		contents, err := io.ReadAll(file)
		if err != nil || string(contents) != "%PDF-test" {
			t.Fatalf("wrong resume payload: %q, %v", contents, err)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"status":"success","ats_score":{"overall_score":82.4,"matched_required_skills":["Go"],"missing_required_skills":["Kubernetes"]},"resume_data":{"full_name":"Asha Patel","summary":"Backend engineer","skills":["Go","SQL"]}}`))
	}))
	defer fastAPI.Close()

	svc := &Service{atsBaseURL: fastAPI.URL, client: &http.Client{Timeout: time.Second}}
	result, err := svc.Analyze(context.Background(), "ats", strings.NewReader("%PDF-test"), "resume.pdf", "Platform engineer")
	if err != nil {
		t.Fatal(err)
	}
	if result.Name != "Asha Patel" || result.Score == nil || *result.Score != 82.4 || len(result.MatchedSkills) != 1 || result.MatchedSkills[0] != "Go" {
		t.Fatalf("unexpected normalized result: %+v", result)
	}
}

func TestAnalyzeUsesFastAPIResumeExtractionContract(t *testing.T) {
	fastAPI := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/extract/resume" {
			t.Fatalf("wrong path: %s", r.URL.Path)
		}
		if err := r.ParseMultipartForm(1 << 20); err != nil {
			t.Fatal(err)
		}
		if _, _, err := r.FormFile("file"); err != nil {
			t.Fatal(err)
		}
		w.Header().Set("Content-Type", "application/json")
		if r.FormValue("save_output") != "false" {
			t.Fatalf("expected proxy extraction output saving to be disabled")
		}
		_, _ = w.Write([]byte(`{"status":"success","kind":"resume","data":{"full_name":"Asha Patel","skills":["Go"]}}`))
	}))
	defer fastAPI.Close()

	svc := &Service{atsBaseURL: fastAPI.URL, client: &http.Client{Timeout: time.Second}}
	result, err := svc.Analyze(context.Background(), "extract", strings.NewReader("%PDF-test"), "resume.pdf", "")
	if err != nil {
		t.Fatal(err)
	}
	if result.Name != "Asha Patel" || len(result.Skills) != 1 {
		t.Fatalf("unexpected extraction: %+v", result)
	}
}
