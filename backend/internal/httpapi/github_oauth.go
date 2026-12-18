package httpapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"

	"defineai-backend/internal/store"
)

const (
	defaultGitHubAuthURI       = "https://github.com/login/oauth/authorize"
	defaultGitHubTokenURI      = "https://github.com/login/oauth/access_token"
	defaultGitHubUserURI       = "https://api.github.com/user"
	defaultGitHubUserEmailsURI = "https://api.github.com/user/emails"
	defaultGitHubRedirectURI   = "http://127.0.0.1:5173/signup"
)

// GitHubOAuthConfig holds GitHub OAuth App settings.
type GitHubOAuthConfig struct {
	ClientID      string
	ClientSecret  string
	AuthURI       string
	TokenURI      string
	UserURI       string
	UserEmailsURI string
	RedirectURI   string
	HTTPClient    *http.Client
}

// Enabled reports whether GitHub OAuth has a client ID and secret configured.
func (c GitHubOAuthConfig) Enabled() bool {
	return strings.TrimSpace(c.ClientID) != "" && strings.TrimSpace(c.ClientSecret) != ""
}

func (c GitHubOAuthConfig) withDefaults() GitHubOAuthConfig {
	if strings.TrimSpace(c.AuthURI) == "" {
		c.AuthURI = defaultGitHubAuthURI
	}
	if strings.TrimSpace(c.TokenURI) == "" {
		c.TokenURI = defaultGitHubTokenURI
	}
	if strings.TrimSpace(c.UserURI) == "" {
		c.UserURI = defaultGitHubUserURI
	}
	if strings.TrimSpace(c.UserEmailsURI) == "" {
		c.UserEmailsURI = defaultGitHubUserEmailsURI
	}
	if strings.TrimSpace(c.RedirectURI) == "" {
		c.RedirectURI = defaultGitHubRedirectURI
	}
	if c.HTTPClient == nil {
		c.HTTPClient = newOAuthHTTPClient()
	}
	return c
}

type githubClientSecretsFile struct {
	ClientID     string `json:"client_id"`
	ClientSecret string `json:"client_secret"`
	RedirectURI  string `json:"redirect_uri"`
}

// LoadGitHubOAuthConfig loads GitHub OAuth credentials from environment variables
// or an auto-discovered github_oauth*.json file in ../env or env.
func LoadGitHubOAuthConfig() GitHubOAuthConfig {
	disabled := strings.TrimSpace(os.Getenv("DISABLE_GITHUB_OAUTH"))
	if disabled == "1" || strings.EqualFold(disabled, "true") {
		return GitHubOAuthConfig{}
	}

	cfg := GitHubOAuthConfig{
		ClientID:     strings.TrimSpace(os.Getenv("GITHUB_OAUTH_CLIENT_ID")),
		ClientSecret: strings.TrimSpace(os.Getenv("GITHUB_OAUTH_CLIENT_SECRET")),
		RedirectURI:  strings.TrimSpace(os.Getenv("GITHUB_OAUTH_REDIRECT_URI")),
	}
	if cfg.Enabled() {
		return cfg.withDefaults()
	}

	candidates := []string{}
	if explicit := strings.TrimSpace(os.Getenv("GITHUB_OAUTH_CREDENTIALS_FILE")); explicit != "" {
		candidates = append(candidates, explicit)
	}
	for _, pattern := range []string{
		filepath.Join("..", "env", "github_oauth*.json"),
		filepath.Join("env", "github_oauth*.json"),
	} {
		if matches, err := filepath.Glob(pattern); err == nil {
			candidates = append(candidates, matches...)
		}
	}

	for _, path := range candidates {
		raw, err := os.ReadFile(path)
		if err != nil {
			continue
		}
		var parsed githubClientSecretsFile
		if err := json.Unmarshal(raw, &parsed); err != nil {
			continue
		}
		if strings.TrimSpace(parsed.ClientID) == "" || strings.TrimSpace(parsed.ClientSecret) == "" {
			continue
		}
		cfg.ClientID = strings.TrimSpace(parsed.ClientID)
		cfg.ClientSecret = strings.TrimSpace(parsed.ClientSecret)
		if cfg.RedirectURI == "" && strings.TrimSpace(parsed.RedirectURI) != "" {
			cfg.RedirectURI = strings.TrimSpace(parsed.RedirectURI)
		}
		return cfg.withDefaults()
	}

	return GitHubOAuthConfig{}
}

