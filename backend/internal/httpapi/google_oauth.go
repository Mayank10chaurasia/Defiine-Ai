package httpapi

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"encoding/base64"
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
	"time"

	"defineai-backend/internal/store"
)

const (
	defaultGoogleAuthURI     = "https://accounts.google.com/o/oauth2/auth"
	defaultGoogleTokenURI    = "https://oauth2.googleapis.com/token"
	defaultGoogleUserInfoURI = "https://openidconnect.googleapis.com/v1/userinfo"
	defaultGoogleRedirectURI = "http://127.0.0.1:5173/signup"
)

// GoogleOAuthConfig holds Google OAuth 2.0 Web client settings.
type GoogleOAuthConfig struct {
	ClientID     string
	ClientSecret string
	AuthURI      string
	TokenURI     string
	UserInfoURI  string
	RedirectURI  string
	HTTPClient   *http.Client
}

// Enabled reports whether Google OAuth has a client ID and secret configured.
func (c GoogleOAuthConfig) Enabled() bool {
	return strings.TrimSpace(c.ClientID) != "" && strings.TrimSpace(c.ClientSecret) != ""
}

func (c GoogleOAuthConfig) withDefaults() GoogleOAuthConfig {
	if strings.TrimSpace(c.AuthURI) == "" {
		c.AuthURI = defaultGoogleAuthURI
	}
	if strings.TrimSpace(c.TokenURI) == "" {
		c.TokenURI = defaultGoogleTokenURI
	}
	if strings.TrimSpace(c.UserInfoURI) == "" {
		c.UserInfoURI = defaultGoogleUserInfoURI
	}
	if strings.TrimSpace(c.RedirectURI) == "" {
		c.RedirectURI = defaultGoogleRedirectURI
	}
	if c.HTTPClient == nil {
		c.HTTPClient = newOAuthHTTPClient()
	}
	return c
}

func newOAuthHTTPClient() *http.Client {
	rootCAs, err := x509.SystemCertPool()
	if err != nil || rootCAs == nil {
		rootCAs = x509.NewCertPool()
	}
	for _, envName := range []string{"SSL_CERT_FILE", "CURL_CA_BUNDLE"} {
		if certPath := strings.TrimSpace(os.Getenv(envName)); certPath != "" {
			if pemData, readErr := os.ReadFile(certPath); readErr == nil {
				rootCAs.AppendCertsFromPEM(pemData)
			}
		}
	}
	return &http.Client{
		Timeout: 10 * time.Second,
		Transport: &http.Transport{
			Proxy: http.ProxyFromEnvironment,
			TLSClientConfig: &tls.Config{
				RootCAs:    rootCAs,
				MinVersion: tls.VersionTLS12,
			},
		},
	}
}

type googleClientSecretsFile struct {
	Web *struct {
		ClientID     string   `json:"client_id"`
		ClientSecret string   `json:"client_secret"`
		AuthURI      string   `json:"auth_uri"`
		TokenURI     string   `json:"token_uri"`
		RedirectURIs []string `json:"redirect_uris"`
	} `json:"web"`
}

