package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"testing"

	"defineai-backend/internal/store"
)

func newTestServer(t *testing.T, strictAuth bool) http.Handler {
	t.Helper()
	dataFile := filepath.Join(t.TempDir(), "api-store.json")
	st, err := store.New(dataFile, "test-secret-key")
	if err != nil {
		t.Fatalf("store.New failed: %v", err)
	}
	return NewServer(st, Config{StrictAuth: strictAuth}).Handler()
}

func doJSON(t *testing.T, h http.Handler, method, path, token string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode body: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestAuthAndRoleEnforcement(t *testing.T) {
	h := newTestServer(t, false)

	// Health
	res := doJSON(t, h, http.MethodGet, "/api/health", "", nil)
	if res.Code != http.StatusOK {
		t.Fatalf("health status = %d", res.Code)
	}

	// Register Candidate
	res = doJSON(t, h, http.MethodPost, "/api/auth/register", "", map[string]any{
		"name":     "Samira Patel",
		"email":    "samira@example.com",
		"password": "StrongPassword1!",
		"role":     "candidate",
	})
	if res.Code != http.StatusCreated {
		t.Fatalf("register status = %d body=%s", res.Code, res.Body.String())
	}
	var regResp struct {
		Token string `json:"token"`
		User  struct {
			ID   string `json:"id"`
			Role string `json:"role"`
		} `json:"user"`
	}
	_ = json.Unmarshal(res.Body.Bytes(), &regResp)
	if regResp.Token == "" || regResp.User.Role != "candidate" {
		t.Fatalf("unexpected register response: %s", res.Body.String())
	}

	// Duplicate email -> 409
	dup := doJSON(t, h, http.MethodPost, "/api/auth/register", "", map[string]any{
		"name":     "Samira Patel",
		"email":    "samira@example.com",
		"password": "StrongPassword1!",
		"role":     "candidate",
	})
	if dup.Code != http.StatusConflict {
		t.Fatalf("expected 409 Conflict, got %d", dup.Code)
	}

	// Candidate accessing recruiter endpoint -> 403 Forbidden
	forb := doJSON(t, h, http.MethodGet, "/api/recruiter/dashboard", regResp.Token, nil)
	if forb.Code != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for candidate, got %d", forb.Code)
	}

	// Logout revokes token
	out := doJSON(t, h, http.MethodPost, "/api/auth/logout", regResp.Token, nil)
	if out.Code != http.StatusOK {
		t.Fatalf("logout status = %d", out.Code)
	}
	meAfter := doJSON(t, h, http.MethodGet, "/api/auth/me", regResp.Token, nil)
	if meAfter.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 after logout, got %d", meAfter.Code)
	}

	// Login seeded recruiter -> 200 and can access dashboard
	login := doJSON(t, h, http.MethodPost, "/api/auth/login", "", map[string]any{
		"email":    "recruiter@define.ai",
		"password": "DefineRecruiter2026!",
	})
	if login.Code != http.StatusOK {
		t.Fatalf("recruiter login status = %d body=%s", login.Code, login.Body.String())
	}
	var loginResp struct {
		Token string `json:"token"`
	}
	_ = json.Unmarshal(login.Body.Bytes(), &loginResp)
	dash := doJSON(t, h, http.MethodGet, "/api/recruiter/dashboard", loginResp.Token, nil)
	if dash.Code != http.StatusOK {
		t.Fatalf("recruiter dashboard status = %d", dash.Code)
	}

	// OAuth Google (recruiter) & GitHub (candidate)
	oauthGoogle := doJSON(t, h, http.MethodPost, "/api/auth/oauth", "", map[string]any{
		"provider": "google",
		"role":     "recruiter",
	})
	if oauthGoogle.Code != http.StatusOK {
		t.Fatalf("oauth google status = %d body=%s", oauthGoogle.Code, oauthGoogle.Body.String())
	}
	oauthGithub := doJSON(t, h, http.MethodPost, "/api/auth/oauth", "", map[string]any{
		"provider": "github",
		"role":     "candidate",
	})
	if oauthGithub.Code != http.StatusOK {
		t.Fatalf("oauth github status = %d body=%s", oauthGithub.Code, oauthGithub.Body.String())
	}
}

