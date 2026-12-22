// Package workbench is the authenticated adapter to independently deployed AI services.
package workbench

import (
	"bytes"
	"context"
	"defineai-backend/internal/models"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

var ErrUnavailable = errors.New("service not configured")
var ErrUpstream = errors.New("analysis service unavailable")

type ResumeResult struct {
	Parsed          *models.ResumeDocument `json:"-"`
	Name            string                 `json:"name,omitempty"`
	Summary         string                 `json:"summary,omitempty"`
	Skills          []string               `json:"skills"`
	Education       []string               `json:"education,omitempty"`
	Experience      []string               `json:"experience,omitempty"`
	Score           *float64               `json:"score,omitempty"`
	MatchedSkills   []string               `json:"matchedSkills,omitempty"`
	MissingSkills   []string               `json:"missingSkills,omitempty"`
	Recommendations []string               `json:"recommendations,omitempty"`
}
type Turn struct {
	Speaker string `json:"speaker"`
	Text    string `json:"text"`
}
type AgentRequest struct {
	Role  string `json:"role"`
	Turns []Turn `json:"turns"`
}
type AgentResult struct {
	Reply     string `json:"reply"`
	Completed bool   `json:"completed"`
}
type Service struct {
	atsBaseURL string
	agentURL   string
	client     *http.Client
}

// ATSInterviewThreshold is the minimum ATS score required to accept a candidate for interview.
const ATSInterviewThreshold = 75.0

// NewService constructs a workbench Service with explicit service URLs.
func NewService(atsBaseURL, agentURL string) *Service {
	return &Service{
		atsBaseURL: strings.TrimRight(strings.TrimSpace(atsBaseURL), "/"),
		agentURL:   strings.TrimSpace(agentURL),
		client:     &http.Client{Timeout: 50 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }},
	}
}

// HasATS reports whether a valid ATS service base URL is configured.
func (s *Service) HasATS() bool {
	if s == nil || s.atsBaseURL == "" {
		return false
	}
	_, err := validServiceURL(s.atsBaseURL)
	return err == nil
}

// FormatJobDescription builds a plain-text job description from an InterviewTemplate for ATS matching.
func FormatJobDescription(tpl models.InterviewTemplate) string {
	var parts []string
	if title := strings.TrimSpace(tpl.RoleTitle); title != "" {
		parts = append(parts, "Role: "+title)
	}
	if dept := strings.TrimSpace(tpl.Department); dept != "" {
		parts = append(parts, "Department: "+dept)
	}
	if seniority := strings.TrimSpace(tpl.Seniority); seniority != "" {
		parts = append(parts, "Seniority: "+seniority)
	}
	if loc := strings.TrimSpace(tpl.Location); loc != "" {
		parts = append(parts, "Location: "+loc)
	}
	if emp := strings.TrimSpace(tpl.EmploymentType); emp != "" {
		parts = append(parts, "Employment Type: "+emp)
	}
	if mode := strings.TrimSpace(tpl.WorkMode); mode != "" {
		parts = append(parts, "Work Mode: "+mode)
	}
	if exp := strings.TrimSpace(tpl.ExperienceRequired); exp != "" {
		parts = append(parts, "Experience Required: "+exp)
	}
	if edu := strings.TrimSpace(tpl.Education); edu != "" {
		parts = append(parts, "Education: "+edu)
	}
	if len(tpl.RequiredSkills) > 0 {
		parts = append(parts, "Required Skills: "+strings.Join(tpl.RequiredSkills, ", "))
	}
	if len(tpl.PreferredSkills) > 0 {
		parts = append(parts, "Preferred Skills: "+strings.Join(tpl.PreferredSkills, ", "))
	}
	if desc := strings.TrimSpace(tpl.Description); desc != "" {
		parts = append(parts, "Description:\n"+desc)
	}
	if len(tpl.Responsibilities) > 0 {
		parts = append(parts, "Responsibilities:\n- "+strings.Join(tpl.Responsibilities, "\n- "))
	}
	if len(tpl.Requirements) > 0 {
		parts = append(parts, "Requirements:\n- "+strings.Join(tpl.Requirements, "\n- "))
	}
	text := strings.TrimSpace(strings.Join(parts, "\n"))
	if text == "" {
		text = fmt.Sprintf("Role: %s", tpl.ID)
	}
	if len(text) > 12000 {
		text = text[:12000]
	}
	return text
}