// LoadGoogleOAuthConfig loads Google OAuth credentials from environment variables
// or an auto-discovered client_secret_*.json file in ../env or env.
func LoadGoogleOAuthConfig() GoogleOAuthConfig {
	disabled := strings.TrimSpace(os.Getenv("DISABLE_GOOGLE_OAUTH"))
	if disabled == "1" || strings.EqualFold(disabled, "true") {
		return GoogleOAuthConfig{}
	}

	cfg := GoogleOAuthConfig{
		ClientID:     strings.TrimSpace(os.Getenv("GOOGLE_OAUTH_CLIENT_ID")),
		ClientSecret: strings.TrimSpace(os.Getenv("GOOGLE_OAUTH_CLIENT_SECRET")),
		RedirectURI:  strings.TrimSpace(os.Getenv("GOOGLE_OAUTH_REDIRECT_URI")),
	}
	if cfg.Enabled() {
		return cfg.withDefaults()
	}

	candidates := []string{}
	if explicit := strings.TrimSpace(os.Getenv("GOOGLE_OAUTH_CREDENTIALS_FILE")); explicit != "" {
		candidates = append(candidates, explicit)
	}
	for _, pattern := range []string{
		filepath.Join("..", "env", "client_secret_*.json"),
		filepath.Join("env", "client_secret_*.json"),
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
		var parsed googleClientSecretsFile
		if err := json.Unmarshal(raw, &parsed); err != nil || parsed.Web == nil {
			continue
		}
		if strings.TrimSpace(parsed.Web.ClientID) == "" || strings.TrimSpace(parsed.Web.ClientSecret) == "" {
			continue
		}
		cfg.ClientID = strings.TrimSpace(parsed.Web.ClientID)
		cfg.ClientSecret = strings.TrimSpace(parsed.Web.ClientSecret)
		cfg.AuthURI = strings.TrimSpace(parsed.Web.AuthURI)
		cfg.TokenURI = strings.TrimSpace(parsed.Web.TokenURI)
		if cfg.RedirectURI == "" && len(parsed.Web.RedirectURIs) > 0 {
			cfg.RedirectURI = strings.TrimSpace(parsed.Web.RedirectURIs[0])
		}
		return cfg.withDefaults()
	}

	return GoogleOAuthConfig{}
}

type oauthStatePayload struct {
 LinkSession string `json:"linkSession,omitempty"`
	Provider string `json:"provider,omitempty"`
	Role     string `json:"role"`
	Nonce    string `json:"nonce"`
	Exp      int64  `json:"exp"`
}

func (s *Server) signOAuthState(role string) (string, error) {
	return s.signOAuthStateForProvider(role, "google")
}

func (s *Server) signOAuthStateForProvider(role, provider string, linkSession ...string) (string, error) {
	nonceBytes := make([]byte, 16)
	if _, err := rand.Read(nonceBytes); err != nil {
		return "", err
	}
	payload := oauthStatePayload{
		Provider: provider,
		Role:     role,
		Nonce:    base64.RawURLEncoding.EncodeToString(nonceBytes),
		Exp:      time.Now().UTC().Add(10 * time.Minute).Unix(),
	}
	if len(linkSession)>0{payload.LinkSession=linkSession[0]}
	raw, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	encoded := base64.RawURLEncoding.EncodeToString(raw)
	mac := hmac.New(sha256.New, s.oauthStateSecret)
	mac.Write([]byte(encoded))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return encoded + "." + sig, nil
}

func (s *Server) verifyOAuthState(state string) (oauthStatePayload, error) {
	parts := strings.Split(strings.TrimSpace(state), ".")
	if len(parts) != 2 {
		return oauthStatePayload{}, errors.New("malformed oauth state")
	}
	encoded, sigPart := parts[0], parts[1]
	mac := hmac.New(sha256.New, s.oauthStateSecret)
	mac.Write([]byte(encoded))
	expected := mac.Sum(nil)
	got, err := base64.RawURLEncoding.DecodeString(sigPart)
	if err != nil || !hmac.Equal(got, expected) {
		return oauthStatePayload{}, errors.New("invalid oauth state signature")
	}
	raw, err := base64.RawURLEncoding.DecodeString(encoded)
	if err != nil {
		return oauthStatePayload{}, errors.New("invalid oauth state payload")
	}
	var payload oauthStatePayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		return oauthStatePayload{}, errors.New("unreadable oauth state")
	}
	if time.Now().UTC().Unix() > payload.Exp {
		return oauthStatePayload{}, errors.New("oauth state expired")
	}
	if payload.Role != "recruiter" && payload.Role!="existing" {
		payload.Role = "candidate"
	}
	return payload, nil
}