func (s *Server) handleGitHubOAuthStart(w http.ResponseWriter, r *http.Request) {
 s.startGitHubOAuth(w,r,"")
}
func(s *Server) handleGitHubLinkStart(w http.ResponseWriter,r *http.Request){
 u,sid,ok:=s.requireAuth(w,r);if !ok{return}
 if u.VerificationPending{writeError(w,403,"verification_required","Verify your email before connecting GitHub.");return}
 s.startGitHubOAuth(w,r,sid)
}
func(s *Server) startGitHubOAuth(w http.ResponseWriter,r *http.Request,linkSession string){
 w.Header().Set("Cache-Control","no-store")
	if !s.githubOAuth.Enabled() {
		writeJSON(w, http.StatusOK, map[string]any{
			"configured": false,
		})
		return
	}

	role := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("role")))
	if role != "recruiter" && role!="existing" {
		role = "candidate"
	}

	if linkSession!=""{role="existing"}
 state, err := s.signOAuthStateForProvider(role, "github",linkSession)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "oauth_state_failed", "Failed to initialize GitHub sign-in.")
		return
	}

	cfg := s.githubOAuth.withDefaults()
	u, err := url.Parse(cfg.AuthURI)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "oauth_config_error", "Invalid GitHub auth URI.")
		return
	}
	q := u.Query()
	q.Set("client_id", cfg.ClientID)
	q.Set("redirect_uri", cfg.RedirectURI)
	q.Set("scope", "read:user user:email")
	q.Set("state", state)
	u.RawQuery = q.Encode()

	writeJSON(w, http.StatusOK, map[string]any{
		"configured": true,
		"authUrl":    u.String(),
	})
}