func TestInterviewLifecycleAndPersistence(t *testing.T) {
	h := newTestServer(t, false)

	// Start interview
	start := doJSON(t, h, http.MethodPost, "/api/interviews", "", map[string]any{
		"candidateName":  "Jordan QA",
		"candidateEmail": "jordan.qa@example.com",
		"roleId":         "tpl-staff-go-platform",
	})
	if start.Code != http.StatusCreated {
		t.Fatalf("create interview status = %d body=%s", start.Code, start.Body.String())
	}
	var startResp struct {
		Interview struct {
			ID string `json:"id"`
		} `json:"interview"`
	}
	_ = json.Unmarshal(start.Body.Bytes(), &startResp)

	// Submit brief answer -> triggers follow_up
	resp1 := doJSON(t, h, http.MethodPost, "/api/interviews/"+startResp.Interview.ID+"/respond", "", map[string]any{
		"answer":          "We checked logs and restarted nodes.",
		"responseMode":    "tts",
		"durationSeconds": 18,
	})
	if resp1.Code != http.StatusOK {
		t.Fatalf("respond status = %d body=%s", resp1.Code, resp1.Body.String())
	}
	var r1 struct {
		NextAction string `json:"nextAction"`
	}
	_ = json.Unmarshal(resp1.Body.Bytes(), &r1)
	if r1.NextAction != "follow_up" {
		t.Fatalf("expected follow_up, got %q", r1.NextAction)
	}

	// Complete interview -> creates CandidateRecord
	comp := doJSON(t, h, http.MethodPost, "/api/interviews/"+startResp.Interview.ID+"/complete", "", map[string]any{})
	if comp.Code != http.StatusCreated {
		t.Fatalf("complete status = %d body=%s", comp.Code, comp.Body.String())
	}

	// Verify candidate appears in recruiter candidates list
	cands := doJSON(t, h, http.MethodGet, "/api/recruiter/candidates?q=Jordan%20QA", "", nil)
	if cands.Code != http.StatusOK {
		t.Fatalf("list candidates status = %d", cands.Code)
	}
	if !bytes.Contains(cands.Body.Bytes(), []byte("jordan.qa@example.com")) {
		t.Fatalf("expected persisted candidate in recruiter list: %s", cands.Body.String())
	}
}