func (s *Server) handleGoogleOAuthStart(w http.ResponseWriter, r *http.Request) { s.startGoogleOAuth(w,r,"") }
func (s *Server) handleGoogleLinkStart(w http.ResponseWriter,r *http.Request){
 u,sid,ok:=s.requireAuth(w,r);if !ok{return}
 if u.VerificationPending{writeError(w,403,"verification_required","Verify your email before connecting Google.");return}
 if err:=s.store.CanLinkGoogle(u.ID,sid);err!=nil{writeError(w,403,"recent_authentication_required","Sign in again before connecting Google.");return}
 s.startGoogleOAuth(w,r,sid)
}
func (s *Server) startGoogleOAuth(w http.ResponseWriter, r *http.Request,linkSession string) {
 w.Header().Set("Cache-Control","no-store")
	if !s.googleOAuth.Enabled() {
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
 state, err := s.signOAuthStateForProvider(role,"google",linkSession)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "oauth_state_failed", "Failed to initialize Google sign-in.")
		return
	}

	cfg := s.googleOAuth.withDefaults()
	u, err := url.Parse(cfg.AuthURI)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "oauth_config_error", "Invalid Google auth URI.")
		return
	}
	q := u.Query()
	q.Set("client_id", cfg.ClientID)
	q.Set("redirect_uri", cfg.RedirectURI)
	q.Set("response_type", "code")
	q.Set("scope", "openid email profile")
	q.Set("access_type", "online")
	q.Set("prompt", "select_account")
	q.Set("state", state)
	u.RawQuery = q.Encode()

	writeJSON(w, http.StatusOK, map[string]any{
		"configured": true,
		"authUrl":    u.String(),
	})
}

type googleCallbackRequest struct {
	Code  string `json:"code"`
	State string `json:"state"`
}