func (s *Server) handleGitHubOAuthCallback(w http.ResponseWriter, r *http.Request) {
	if !s.githubOAuth.Enabled() {
		writeError(w, http.StatusServiceUnavailable, "github_oauth_unconfigured", "GitHub OAuth is not configured on the server.")
		return
	}

	var req googleCallbackRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Request body must be valid JSON.")
		return
	}
	if strings.TrimSpace(req.Code) == "" || strings.TrimSpace(req.State) == "" {
		writeError(w, http.StatusBadRequest, "missing_oauth_params", "Authorization code and state are required.")
		return
	}

	statePayload, err := s.verifyOAuthState(req.State)
	if err != nil || (statePayload.Provider != "" && statePayload.Provider != "github") {
		writeError(w, http.StatusBadRequest, "invalid_oauth_state", "GitHub sign-in session expired or is invalid. Please try again.")
		return
	}

 var linkUserID string
 if statePayload.LinkSession!=""{
  u,sid,ok:=s.requireAuth(w,r);if !ok{return}
  if sid!=statePayload.LinkSession||u.VerificationPending{writeError(w,403,"github_link_session_mismatch","Start GitHub linking from your current verified account.");return}
  linkUserID=u.ID
 }
	cfg := s.githubOAuth.withDefaults()
	form := url.Values{}
	form.Set("client_id", cfg.ClientID)
	form.Set("client_secret", cfg.ClientSecret)
	form.Set("code", strings.TrimSpace(req.Code))
	form.Set("redirect_uri", cfg.RedirectURI)

	tokenReq, err := http.NewRequestWithContext(r.Context(), http.MethodPost, cfg.TokenURI, strings.NewReader(form.Encode()))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "github_token_request_failed", "Failed to build GitHub token request.")
		return
	}
	tokenReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	tokenReq.Header.Set("Accept", "application/json")

	tokenResp, err := cfg.HTTPClient.Do(tokenReq)
	if err != nil {
		log.Printf("github oauth token request error: %v", err)
		writeError(w, http.StatusBadGateway, "github_token_exchange_failed", "Could not reach GitHub OAuth token endpoint.")
		return
	}
	defer tokenResp.Body.Close()

	tokenBody, _ := io.ReadAll(io.LimitReader(tokenResp.Body, 64*1024))
	if tokenResp.StatusCode != http.StatusOK {
		log.Printf("github oauth token rejected (status=%d): %s", tokenResp.StatusCode, string(tokenBody))
		writeError(w, http.StatusBadGateway, "github_token_rejected", fmt.Sprintf("GitHub rejected the authorization code (HTTP %d).", tokenResp.StatusCode))
		return
	}

	var tokenData struct {
		AccessToken string `json:"access_token"`
		Error       string `json:"error"`
		ErrorDesc   string `json:"error_description"`
	}
	if err := json.Unmarshal(tokenBody, &tokenData); err != nil || strings.TrimSpace(tokenData.AccessToken) == "" {
		msg := "GitHub returned an invalid token payload."
		if strings.TrimSpace(tokenData.ErrorDesc) != "" {
			msg = tokenData.ErrorDesc
		}
		writeError(w, http.StatusBadGateway, "github_token_invalid", msg)
		return
	}

	userReq, err := http.NewRequestWithContext(r.Context(), http.MethodGet, cfg.UserURI, nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "github_userinfo_request_failed", "Failed to build GitHub user request.")
		return
	}
	userReq.Header.Set("Authorization", "Bearer "+tokenData.AccessToken)
	userReq.Header.Set("Accept", "application/vnd.github+json")
	userReq.Header.Set("User-Agent", "Define.ai")

	userResp, err := cfg.HTTPClient.Do(userReq)
	if err != nil {
		writeError(w, http.StatusBadGateway, "github_userinfo_failed", "Could not fetch GitHub user profile.")
		return
	}
	defer userResp.Body.Close()

	userBody, _ := io.ReadAll(io.LimitReader(userResp.Body, 64*1024))
	if userResp.StatusCode != http.StatusOK {
		writeError(w, http.StatusBadGateway, "github_userinfo_rejected", "GitHub user profile request failed.")
		return
	}

	var profile struct {
 ID int64 `json:"id"`
		Name  string `json:"name"`
		Login string `json:"login"`
		Email string `json:"email"`
	}
	if err := json.Unmarshal(userBody, &profile); err != nil || profile.ID<=0 {
		writeError(w, http.StatusBadGateway, "github_profile_invalid", "GitHub returned an invalid user profile.")
		return
	}

	// Never link an account based on an unverified public profile email.
	email := ""
	{
		emailReq, err := http.NewRequestWithContext(r.Context(), http.MethodGet, cfg.UserEmailsURI, nil)
		if err == nil {
			emailReq.Header.Set("Authorization", "Bearer "+tokenData.AccessToken)
			emailReq.Header.Set("Accept", "application/vnd.github+json")
			emailReq.Header.Set("User-Agent", "Define.ai")
			if emailResp, err := cfg.HTTPClient.Do(emailReq); err == nil {
				defer emailResp.Body.Close()
				if emailResp.StatusCode == http.StatusOK {
					emailBody, _ := io.ReadAll(io.LimitReader(emailResp.Body, 64*1024))
					var emails []struct {
						Email    string `json:"email"`
						Primary  bool   `json:"primary"`
						Verified bool   `json:"verified"`
					}
					if json.Unmarshal(emailBody, &emails) == nil {
						for _, item := range emails {
							if item.Primary && item.Verified && strings.TrimSpace(item.Email) != "" {
								email = strings.TrimSpace(item.Email)
								break
							}
						}
						if email == "" {
							for _, item := range emails {
								if item.Verified && strings.TrimSpace(item.Email) != "" {
									email = strings.TrimSpace(item.Email)
									break
								}
							}
						}
					}
				}
			}
		}
	}

	if email == "" {
		writeError(w, http.StatusBadGateway, "github_profile_invalid", "GitHub did not return a verified email address. Verify your GitHub email and try again.")
		return
	}

	displayName := strings.TrimSpace(profile.Name)
	if displayName == "" {
		displayName = strings.TrimSpace(profile.Login)
	}

	if linkUserID!=""{
  user,err:=s.store.LinkGitHubAccount(linkUserID,statePayload.LinkSession,email,profile.ID)
  if err!=nil{
   if errors.Is(err,store.ErrGitHubLinkConflict){writeError(w,409,"github_link_conflict","GitHub must have a matching verified email and must not be linked to another account.");return}
   writeError(w,403,"github_link_failed","Unable to connect GitHub. Start again from Settings.");return
  }
  writeJSON(w,200,map[string]any{"user":user,"linked":true});return
 }
 token, user, err := s.store.UpsertOAuthUserWithProvider(displayName, email, statePayload.Role, "github",profile.ID)
	if err != nil {
		if errors.Is(err,store.ErrGitHubLinkConflict){writeError(w,409,"github_link_conflict","This GitHub account cannot sign in to the requested account.");return}
  if errors.Is(err,store.ErrOAuthAccountMissing){writeError(w,404,"oauth_account_missing","No account found for this email. Create a candidate or recruiter account first.");return}
		if errors.Is(err, store.ErrOAuthRoleMismatch) {
			writeError(w, http.StatusConflict, "oauth_role_mismatch", "This email is registered under a different account role. Select your original role to sign in.")
			return
		}
		writeError(w, http.StatusInternalServerError, "oauth_user_failed", "Failed to complete GitHub sign-in.")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"token": token,
		"user":  user,
	})
}
