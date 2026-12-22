package httpapi

import (
	"defineai-backend/internal/models"
	"defineai-backend/internal/store"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"strings"
	"testing"
)

func TestGoogleLinkRequiresMatchingLiveAccount(t *testing.T) {
	const email = "link-google@example.test"
	verifiedEmail := email
	mock := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/token":
			json.NewEncoder(w).Encode(map[string]string{"access_token": "test-token"})
		case "/userinfo":
			if r.Header.Get("Authorization") != "Bearer test-token" {
				w.WriteHeader(401)
				return
			}
			json.NewEncoder(w).Encode(map[string]any{"sub": "stable-google-subject", "email": verifiedEmail, "name": "Google name", "email_verified": true})
		default:
			w.WriteHeader(404)
		}
	}))
	defer mock.Close()
	st, err := store.New(filepath.Join(t.TempDir(), "state.json"), "test-secret")
	if err != nil {
		t.Fatal(err)
	}
	token, original, err := st.RegisterUser("Native account", email, "ExamplePassword!", "recruiter", "Company", false)
	if err != nil {
		t.Fatal(err)
	}
	other, _, err := st.RegisterUser("Other", "other-google@example.test", "ExamplePassword!", "candidate", "", false)
	if err != nil {
		t.Fatal(err)
	}
	h := NewServer(st, Config{StrictAuth: true, OAuthStateSecret: "test-google-link-secret", GoogleOAuth: GoogleOAuthConfig{ClientID: "test-client", ClientSecret: "test-secret", TokenURI: mock.URL + "/token", UserInfoURI: mock.URL + "/userinfo", HTTPClient: mock.Client()}}).Handler()
	if rec := doJSON(t, h, http.MethodPost, "/api/auth/google/link", "", nil); rec.Code != 401 {
		t.Fatalf("unauthenticated start %d", rec.Code)
	}
	getState := func(method, path, token string) string {
		t.Helper()
		rec := doJSON(t, h, method, path, token, nil)
		if rec.Code != 200 {
			t.Fatalf("start %d %s", rec.Code, rec.Body.String())
		}
		var response struct {
			AuthURL string `json:"authUrl"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &response); err != nil {
			t.Fatal(err)
		}
		u, err := url.Parse(response.AuthURL)
		if err != nil || u.Query().Get("state") == "" {
			t.Fatal("missing state", err)
		}
		return u.Query().Get("state")
	}
	state := getState(http.MethodPost, "/api/auth/google/link", token)
	callback := func(token, state string) *httptest.ResponseRecorder {
		return doJSON(t, h, http.MethodPost, "/api/auth/google/callback", token, map[string]string{"state": state, "code": "mock-code"})
	}
	if rec := callback(other, state); rec.Code != 403 {
		t.Fatalf("cross-session link %d %s", rec.Code, rec.Body.String())
	}
	verifiedEmail = "other-google@example.test"
	if rec := callback(token, state); rec.Code != 409 {
		t.Fatalf("wrong email link %d %s", rec.Code, rec.Body.String())
	}
	verifiedEmail = email
	rec := callback(token, state)
	var response struct {
		Linked bool
		User   models.User
		Token  string
	}
	if rec.Code != 200 || json.Unmarshal(rec.Body.Bytes(), &response) != nil || !response.Linked || response.Token != "" || response.User.ID != original.ID || !response.User.GoogleConnected || !response.User.HasPassword || response.User.Role != original.Role || strings.Contains(rec.Body.String(), "stable-google-subject") {
		t.Fatalf("link response: %d %s", rec.Code, rec.Body.String())
	}
	state = getState(http.MethodGet, "/api/auth/google/start?role=existing", "")
	rec = callback("", state)
	if rec.Code != 200 || json.Unmarshal(rec.Body.Bytes(), &response) != nil || response.Token == "" || response.User.ID != original.ID || response.User.Role != original.Role || response.User.AuthProvider != original.AuthProvider {
		t.Fatalf("sign in: %d %s", rec.Code, rec.Body.String())
	}
	if _, _, err := st.LoginUser(email, "ExamplePassword!"); err != nil {
		t.Fatal("native login lost", err)
	}
}