func (s *Server) handleGoogleOAuthCallback(w http.ResponseWriter, r *http.Request) {
	if !s.googleOAuth.Enabled() {
		writeError(w, http.StatusServiceUnavailable, "google_oauth_unconfigured", "Google OAuth is not configured on the server.")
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
	if err != nil || (statePayload.Provider!=""&&statePayload.Provider!="google") {
		writeError(w, http.StatusBadRequest, "invalid_oauth_state", "Google sign-in session expired or is invalid. Please try again.")
		return
	}

 w.Header().Set("Cache-Control","no-store")
 var linkUserID string
 if statePayload.LinkSession!=""{
  u,sid,ok:=s.requireAuth(w,r);if !ok{return}
  if sid!=statePayload.LinkSession||u.VerificationPending{writeError(w,403,"google_link_session_mismatch","Start Google linking from your current verified account.");return}
  if err:=s.store.CanLinkGoogle(u.ID,sid);err!=nil{writeError(w,403,"recent_authentication_required","Sign in again before connecting Google.");return}
  linkUserID=u.ID
 }
 cfg := s.googleOAuth.withDefaults()
 form := url.Values{}
	form.Set("code", strings.TrimSpace(req.Code))
	form.Set("client_id", cfg.ClientID)
	form.Set("client_secret", cfg.ClientSecret)
	form.Set("redirect_uri", cfg.RedirectURI)
	form.Set("grant_type", "authorization_code")

	tokenResp, err := cfg.HTTPClient.PostForm(cfg.TokenURI, form)
	if err != nil {
		log.Printf("google oauth token request error: %v", err)
		writeError(w, http.StatusBadGateway, "google_token_exchange_failed", "Could not reach Google OAuth token endpoint.")
		return
	}
	defer tokenResp.Body.Close()

	tokenBody, _ := io.ReadAll(io.LimitReader(tokenResp.Body, 64*1024))
	if tokenResp.StatusCode != http.StatusOK {
		log.Printf("google oauth token rejected (status=%d)", tokenResp.StatusCode)
		writeError(w, http.StatusBadGateway, "google_token_rejected", fmt.Sprintf("Google rejected the authorization code (HTTP %d).", tokenResp.StatusCode))
		return
	}

	var tokenData struct {
		AccessToken string `json:"access_token"`
	}
	if err := json.Unmarshal(tokenBody, &tokenData); err != nil || strings.TrimSpace(tokenData.AccessToken) == "" {
		writeError(w, http.StatusBadGateway, "google_token_invalid", "Google returned an invalid token payload.")
		return
	}

	userReq, err := http.NewRequestWithContext(r.Context(), http.MethodGet, cfg.UserInfoURI, nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "google_userinfo_request_failed", "Failed to build Google userinfo request.")
		return
	}
	userReq.Header.Set("Authorization", "Bearer "+tokenData.AccessToken)

	userResp, err := cfg.HTTPClient.Do(userReq)
	if err != nil {
		writeError(w, http.StatusBadGateway, "google_userinfo_failed", "Could not fetch Google user profile.")
		return
	}
	defer userResp.Body.Close()

	userBody, _ := io.ReadAll(io.LimitReader(userResp.Body, 64*1024))
	if userResp.StatusCode != http.StatusOK {
		writeError(w, http.StatusBadGateway, "google_userinfo_rejected", "Google user profile request failed.")
		return
	}

	var profile struct {
		Name  string `json:"name"`
		Email string `json:"email"`
		EmailVerified bool `json:"email_verified"`
 Subject string `json:"sub"`
 HostedDomain string `json:"hd"`
	}
	if err := json.Unmarshal(userBody, &profile); err != nil || strings.TrimSpace(profile.Email) == "" || !profile.EmailVerified || strings.TrimSpace(profile.Subject)=="" {
		writeError(w, http.StatusBadGateway, "google_profile_invalid", "Google profile did not include a verified email address.")
		return
	}

	if linkUserID!=""{
  user,err:=s.store.LinkGoogleAccount(linkUserID,statePayload.LinkSession,profile.Email,profile.Subject)
  if errors.Is(err,store.ErrGoogleLinkConflict){writeError(w,409,"google_link_conflict","Google must have the same verified email and must not be connected to another account.");return}
  if errors.Is(err,store.ErrRecentAuthentication){writeError(w,403,"recent_authentication_required","Sign in again before connecting Google.");return}
  if err!=nil{writeError(w,500,"google_link_failed","Unable to connect Google. Please try again.");return}
  writeJSON(w,200,map[string]any{"user":user,"linked":true});return
 }
 // Google is authoritative for Gmail and managed Workspace mailboxes, not arbitrary third-party addresses.
 email:=strings.ToLower(strings.TrimSpace(profile.Email));domain:="";if i:=strings.LastIndex(email,"@");i>=0{domain=email[i+1:]}
 authoritative:=domain=="gmail.com"||domain=="googlemail.com"||(domain!=""&&strings.EqualFold(domain,strings.TrimSpace(profile.HostedDomain)))
 token, user, err := s.store.UpsertGoogleOAuthUser(profile.Name, profile.Email, statePayload.Role,profile.Subject,authoritative)
 if err != nil {
  if errors.Is(err,store.ErrGoogleLinkRequired){writeError(w,409,"google_link_required","Sign in with your existing account, verify your email, then connect Google in Security settings. For a new account, use email registration.");return}
  if errors.Is(err,store.ErrGoogleLinkConflict){writeError(w,409,"google_link_conflict","This Google account cannot sign in to the requested account.");return}
  if errors.Is(err,store.ErrOAuthAccountMissing){writeError(w,404,"oauth_account_missing","No account found for this email. Create a candidate or recruiter account first.");return}
		if errors.Is(err, store.ErrOAuthRoleMismatch) {
			writeError(w, http.StatusConflict, "oauth_role_mismatch", "This email is registered under a different account role. Select your original role to sign in.")
			return
		}
		writeError(w, http.StatusInternalServerError, "oauth_user_failed", "Failed to complete Google sign-in.")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"token": token,
		"user":  user,
	})
}