func TestGoogleOAuthStartAndCallback(t *testing.T) {
	mockGoogle := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/token":
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"access_token":"mock-google-access-token"}`))
		case "/userinfo":
			if r.Header.Get("Authorization") != "Bearer mock-google-access-token" {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"name":"Priya Sharma","email":"priya.sharma@gmail.com","email_verified":true,"sub":"google-test-priya"}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockGoogle.Close()

	dataFile := filepath.Join(t.TempDir(), "oauth-store.json")
	st, err := store.New(dataFile, "test-secret-key")
	if err != nil {
		t.Fatalf("store.New failed: %v", err)
	}
	h := NewServer(st, Config{
		StrictAuth:       true,
		OAuthStateSecret: "test-oauth-state-secret",
		GoogleOAuth: GoogleOAuthConfig{
			ClientID:     "test-client-id.apps.googleusercontent.com",
			ClientSecret: "test-client-secret",
			AuthURI:      "https://accounts.google.com/o/oauth2/auth",
			TokenURI:     mockGoogle.URL + "/token",
			UserInfoURI:  mockGoogle.URL + "/userinfo",
			RedirectURI:  "http://127.0.0.1:5173/signup",
			HTTPClient:   mockGoogle.Client(),
		},
	}).Handler()

	// 1. Start Google OAuth for recruiter role
	startRes := doJSON(t, h, http.MethodGet, "/api/auth/google/start?role=recruiter", "", nil)
	if startRes.Code != http.StatusOK {
		t.Fatalf("google start status = %d body=%s", startRes.Code, startRes.Body.String())
	}
	var startBody struct {
		Configured bool   `json:"configured"`
		AuthURL    string `json:"authUrl"`
	}
	if err := json.Unmarshal(startRes.Body.Bytes(), &startBody); err != nil {
		t.Fatalf("unmarshal start: %v", err)
	}
	if !startBody.Configured || startBody.AuthURL == "" {
		t.Fatalf("expected configured=true and authUrl, got %+v", startBody)
	}
	parsedURL, err := url.Parse(startBody.AuthURL)
	if err != nil {
		t.Fatalf("invalid authUrl: %v", err)
	}
	state := parsedURL.Query().Get("state")
	if state == "" || parsedURL.Query().Get("redirect_uri") != "http://127.0.0.1:5173/signup" {
		t.Fatalf("unexpected authUrl params: %s", startBody.AuthURL)
	}

	// 2. Exchange code + state via callback
	cbRes := doJSON(t, h, http.MethodPost, "/api/auth/google/callback", "", map[string]any{
		"code":  "mock-auth-code",
		"state": state,
	})
	if cbRes.Code != http.StatusOK {
		t.Fatalf("google callback status = %d body=%s", cbRes.Code, cbRes.Body.String())
	}
	var cbBody struct {
		Token string `json:"token"`
		User  struct {
			Name  string `json:"name"`
			Email string `json:"email"`
			Role  string `json:"role"`
		} `json:"user"`
	}
	if err := json.Unmarshal(cbRes.Body.Bytes(), &cbBody); err != nil {
		t.Fatalf("unmarshal callback: %v", err)
	}
	if cbBody.Token == "" || cbBody.User.Email != "priya.sharma@gmail.com" || cbBody.User.Role != "recruiter" {
		t.Fatalf("unexpected callback user/token: %+v", cbBody)
	}

	// Choosing another role must not mutate the existing account or issue a token.
	wrongStart := doJSON(t, h, http.MethodGet, "/api/auth/google/start?role=candidate", "", nil)
	if wrongStart.Code != http.StatusOK {
		t.Fatalf("opposite-role OAuth start status = %d", wrongStart.Code)
	}
	var wrongBody struct {
		AuthURL string `json:"authUrl"`
	}
	if err := json.Unmarshal(wrongStart.Body.Bytes(), &wrongBody); err != nil {
		t.Fatal(err)
	}
	wrongURL, err := url.Parse(wrongBody.AuthURL)
	if err != nil || wrongURL.Query().Get("state") == "" {
		t.Fatalf("missing opposite-role OAuth state: %v", err)
	}
	wrongCallback := doJSON(t, h, http.MethodPost, "/api/auth/google/callback", "", map[string]any{"code": "mock-role-mismatch-code", "state": wrongURL.Query().Get("state")})
	if wrongCallback.Code != http.StatusConflict {
		t.Fatalf("expected role conflict, got %d: %s", wrongCallback.Code, wrongCallback.Body.String())
	}
	var originalUser struct {
		User struct {
			Role string `json:"role"`
		} `json:"user"`
	}
	originalMe := doJSON(t, h, http.MethodGet, "/api/auth/me", cbBody.Token, nil)
	if originalMe.Code != http.StatusOK || json.Unmarshal(originalMe.Body.Bytes(), &originalUser) != nil || originalUser.User.Role != cbBody.User.Role {
		t.Fatalf("existing role changed or session invalidated: %s", originalMe.Body.String())
	}

	// 3. Verify issued token works on /api/auth/me
	meRes := doJSON(t, h, http.MethodGet, "/api/auth/me", cbBody.Token, nil)
	if meRes.Code != http.StatusOK {
		t.Fatalf("/api/auth/me with google token status = %d", meRes.Code)
	}
}

type mockVerificationMailer struct {
	email string
	code  string
	token string
}

func (m *mockVerificationMailer) SendVerification(_ context.Context, email, code, token string) error {
	m.email = email
	m.code = code
	m.token = token
	return nil
}

func TestRegisterVerifyOTPAndLogin(t *testing.T) {
	dataFile := filepath.Join(t.TempDir(), "verify-store.json")
	st, err := store.New(dataFile, "test-secret-key")
	if err != nil {
		t.Fatalf("store.New failed: %v", err)
	}
	mailer := &mockVerificationMailer{}
	h := NewServer(st, Config{
		StrictAuth:          true,
		VerificationMailer:  mailer,
		RequireVerification: true,
	}).Handler()

	regRes := doJSON(t, h, http.MethodPost, "/api/auth/register", "", map[string]any{
		"name":     "Alex Candidate",
		"email":    "alex.candidate@example.com",
		"password": "StrongPassword123!",
		"role":     "candidate",
	})
	if regRes.Code != http.StatusCreated {
		t.Fatalf("register status = %d body=%s", regRes.Code, regRes.Body.String())
	}
	var regBody struct {
		Token string `json:"token"`
		User  struct {
			VerificationPending bool `json:"verificationPending"`
		} `json:"user"`
	}
	if err := json.Unmarshal(regRes.Body.Bytes(), &regBody); err != nil {
		t.Fatalf("unmarshal register: %v", err)
	}
	if regBody.Token == "" || !regBody.User.VerificationPending {
		t.Fatalf("expected pending user and token, got %+v", regBody)
	}
	if len(mailer.code) != 6 || len(mailer.token) != 64 {
		t.Fatalf("expected 6-digit OTP and 64-char link token, got code=%q tokenLen=%d", mailer.code, len(mailer.token))
	}

	// Protected routes must reject pending sessions while /api/auth/me allows checking status.
	appsPending := doJSON(t, h, http.MethodGet, "/api/candidate/applications", regBody.Token, nil)
	if appsPending.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for pending applications access, got %d", appsPending.Code)
	}

	otpRes := doJSON(t, h, http.MethodPost, "/api/auth/verification/otp", regBody.Token, map[string]any{
		"code": mailer.code,
	})
	if otpRes.Code != http.StatusOK {
		t.Fatalf("verify otp status = %d body=%s", otpRes.Code, otpRes.Body.String())
	}

	loginRes := doJSON(t, h, http.MethodPost, "/api/auth/login", "", map[string]any{
		"email":    "alex.candidate@example.com",
		"password": "StrongPassword123!",
	})
	if loginRes.Code != http.StatusOK {
		t.Fatalf("login after verify status = %d body=%s", loginRes.Code, loginRes.Body.String())
	}
	var loginBody struct {
		Token string `json:"token"`
		User  struct {
			VerificationPending bool `json:"verificationPending"`
		} `json:"user"`
	}
	_ = json.Unmarshal(loginRes.Body.Bytes(), &loginBody)
	if loginBody.Token == "" || loginBody.User.VerificationPending {
		t.Fatalf("expected verified login response, got %+v", loginBody)
	}

	appsVerified := doJSON(t, h, http.MethodGet, "/api/candidate/applications", loginBody.Token, nil)
	if appsVerified.Code != http.StatusOK {
		t.Fatalf("expected 200 for verified applications access, got %d body=%s", appsVerified.Code, appsVerified.Body.String())
	}
}

func TestGitHubOAuthStartAndCallback(t *testing.T) {
	mockGitHub := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/access_token":
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"access_token":"mock-github-access-token"}`))
		case "/user":
			if r.Header.Get("Authorization") != "Bearer mock-github-access-token" {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"id":12345,"name":"Dev Candidate","login":"devcand","email":""}`))
		case "/user/emails":
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`[{"email":"devcand@example.com","primary":true,"verified":true}]`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockGitHub.Close()

	dataFile := filepath.Join(t.TempDir(), "gh-oauth-store.json")
	st, err := store.New(dataFile, "test-secret-key")
	if err != nil {
		t.Fatalf("store.New failed: %v", err)
	}
	h := NewServer(st, Config{
		StrictAuth:       true,
		OAuthStateSecret: "test-oauth-state-secret",
		GitHubOAuth: GitHubOAuthConfig{
			ClientID:      "test-gh-client-id",
			ClientSecret:  "test-gh-client-secret",
			AuthURI:       "https://github.com/login/oauth/authorize",
			TokenURI:      mockGitHub.URL + "/access_token",
			UserURI:       mockGitHub.URL + "/user",
			UserEmailsURI: mockGitHub.URL + "/user/emails",
			RedirectURI:   "http://127.0.0.1:5173/signup",
			HTTPClient:    mockGitHub.Client(),
		},
	}).Handler()

	startRes := doJSON(t, h, http.MethodGet, "/api/auth/github/start?role=candidate", "", nil)
	if startRes.Code != http.StatusOK {
		t.Fatalf("github start status = %d body=%s", startRes.Code, startRes.Body.String())
	}
	var startBody struct {
		Configured bool   `json:"configured"`
		AuthURL    string `json:"authUrl"`
	}
	if err := json.Unmarshal(startRes.Body.Bytes(), &startBody); err != nil {
		t.Fatalf("unmarshal github start: %v", err)
	}
	if !startBody.Configured || startBody.AuthURL == "" {
		t.Fatalf("expected configured=true and authUrl, got %+v", startBody)
	}
	parsedURL, err := url.Parse(startBody.AuthURL)
	if err != nil {
		t.Fatalf("invalid github authUrl: %v", err)
	}
	state := parsedURL.Query().Get("state")
	if state == "" || parsedURL.Query().Get("redirect_uri") != "http://127.0.0.1:5173/signup" {
		t.Fatalf("unexpected github authUrl params: %s", startBody.AuthURL)
	}

	cbRes := doJSON(t, h, http.MethodPost, "/api/auth/github/callback", "", map[string]any{
		"code":  "mock-gh-code",
		"state": state,
	})
	if cbRes.Code != http.StatusOK {
		t.Fatalf("github callback status = %d body=%s", cbRes.Code, cbRes.Body.String())
	}
	var cbBody struct {
		Token string `json:"token"`
		User  struct {
			Email        string `json:"email"`
			Role         string `json:"role"`
			AuthProvider string `json:"authProvider"`
		} `json:"user"`
	}
	if err := json.Unmarshal(cbRes.Body.Bytes(), &cbBody); err != nil {
		t.Fatalf("unmarshal github callback: %v", err)
	}
	if cbBody.Token == "" || cbBody.User.Email != "devcand@example.com" || cbBody.User.Role != "candidate" || cbBody.User.AuthProvider != "github" {
		t.Fatalf("unexpected github callback user/token: %+v", cbBody)
	}

	// Choosing another role must not mutate the existing account or issue a token.
	wrongStart := doJSON(t, h, http.MethodGet, "/api/auth/github/start?role=recruiter", "", nil)
	if wrongStart.Code != http.StatusOK {
		t.Fatalf("opposite-role OAuth start status = %d", wrongStart.Code)
	}
	var wrongBody struct {
		AuthURL string `json:"authUrl"`
	}
	if err := json.Unmarshal(wrongStart.Body.Bytes(), &wrongBody); err != nil {
		t.Fatal(err)
	}
	wrongURL, err := url.Parse(wrongBody.AuthURL)
	if err != nil || wrongURL.Query().Get("state") == "" {
		t.Fatalf("missing opposite-role OAuth state: %v", err)
	}
	wrongCallback := doJSON(t, h, http.MethodPost, "/api/auth/github/callback", "", map[string]any{"code": "mock-role-mismatch-code", "state": wrongURL.Query().Get("state")})
	if wrongCallback.Code != http.StatusConflict {
		t.Fatalf("expected role conflict, got %d: %s", wrongCallback.Code, wrongCallback.Body.String())
	}
	var originalUser struct {
		User struct {
			Role string `json:"role"`
		} `json:"user"`
	}
	originalMe := doJSON(t, h, http.MethodGet, "/api/auth/me", cbBody.Token, nil)
	if originalMe.Code != http.StatusOK || json.Unmarshal(originalMe.Body.Bytes(), &originalUser) != nil || originalUser.User.Role != cbBody.User.Role {
		t.Fatalf("existing role changed or session invalidated: %s", originalMe.Body.String())
	}

	meRes := doJSON(t, h, http.MethodGet, "/api/auth/me", cbBody.Token, nil)
	if meRes.Code != http.StatusOK {
		t.Fatalf("/api/auth/me with github token status = %d", meRes.Code)
	}
}

func TestCancelPendingRegistrationEndpoint(t *testing.T) {
	st, err := store.New(filepath.Join(t.TempDir(), "cancel.json"), "cancel-test-secret")
	if err != nil {
		t.Fatal(err)
	}
	h := NewServer(st, Config{StrictAuth: true, RequireVerification: true, VerificationMailer: &mockVerificationMailer{}}).Handler()
	token, u, err := st.RegisterUser("Pending", "cancel-api@example.test", "ExamplePassword!", "candidate", "", true)
	if err != nil {
		t.Fatal(err)
	}
	if r := doJSON(t, h, http.MethodPost, "/api/auth/verification/cancel", "", nil); r.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous cancel status %d", r.Code)
	}
	if r := doJSON(t, h, http.MethodPost, "/api/auth/verification/cancel", token, nil); r.Code != http.StatusOK {
		t.Fatalf("cancel status %d: %s", r.Code, r.Body.String())
	}
	if r := doJSON(t, h, http.MethodGet, "/api/auth/me", token, nil); r.Code != http.StatusUnauthorized {
		t.Fatalf("cancelled session status %d", r.Code)
	}
	verifiedToken, _, err := st.RegisterUser("Verified", u.Email, "ExamplePassword!", "candidate", "", false)
	if err != nil {
		t.Fatal(err)
	}
	if r := doJSON(t, h, http.MethodPost, "/api/auth/verification/cancel", verifiedToken, nil); r.Code != http.StatusConflict {
		t.Fatalf("verified cancel status %d", r.Code)
	}
	if r := doJSON(t, h, http.MethodGet, "/api/auth/me", verifiedToken, nil); r.Code != http.StatusOK {
		t.Fatalf("verified session status %d", r.Code)
	}
}

func TestCreateGooglePasswordEndpoint(t *testing.T) {
	st, err := store.New(filepath.Join(t.TempDir(), "linked.json"), "link-test-secret")
	if err != nil {
		t.Fatal(err)
	}
	token, u, err := st.UpsertOAuthUser("Google Candidate", "linked@example.test", "candidate")
	if err != nil || u.HasPassword {
		t.Fatalf("initial OAuth account: %v", err)
	}
	h := NewServer(st, Config{StrictAuth: true}).Handler()
	password := map[string]string{"password": "ExampleLinkedPassword!"}
	if r := doJSON(t, h, http.MethodPost, "/api/auth/password/create", "", password); r.Code != 401 {
		t.Fatalf("anonymous status %d", r.Code)
	}
	if r := doJSON(t, h, http.MethodPost, "/api/auth/password/create", token, password); r.Code != 200 {
		t.Fatalf("create status %d: %s", r.Code, r.Body.String())
	}
	if r := doJSON(t, h, http.MethodPost, "/api/auth/password/create", token, password); r.Code != 409 {
		t.Fatalf("repeat status %d", r.Code)
	}
	_, signed, err := st.LoginUser(u.Email, password["password"])
	if err != nil || signed.ID != u.ID || !signed.HasPassword {
		t.Fatalf("password login failed: %v", err)
	}
	_, google, err := st.UpsertOAuthUser(u.Name, u.Email, u.Role)
	if err != nil || google.ID != u.ID || !google.HasPassword {
		t.Fatalf("OAuth link lost: %v", err)
	}
	reset, err := st.IssuePasswordReset(u.Email)
	if err != nil || reset == "" {
		t.Fatalf("linked password reset unavailable: %v", err)
	}
}

func TestCORSAllowsCommaSeparatedLoopbackOrigins(t *testing.T) {
	st, err := store.New(filepath.Join(t.TempDir(), "cors.json"), "cors-test-secret")
	if err != nil {
		t.Fatal(err)
	}
	h := NewServer(st, Config{
		StrictAuth: true,
		CORSOrigin: "http://127.0.0.1:5173, http://localhost:5173",
	}).Handler()

	for _, tc := range []struct {
		reqOrigin string
		wantAllow string
	}{
		{"http://127.0.0.1:5173", "http://127.0.0.1:5173"},
		{"http://localhost:5173", "http://localhost:5173"},
		{"https://evil.example", "http://127.0.0.1:5173"},
		{"", "http://127.0.0.1:5173"},
	} {
		req := httptest.NewRequest(http.MethodGet, "/api/health", nil)
		if tc.reqOrigin != "" {
			req.Header.Set("Origin", tc.reqOrigin)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if got := rec.Header().Get("Access-Control-Allow-Origin"); got != tc.wantAllow {
			t.Fatalf("Origin=%q: got Access-Control-Allow-Origin=%q, want %q", tc.reqOrigin, got, tc.wantAllow)
		}
	}
}