// FromEnvironment configures the FastAPI service described in the ATS contract.
// AI_ATS_URL is the preferred base URL, e.g. http://127.0.0.1:8000. The legacy
// URL variables remain supported while existing deployments are migrated.
func FromEnvironment() *Service {
	return &Service{atsBaseURL: strings.TrimRight(firstEnv("AI_ATS_URL", "ATS_SERVICE_URL", "RESUME_EXTRACTOR_URL"), "/"), agentURL: strings.TrimSpace(os.Getenv("INTERVIEW_AGENT_URL")), client: &http.Client{Timeout: atsTimeout(), CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}
}

// ATS extraction performs two LLM calls before optional semantic scoring. Keep the
// backend deadline configurable and longer than a single model response.
func atsTimeout() time.Duration {
	seconds, err := strconv.Atoi(strings.TrimSpace(os.Getenv("AI_ATS_TIMEOUT_SECONDS")))
	if err != nil || seconds <= 0 || seconds > 300 {
		seconds = 300
	}
	return time.Duration(seconds) * time.Second
}
func firstEnv(names ...string) string {
	for _, name := range names {
		if value := strings.TrimSpace(os.Getenv(name)); value != "" {
			return value
		}
	}
	return ""
}
func validServiceURL(raw string) (*url.URL, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Host == "" || u.User != nil || u.Fragment != "" || (u.Scheme != "https" && !(u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1"))) {
		return nil, ErrUnavailable
	}
	return u, nil
}

func (s *Service) post(ctx context.Context, rawURL, contentType string, body io.Reader, out any) error {
	if s == nil {
		return ErrUnavailable
	}
	if _, err := validServiceURL(rawURL); err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, rawURL, body)
	if err != nil {
		return ErrUpstream
	}
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("Accept", "application/json")
	res, err := s.client.Do(req)
	if err != nil {
		return ErrUpstream
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return ErrUpstream
	}
	payload, err := io.ReadAll(io.LimitReader(res.Body, (1<<20)+1))
	if err != nil || len(payload) > 1<<20 || json.Unmarshal(payload, out) != nil {
		return ErrUpstream
	}
	return nil
}
func (s *Service) atsURL(path string) (string, error) {
	if s == nil || s.atsBaseURL == "" {
		return "", ErrUnavailable
	}
	base, err := validServiceURL(s.atsBaseURL)
	if err != nil {
		return "", err
	}
	base.Path = strings.TrimRight(base.Path, "/") + path
	return base.String(), nil
}

// Analyze translates the legacy application response to FastAPI's /api/extract/resume
// and /api/ats/match contracts.
func (s *Service) Analyze(ctx context.Context, kind string, file io.Reader, filename, description string) (ResumeResult, error) {
	var result ResumeResult
	path := "/api/extract/resume"
	if kind == "ats" {
		path = "/api/ats/match"
	}
	endpoint, err := s.atsURL(path)
	if err != nil {
		return result, err
	}
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	field := "file"
	if kind == "ats" {
		field = "resume_file"
	}
	filename = strings.TrimSpace(filename)
	if filename == "" {
		filename = "resume.pdf"
	}
	part, err := writer.CreateFormFile(field, filename)
	if err != nil {
		return result, ErrUpstream
	}
	if _, err = io.Copy(part, io.LimitReader(file, 10<<20)); err != nil {
		return result, ErrUpstream
	}
	if kind == "ats" {
		err = writer.WriteField("job_text", description)
	} else {
		err = writer.WriteField("save_output", "false")
	}
	if err != nil || writer.Close() != nil {
		return result, ErrUpstream
	}
	var response map[string]json.RawMessage
	if err = s.post(ctx, endpoint, writer.FormDataContentType(), &body, &response); err != nil {
		return result, err
	}
	if err = decodeResumeResponse(response, kind, &result); err != nil {
		return result, err
	}
	return result, nil
}
func decodeResumeResponse(response map[string]json.RawMessage, kind string, out *ResumeResult) error {
	resume := response
	if raw, ok := response["resume_data"]; ok {
		_ = json.Unmarshal(raw, &resume)
	} else if raw, ok := response["data"]; ok {
		_ = json.Unmarshal(raw, &resume)
	}
	decodeString(resume, "name", &out.Name)
	if out.Name == "" {
		decodeString(resume, "full_name", &out.Name)
	}
	decodeString(resume, "summary", &out.Summary)
	decodeStrings(resume, "skills", &out.Skills)
	decodeStrings(resume, "education", &out.Education)
	decodeStrings(resume, "experience", &out.Experience)
	if response["resume_data"] != nil || response["data"] != nil {
		raw := map[string]any{}
		for k, v := range resume {
			var value any
			if json.Unmarshal(v, &value) == nil {
				raw[k] = value
			}
		}
		if len(raw) > 0 {
			out.Parsed = &models.ResumeDocument{Summary: out.Summary, Skills: out.Skills, Raw: raw}
		}
	}
	if kind == "ats" {
		var score map[string]json.RawMessage
		if raw, ok := response["ats_score"]; !ok || json.Unmarshal(raw, &score) != nil {
			return ErrUpstream
		}
		var value float64
		if raw, ok := score["overall_score"]; !ok || string(raw) == "null" || json.Unmarshal(raw, &value) != nil || value < 0 || value > 100 {
			return ErrUpstream
		}
		out.Score = &value
		decodeStrings(score, "matched_required_skills", &out.MatchedSkills)
		var preferred []string
		decodeStrings(score, "matched_preferred_skills", &preferred)
		out.MatchedSkills = append(out.MatchedSkills, preferred...)
		decodeStrings(score, "missing_required_skills", &out.MissingSkills)
		decodeStrings(score, "recommendations", &out.Recommendations)
	}
	if out.Score == nil && out.Name == "" && out.Summary == "" && len(out.Skills) == 0 && len(out.Education) == 0 && len(out.Experience) == 0 {
		return ErrUpstream
	}
	return nil
}
func decodeString(payload map[string]json.RawMessage, field string, target *string) {
	if raw, ok := payload[field]; ok {
		_ = json.Unmarshal(raw, target)
	}
}
func decodeStrings(payload map[string]json.RawMessage, field string, target *[]string) {
	raw, ok := payload[field]
	if !ok {
		return
	}
	if json.Unmarshal(raw, target) == nil {
		return
	}
	var objects []map[string]json.RawMessage
	if json.Unmarshal(raw, &objects) == nil {
		for _, item := range objects {
			var value string
			for _, key := range []string{"name", "title", "institution", "description"} {
				decodeString(item, key, &value)
				if value != "" {
					*target = append(*target, value)
					break
				}
			}
		}
	}
}
func (s *Service) Agent(ctx context.Context, input AgentRequest) (AgentResult, error) {
	var out AgentResult
	if s == nil || s.agentURL == "" {
		return out, ErrUnavailable
	}
	body, err := json.Marshal(input)
	if err != nil {
		return out, ErrUpstream
	}
	err = s.post(ctx, s.agentURL, "application/json", bytes.NewReader(body), &out)
	if err == nil && (strings.TrimSpace(out.Reply) == "" || len(out.Reply) > 16000) {
		err = ErrUpstream
	}
	return out, err
}
