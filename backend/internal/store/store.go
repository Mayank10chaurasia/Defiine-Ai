package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"defineai-backend/internal/adaptive"
	"defineai-backend/internal/auth"
	"defineai-backend/internal/models"
)

var (
	ErrNotFound           = errors.New("not found")
	ErrEmailExists        = errors.New("email already registered")
	ErrOAuthRoleMismatch  = errors.New("email registered under a different account role")
 ErrOAuthAccountMissing=errors.New("no registered account for this email")
	ErrBadCredentials     = errors.New("invalid email or password")
	ErrOAuthAccountGoogle = errors.New("account created via Google sign-in")
	ErrOAuthAccountGitHub = errors.New("account created via GitHub sign-in")
	ErrSessionCompleted   = errors.New("interview session already completed")
	ErrLastTemplate     = errors.New("cannot delete the last remaining template")
	ErrNoTurns          = errors.New("at least one response is required to complete an interview")
)

type snapshot struct {
	Screenings map[string]ScreeningTask `json:"screenings,omitempty"`
	Version       int                        `json:"version"`
	AuthSecret    string                     `json:"authSecret"`
	Users         []models.StoredUser        `json:"users"`
	Sessions      []models.AuthSession       `json:"sessions"`
	Templates     []models.InterviewTemplate `json:"templates"`
	Candidates    []models.CandidateRecord   `json:"candidates"`
	Interviews    []models.InterviewSession  `json:"interviews"`
	ContactMessages []models.ContactMessage  `json:"contactMessages,omitempty"`
	VoiceSettings models.VoiceSettings       `json:"voiceSettings"`
}

// Store provides thread-safe, atomically persisted state for Define.ai.
type Store struct {
 InterviewAIURL string
 InterviewResume func(context.Context,string,bool)(*models.ResumeDocument,error)
	mu              sync.RWMutex
	dataFile        string
	authSecret      string
	dynamo          *DynamoBackend
	dynamoTimestamp    string
	screenings         map[string]ScreeningTask
	authSecretOverride string
	users           []models.StoredUser
	sessions        map[string]models.AuthSession
	templates       []models.InterviewTemplate
	candidates      []models.CandidateRecord
	interviews      []models.InterviewSession
	contactMessages []models.ContactMessage
	voiceSettings   models.VoiceSettings
}

// New initializes a Store backed by dataFile (creating seed state if missing).
func New(dataFile, envAuthSecret string) (*Store, error) {
	return NewWithDynamo(dataFile, envAuthSecret, DynamoConfig{})
}

// NewWithDynamo initializes a Store backed by dataFile and optional AWS DynamoDB persistence.
func NewWithDynamo(dataFile, envAuthSecret string, dynamoCfg DynamoConfig) (*Store, error) {
	s := &Store{
		dataFile: dataFile,
		authSecretOverride: envAuthSecret,
		sessions: make(map[string]models.AuthSession),
	}

	if dynamoCfg.Enabled() {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		db, err := NewDynamoBackend(ctx, dynamoCfg)
		if err != nil {
			return nil, fmt.Errorf("init dynamodb backend: %w", err)
		}
		s.dynamo = db
	}

	if dataFile != "" {
		if err := os.MkdirAll(filepath.Dir(dataFile), 0o755); err != nil {
			return nil, fmt.Errorf("create data directory: %w", err)
		}
	}

	if s.dynamo != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		snap, timestamp, err := s.dynamo.LoadSnapshot(ctx)
		if err == nil {
			s.applySnapshotLocked(snap)
			s.dynamoTimestamp = timestamp
			if envAuthSecret != "" {
				s.authSecret = envAuthSecret
			} else if s.authSecret == "" {
				sec, _ := auth.GenerateSecret()
				s.authSecret = sec
			}
			_ = s.persistLocalLocked(s.buildSnapshotLocked())
			return s, nil
		}
		if !errors.Is(err, ErrNotFound) {
			return nil, fmt.Errorf("load dynamodb snapshot: %w", err)
		}
	}

	if dataFile != "" {
		if info, err := os.Stat(dataFile); err == nil && info.Size() > 0 {
			if err := s.loadLocked(); err == nil {
				if envAuthSecret != "" {
					s.authSecret = envAuthSecret
				} else if s.authSecret == "" {
					sec, _ := auth.GenerateSecret()
					s.authSecret = sec
				}
				if s.dynamo != nil {
					if err := s.persistDynamoLocked(s.buildSnapshotLocked()); err != nil {
						return nil, fmt.Errorf("seed dynamodb from local store: %w", err)
					}
				}
				return s, nil
			}
		}
	}

	if envAuthSecret != "" {
		s.authSecret = envAuthSecret
	} else {
		sec, err := auth.GenerateSecret()
		if err != nil {
			return nil, err
		}
		s.authSecret = sec
	}
	s.users = SeedUsers()
	s.screenings = nil
	s.templates = SeedTemplates()
	s.candidates = SeedCandidates()
	s.interviews = []models.InterviewSession{}
	s.voiceSettings = DefaultVoiceSettings()

	if dataFile != "" || s.dynamo != nil {
		if err := s.persistLocked(); err != nil {
			return nil, fmt.Errorf("persist seed store: %w", err)
		}
	}
	return s, nil
}

// DynamoEnabled reports whether Store is connected to an AWS DynamoDB backend.
func (s *Store) DynamoEnabled() bool {
	return s.dynamo != nil
}

// RefreshFromDynamo reloads state committed by another backend instance.
func (s *Store) RefreshFromDynamo(ctx context.Context) error {
	if s.dynamo == nil {
		return nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	item, err := s.dynamo.readSnapshot(ctx, "updatedAt,pk")
	if err != nil {
		return err
	}
	if snapshotTimestamp(item) == s.dynamoTimestamp {
		return nil
	}
	snap, timestamp, err := s.dynamo.LoadSnapshot(ctx)
	if err != nil {
		return err
	}
	s.applySnapshotLocked(snap)
	s.dynamoTimestamp = timestamp
	if s.authSecretOverride != "" {
		s.authSecret = s.authSecretOverride
	}
	return nil
}

func (s *Store) loadLocked() error {
	raw, err := os.ReadFile(s.dataFile)
	if err != nil {
		return err
	}
	var snap snapshot
	if err := json.Unmarshal(raw, &snap); err != nil {
		return err
	}
	s.applySnapshotLocked(snap)
	return nil
}

func (s *Store) applySnapshotLocked(snap snapshot) {
	s.authSecret = snap.AuthSecret
	s.users = snap.Users
	if len(s.users) == 0 {
		s.users = SeedUsers()
	}
	s.sessions = make(map[string]models.AuthSession, len(snap.Sessions))
	nowUnix := time.Now().Unix()
	for _, sess := range snap.Sessions {
		if sess.ExpiresAt > nowUnix {
			s.sessions[sess.ID] = sess
		}
	}
	s.screenings = snap.Screenings
	s.templates = snap.Templates
	if len(s.templates) == 0 {
		s.templates = SeedTemplates()
	}
	s.candidates = snap.Candidates
	if s.candidates == nil {
		s.candidates = []models.CandidateRecord{}
	}
	s.interviews = snap.Interviews
	if s.interviews == nil {
		s.interviews = []models.InterviewSession{}
	}
	s.contactMessages = snap.ContactMessages
	s.voiceSettings = snap.VoiceSettings
	if s.voiceSettings.AIVoiceName == "" {
		s.voiceSettings = DefaultVoiceSettings()
	}
}

func (s *Store) buildSnapshotLocked() snapshot {
	sessList := make([]models.AuthSession, 0, len(s.sessions))
	for _, sess := range s.sessions {
		sessList = append(sessList, sess)
	}
	return snapshot{
		Version:         1,
		AuthSecret:      s.authSecret,
		Users:           s.users,
		Sessions:        sessList,
		Templates:       s.templates,
		Screenings:      s.screenings,
		Candidates:      s.candidates,
		Interviews:      s.interviews,
		ContactMessages: s.contactMessages,
		VoiceSettings:   s.voiceSettings,
	}
}

func (s *Store) persistLocked() error {
	snap := s.buildSnapshotLocked()
	if s.dynamo == nil {
		return s.persistLocalLocked(snap)
	}
	if err := s.persistDynamoLocked(snap); err != nil {
		return err
	}
	if err := s.persistLocalLocked(snap); err != nil {
		log.Printf("refresh local store mirror: %v", err)
	}
	return nil
}

func (s *Store) persistDynamoLocked(snap snapshot) error {
	if s.dynamo == nil {
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	timestamp, err := s.dynamo.SaveSnapshot(ctx, snap, s.dynamoTimestamp)
	if err != nil {
		return err
	}
	s.dynamoTimestamp = timestamp
	if err := s.dynamo.ProjectTables(ctx, snap); err != nil {
		log.Printf("refresh DynamoDB projection tables: %v", err)
	}
	return nil
}

func (s *Store) persistLocalLocked(snap snapshot) error {
	if s.dataFile == "" {
		return nil
	}
	payload, err := json.MarshalIndent(snap, "", "  ")
	if err != nil {
		return err
	}
	tmpPath := fmt.Sprintf("%s.tmp-%d", s.dataFile, os.Getpid())
	f, err := os.OpenFile(tmpPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		return err
	}
	if _, err := f.Write(payload); err != nil {
		_ = f.Close()
		_ = os.Remove(tmpPath)
		return err
	}
	if err := f.Sync(); err != nil {
		_ = f.Close()
		_ = os.Remove(tmpPath)
		return err
	}
	if err := f.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	return os.Rename(tmpPath, s.dataFile)
}

func (s *Store) AuthSecret() string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.authSecret
}

// RegisterUser creates a new user + active bearer session.
func (s *Store) RegisterUser(name, email, password, role, company string, verificationRequired ...bool) (string, models.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	cleanEmail := strings.ToLower(strings.TrimSpace(email))
	for _, u := range s.users {
		if strings.EqualFold(u.Email, cleanEmail) {
			return "", models.User{}, ErrEmailExists
		}
	}

	hash, err := auth.HashPassword(password)
	if err != nil {
		return "", models.User{}, err
	}

	now := time.Now().UTC()
	stored := models.StoredUser{
		ID:           auth.GenerateRandomID("usr"),
		Name:         strings.TrimSpace(name),
		Email:        cleanEmail,
		Role:         role,
		Company:      strings.TrimSpace(company),
		PasswordHash: hash,
		CreatedAt:    now.Format(time.RFC3339),
	}
	if len(verificationRequired)>0 && verificationRequired[0] {stored.VerificationPending=true;stored.VerificationDeadline=now.Add(2*time.Hour).Unix()}
 s.users = append(s.users, stored)

	token, err := s.createSessionLocked(stored, now)
	if err != nil {
		return "", models.User{}, err
	}
	if err := s.persistLocked(); err != nil {
		return "", models.User{}, err
	}
	return token, stored.ToPublic(), nil
}

// LoginUser authenticates credentials and issues a new revocable bearer token.
func (s *Store) LoginUser(email, password string) (string, models.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	cleanEmail := strings.ToLower(strings.TrimSpace(email))
	var found *models.StoredUser
	for i := range s.users {
		if strings.EqualFold(s.users[i].Email, cleanEmail) {
			found = &s.users[i]
			break
		}
	}
	if found == nil {
		return "", models.User{}, ErrBadCredentials
	}
	if !found.SupportsPassword() && strings.EqualFold(found.AuthProvider, "google") {
		return "", models.User{}, ErrOAuthAccountGoogle
	}
	if !found.SupportsPassword() && strings.EqualFold(found.AuthProvider, "github") {
		return "", models.User{}, ErrOAuthAccountGitHub
	}
	if !auth.VerifyPassword(password, found.PasswordHash) {
		return "", models.User{}, ErrBadCredentials
	}

	now := time.Now().UTC()
	token, err := s.createSessionLocked(*found, now)
	if err != nil {
		return "", models.User{}, err
	}
	if err := s.persistLocked(); err != nil {
		return "", models.User{}, err
	}
	return token, found.ToPublic(), nil
}

// OAuthLoginOrRegister signs in or provisions a showcase OAuth user for Google/GitHub.
func (s *Store) OAuthLoginOrRegister(provider, role string) (string, models.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if role != "recruiter" {
		role = "candidate"
	}
	providerLabel := "Google"
	if provider == "github" {
		providerLabel = "GitHub"
	}
	email := fmt.Sprintf("%s.%s@define.ai", provider, role)
	displayName := fmt.Sprintf("%s %s", providerLabel, "Candidate")
	company := ""
	if role == "recruiter" {
		displayName = fmt.Sprintf("%s HR", providerLabel)
		company = "Define.ai Talent"
	}

	var found *models.StoredUser
	for i := range s.users {
		if strings.EqualFold(s.users[i].Email, email) {
			found = &s.users[i]
			break
		}
	}

	now := time.Now().UTC()
	if found == nil {
		sec, _ := auth.GenerateSecret()
		hash, err := auth.HashPassword(sec)
		if err != nil {
			return "", models.User{}, err
		}
		stored := models.StoredUser{
			ID:           auth.GenerateRandomID("usr"),
			Name:         displayName,
			Email:        email,
			Role:         role,
			Company:      company,
			AuthProvider: provider,
			PasswordHash: hash,
			CreatedAt:    now.Format(time.RFC3339),
		}
		s.users = append(s.users, stored)
		found = &s.users[len(s.users)-1]
	}

	token, err := s.createSessionLocked(*found, now)
	if err != nil {
		return "", models.User{}, err
	}
	if err := s.persistLocked(); err != nil {
		return "", models.User{}, err
	}
	return token, found.ToPublic(), nil
}

// UpsertOAuthUser signs in an existing user by email or creates a new account from a verified Google OAuth profile.
func (s *Store) UpsertOAuthUser(name, email, role string) (string, models.User, error) {
	return s.UpsertOAuthUserWithProvider(name, email, role, "google")
}

// UpsertOAuthUserWithProvider signs in an existing user by email or creates a new account from a verified OAuth profile.
func (s *Store) UpsertOAuthUserWithProvider(name, email, role, provider string, identity ...int64) (string, models.User, error) {
 return s.upsertOAuthUser(name,email,role,provider,"",false,identity...)
}

// UpsertGoogleOAuthUser accepts only a verified provider identity from the server callback.
func (s *Store) UpsertGoogleOAuthUser(name,email,role,subject string,authoritative bool)(string,models.User,error){
 if !validGoogleSubject(subject){return "",models.User{},ErrGoogleLinkConflict}
 return s.upsertOAuthUser(name,email,role,"google",subject,authoritative)
}
func (s *Store) upsertOAuthUser(name,email,role,provider,googleSubject string,authoritative bool,identity ...int64)(_ string,_ models.User,resultErr error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	cleanProvider := strings.ToLower(strings.TrimSpace(provider))
	if cleanProvider != "github" {
		cleanProvider = "google"
	}

	cleanEmail := strings.ToLower(strings.TrimSpace(email))
	if cleanEmail == "" {
		return "", models.User{}, fmt.Errorf("oauth email is required")
	}
	loginOnly:=role=="existing"
 if role != "recruiter" && !loginOnly {
		role = "candidate"
	}
	cleanName := strings.TrimSpace(name)
	if cleanName == "" {
		cleanName = strings.Split(cleanEmail, "@")[0]
	}
	company := ""

	var githubID int64
 if cleanProvider=="github"&&len(identity)>0{githubID=identity[0]}
 var found *models.StoredUser
 if googleSubject!="" {
  for i:=range s.users {if s.users[i].GoogleSubject==googleSubject {found=&s.users[i];break}}
 }
 if githubID>0 {
  for i:=range s.users{if s.users[i].GitHubAccountID==githubID{found=&s.users[i];break}}
 }
 if found==nil {
  for i:=range s.users {
   if strings.EqualFold(s.users[i].Email,cleanEmail){
    if googleSubject!="" {
     u:=s.users[i]
     if u.GoogleSubject!="" {return "",models.User{},ErrGoogleLinkConflict}
     // Password/GitHub accounts need an explicit authenticated connection.
     // Legacy Google accounts may bind their stable subject using an authoritative email.
     if u.AuthProvider!="google" || !authoritative || u.VerificationPending {return "",models.User{},ErrGoogleLinkRequired}
    }
    if githubID>0&&s.users[i].GitHubAccountID>0&&s.users[i].GitHubAccountID!=githubID{return "",models.User{},ErrGitHubLinkConflict}
    found=&s.users[i];break
   }
  }
 }

 if googleSubject!="" && found==nil && !authoritative {return "",models.User{},ErrGoogleLinkRequired}
 if googleSubject!="" && found!=nil && found.VerificationPending {return "",models.User{},ErrGoogleLinkRequired}
 // Preserve in-memory identity/session state if writing the Google change fails.
 if googleSubject!="" {
  previousUsers:=append([]models.StoredUser(nil),s.users...)
  previousSessions:=make(map[string]models.AuthSession,len(s.sessions));for k,v:=range s.sessions{previousSessions[k]=v}
  defer func(){if resultErr!=nil{s.users=previousUsers;s.sessions=previousSessions;_ = s.persistLocalLocked(s.buildSnapshotLocked())}}()
 }
 now := time.Now().UTC()
 if loginOnly {if found==nil{return "",models.User{},ErrOAuthAccountMissing};role=found.Role}
	if found == nil {
		sec, _ := auth.GenerateSecret()
		hash, err := auth.HashPassword(sec)
		if err != nil {
			return "", models.User{}, err
		}
		stored := models.StoredUser{
 GoogleSubject:googleSubject,
 GitHubAccountID:githubID,
			ID:           auth.GenerateRandomID("usr"),
			Name:         cleanName,
			Email:        cleanEmail,
			Role:         role,
			Company:      company,
			AuthProvider: cleanProvider,
			PasswordHash: hash,
			CreatedAt:    now.Format(time.RFC3339),
		}
		s.users = append(s.users, stored)
		found = &s.users[len(s.users)-1]
	} else {
		// A role selected during OAuth must never change an existing account role.
		if found.Role != role {
			return "", models.User{}, ErrOAuthRoleMismatch
		}
		if cleanName != "" && found.Name == "" {
			found.Name = cleanName
		}
		// Do not carry an unverified registration's password or sessions into a
		// verified OAuth account: the original registrant may not own the email.
		if found.VerificationPending {
			secret, err := auth.GenerateSecret()
			if err != nil { return "", models.User{}, err }
			hash, err := auth.HashPassword(secret)
			if err != nil { return "", models.User{}, err }
			found.PasswordHash = hash
			found.PasswordEnabled = false
			found.PasswordResetHash = ""
			found.PasswordResetExpiresAt = 0
			found.PasswordResetRequestedAt = 0
			for id, sess := range s.sessions {
				if sess.UserID == found.ID { delete(s.sessions, id) }
			}
		} else {
			found.PasswordEnabled = found.SupportsPassword()
		}
		if googleSubject == "" && (found.AuthProvider == "" || found.AuthProvider == "define") {
			found.AuthProvider = cleanProvider
		}
		found.VerificationPending = false
		found.VerificationDeadline = 0
		found.VerificationOTPHash = ""
		found.VerificationLinkHash = ""
		found.VerificationAttempts = 0

	}

	if googleSubject!=""{found.GoogleSubject=googleSubject}
	if githubID>0{found.GitHubAccountID=githubID}
 token, err := s.createSessionLocked(*found, now)
	if err != nil {
		return "", models.User{}, err
	}
	if err := s.persistLocked(); err != nil {
		return "", models.User{}, err
	}
	return token, found.ToPublic(), nil
}

func (s *Store) createSessionLocked(user models.StoredUser, now time.Time) (string, error) {
	sid := auth.GenerateRandomID("sess")
	exp := now.Add(auth.TokenTTL).Unix()
	s.sessions[sid] = models.AuthSession{
		ID:        sid,
		UserID:    user.ID,
		Role:      user.Role,
		ExpiresAt: exp,
		CreatedAt: now.Format(time.RFC3339),
	}
	return auth.SignToken(auth.TokenClaims{
		SessionID: sid,
		UserID:    user.ID,
		Role:      user.Role,
		ExpiresAt: exp,
	}, s.authSecret)
}

// ValidateSession verifies that a token's session ID is still active and returns the public User.
func (s *Store) ValidateSession(claims auth.TokenClaims) (models.User, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	sess, ok := s.sessions[claims.SessionID]
	if !ok || sess.UserID != claims.UserID || time.Now().Unix() > sess.ExpiresAt {
		return models.User{}, false
	}
	for _, u := range s.users {
		if u.ID == claims.UserID {
			return u.ToPublic(), true
		}
	}
	return models.User{}, false
}

// RevokeSession invalidates a bearer session ID on logout.
func (s *Store) RevokeSession(sessionID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.sessions, sessionID)
	return s.persistLocked()
}

// ListTemplates returns a copy of all interview templates.
func (s *Store) ListTemplates() []models.InterviewTemplate {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]models.InterviewTemplate, len(s.templates))
	copy(out, s.templates)
	return out
}

// GetDashboard returns templates, candidates, computed requisitions, and voice settings.
func (s *Store) GetDashboard(owner ...string) ([]models.InterviewTemplate, []models.CandidateRecord, []models.RequisitionSummary, models.VoiceSettings) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	tpls := make([]models.InterviewTemplate, 0, len(s.templates))
	for _, tpl := range s.templates {
		if len(owner)==0 || tpl.HiringOwnerID==owner[0] { tpls=append(tpls,tpl) }
	}
	cands := make([]models.CandidateRecord, 0, len(s.candidates))
	for _, candidate := range s.candidates {
		if len(owner)==0 || candidate.HiringOwnerID==owner[0] { cands=append(cands,candidate) }
	}
	reqs := ComputeRequisitions(tpls, cands)
	return tpls, cands, reqs, s.voiceSettings
}

// ComputeRequisitions builds RequisitionSummary rows matching Frontend PlatformContext.
func ComputeRequisitions(templates []models.InterviewTemplate, candidates []models.CandidateRecord) []models.RequisitionSummary {
	reqs := make([]models.RequisitionSummary, 0, len(templates))
	for _, tpl := range templates {
		var total, interviewed, shortlisted, advanced, scoreSum, scoredCount int
		for _, c := range candidates {
			if c.RoleID != tpl.ID {
				continue
			}
			total++
			if c.InterviewedAt != "" {
				interviewed++
			}
			if c.Status == "Shortlisted" {
				shortlisted++
			}
			if c.Status == "Advanced" {
				advanced++
			}
			if c.OverallScore > 0 {
				scoreSum += c.OverallScore
				scoredCount++
			}
		}
		avgScore := 0
		if scoredCount > 0 {
			avgScore = int(math.Round(float64(scoreSum) / float64(scoredCount)))
		}
		reqs = append(reqs, models.RequisitionSummary{
			TemplateID:       tpl.ID,
			RoleTitle:        tpl.RoleTitle,
			Department:       tpl.Department,
			Seniority:        tpl.Seniority,
			Location:         tpl.Location,
			OpenPositions:    tpl.OpenPositions,
			TotalCandidates:  total,
			InterviewedCount: interviewed,
			ShortlistedCount: shortlisted,
			AdvancedCount:    advanced,
			AvgScore:         avgScore,
		})
	}
	return reqs
}

// ListInterviews returns sessions (filtered for candidate role, or all for recruiter/guest).
func (s *Store) ListInterviews(user *models.User) []models.InterviewSession {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]models.InterviewSession, 0, len(s.interviews))
	for _, sess := range s.interviews {
		if user != nil && sess.UserID != user.ID {
			// Recruiters may see sessions for their own job and applicant only.
			allowed := false
			if user.Role=="recruiter" {
				for _, application := range s.candidates {
					if application.HiringOwnerID==user.ID && application.ApplicantID!="" && application.ApplicantID==sess.UserID && application.RoleID==sess.RoleID { allowed=true; break }
				}
			}
			if !allowed { continue }
		}
		out = append(out, sess)
	}
	return out
}

// CreateInterview starts a new InterviewSession for an existing template.
func (s *Store) CreateInterview(userID, candidateName, candidateEmail, roleID string, requireInvitation ...bool) (models.InterviewSession, models.InterviewTemplate, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	var tpl *models.InterviewTemplate
	for i := range s.templates {
		if s.templates[i].ID == roleID {
			t := s.templates[i]
			tpl = &t
			break
		}
	}
	if tpl == nil || tpl.Draft || len(tpl.Questions)==0 {
		return models.InterviewSession{}, models.InterviewTemplate{}, ErrNotFound
	}
	var applicationID string
	round:=0
	if len(requireInvitation)>0 && requireInvitation[0] {
		allowed:=false
		for _,application:=range s.candidates {
			if application.ApplicantID==userID && application.RoleID==roleID && application.HiringOwnerID==tpl.HiringOwnerID && interviewAccess(application) && application.Status!="Rejected" && application.Status!="Hired" && application.InterviewedAt=="" && application.InterviewTerminatedAt=="" {allowed=true;applicationID=application.ID;round=interviewRound(application.InterviewRound);break}
		}
		if !allowed{return models.InterviewSession{},models.InterviewTemplate{},ErrInterviewNotInvited}
		for i,existing:=range s.interviews {
			if existing.UserID==userID && existing.RoleID==roleID && (existing.Status=="in_progress"||existing.Status=="paused") && interviewRound(existing.Round)==round && (existing.ApplicationID==""||existing.ApplicationID==applicationID) {
			 if existing.ApplicationID=="" {
			  prior:=existing;existing.ApplicationID=applicationID;existing.Round=round;s.interviews[i]=existing
			  if err:=s.persistLocked();err!=nil{s.interviews[i]=prior;return models.InterviewSession{},models.InterviewTemplate{},err}
			 }
			 return existing,*tpl,nil
			}
		}
	}

	now := time.Now().UTC().Format(time.RFC3339)
	sess := models.InterviewSession{
		ID:                   auth.GenerateRandomID("int"),
		Round:round,ApplicationID:applicationID,
		UserID:               userID,
		CandidateName:        strings.TrimSpace(candidateName),
		CandidateEmail:       strings.TrimSpace(candidateEmail),
		RoleID:               tpl.ID,
		RoleTitle:            tpl.RoleTitle,
		Status:               "in_progress",
		CurrentQuestionIndex: 0,
		HasFollowedUpCurrent: false,
		ActiveFollowUp:       nil,
		Turns:                []models.TranscriptTurn{},
		StartedAt:            now,
	}
	previous:=s.interviews
	s.interviews = append([]models.InterviewSession{sess}, s.interviews...)
	if err := s.persistLocked(); err != nil {
		s.interviews=previous
		return models.InterviewSession{}, models.InterviewTemplate{}, err
	}
	return sess, *tpl, nil
}

// GetInterview returns a session and its template.
func (s *Store) GetInterview(id string) (models.InterviewSession, models.InterviewTemplate, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	for _, sess := range s.interviews {
		if sess.ID == id {
			for _, tpl := range s.templates {
				if tpl.ID == sess.RoleID {
					return sess, tpl, nil
				}
			}
			return sess, models.InterviewTemplate{}, nil
		}
	}
	return models.InterviewSession{}, models.InterviewTemplate{}, ErrNotFound
}

// RespondResult captures the outcome of submitting a turn on an interview session.
type RespondResult struct {
	Interview         models.InterviewSession  `json:"interview"`
	Turn              models.TranscriptTurn    `json:"turn"`
	Evaluation        models.TurnEvaluation    `json:"evaluation"`
	NextAction        string                   `json:"nextAction"`
	FollowUp          *models.ActiveFollowUp   `json:"followUp"`
	NextQuestionIndex int                      `json:"nextQuestionIndex"`
	NextQuestion      *models.InterviewQuestion `json:"nextQuestion"`
}

// RespondInterview evaluates a candidate answer and advances or triggers a follow-up.
func (s *Store) RespondInterview(id, answer, responseMode string, durationSeconds int) (RespondResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	idx := -1
	for i := range s.interviews {
		if s.interviews[i].ID == id {
			idx = i
			break
		}
	}
	if idx == -1 {
		return RespondResult{}, ErrNotFound
	}

	sess := s.interviews[idx]
	if sess.Status=="paused"{return RespondResult{},ErrSessionPaused}
	if sess.Status=="terminated"{return RespondResult{},ErrSessionTerminated}
	if sess.Status == "completed" || sess.ReadyToComplete {
		return RespondResult{}, ErrSessionCompleted
	}
	if sess.ApplicationID!=""&&!s.interviewRoundAllowedLocked(sess){return RespondResult{},ErrInterviewNotInvited}
	prior:=sess
	sess.Turns=append([]models.TranscriptTurn(nil),sess.Turns...)

	var tpl *models.InterviewTemplate
	for i := range s.templates {
		if s.templates[i].ID == sess.RoleID {
			t := s.templates[i]
			tpl = &t
			break
		}
	}
	if tpl == nil || len(tpl.Questions) == 0 {
		return RespondResult{}, ErrNotFound
	}

	qIdx := sess.CurrentQuestionIndex
	if qIdx < 0 || qIdx >= len(tpl.Questions) {
		qIdx = len(tpl.Questions) - 1
	}
	currentQ := tpl.Questions[qIdx]
	isFollowUp := sess.ActiveFollowUp != nil
	questionPrompt := currentQ.Prompt
	followUpReason := ""
	if isFollowUp {
		questionPrompt = sess.ActiveFollowUp.Prompt
		followUpReason = sess.ActiveFollowUp.Reason
	}

	eval := adaptive.EvaluateTurn(currentQ, answer, isFollowUp)
	if durationSeconds <= 0 {
		durationSeconds = 20
	}

	turn := models.TranscriptTurn{
		ID:              auth.GenerateRandomID("turn"),
		QuestionIndex:   qIdx,
		Question:        questionPrompt,
		IsFollowUp:      isFollowUp,
		FollowUpReason:  followUpReason,
		CandidateAnswer: strings.TrimSpace(answer),
		ResponseMode:    responseMode,
		DurationSeconds: durationSeconds,
		TurnScore:       eval.TurnScore,
		RubricSignal:    eval.RubricSignal,
		Timestamp:       time.Now().UTC().Format(time.RFC3339),
	}
	sess.Turns = append(sess.Turns, turn)

	res := RespondResult{
		Turn:       turn,
		Evaluation: eval,
	}

	followUpDecision := adaptive.GenerateAdaptiveFollowUp(currentQ, eval, tpl.FollowUpDepth, isFollowUp || sess.HasFollowedUpCurrent)
	if !isFollowUp && !sess.HasFollowedUpCurrent && followUpDecision.ShouldFollowUp {
		fu := &models.ActiveFollowUp{
			Prompt: followUpDecision.Prompt,
			Reason: followUpDecision.Reason,
		}
		sess.ActiveFollowUp = fu
		sess.HasFollowedUpCurrent = true
		res.NextAction = "follow_up"
		res.FollowUp = fu
		res.NextQuestionIndex = qIdx
		qCopy := currentQ
		res.NextQuestion = &qCopy
	} else {
		sess.ActiveFollowUp = nil
		sess.HasFollowedUpCurrent = false
		if qIdx+1 < len(tpl.Questions) {
			sess.CurrentQuestionIndex = qIdx + 1
			nextQ := tpl.Questions[qIdx+1]
			res.NextAction = "next_question"
			res.NextQuestionIndex = qIdx + 1
			res.NextQuestion = &nextQ
		} else {
			sess.ReadyToComplete=true
			res.NextAction = "ready_to_complete"
			res.NextQuestionIndex = qIdx
			res.NextQuestion = nil
		}
	}

	s.interviews[idx] = sess
	res.Interview = sess
	if err := s.persistLocked(); err != nil {
		s.interviews[idx]=prior
		return RespondResult{}, err
	}
	return res, nil
}

// CompleteInterview finalizes an interview session and persists a CandidateRecord.
// Returns (session, candidate, evaluation, alreadyCompleted, err).
func (s *Store) CompleteInterview(id, integrityNote string, fallbackTurns []models.TranscriptTurn, requireReady ...bool) (models.InterviewSession, models.CandidateRecord, models.FinalInterviewEvaluation, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	idx := -1
	for i := range s.interviews {
		if s.interviews[i].ID == id {
			idx = i
			break
		}
	}
	if idx == -1 {
		return models.InterviewSession{}, models.CandidateRecord{}, models.FinalInterviewEvaluation{}, false, ErrNotFound
	}

	sess := s.interviews[idx]
	var tpl models.InterviewTemplate
	for _, t := range s.templates {
		if t.ID == sess.RoleID {
			tpl = t
			break
		}
	}

	if sess.Status == "completed" {
		eval := finalEvaluation(tpl, sess.Turns)
		for _, c := range s.candidates {
			if c.ID == sess.CandidateRecordID {
				return sess, c, eval, true, nil
			}
		}
	}

	if sess.ApplicationID!=""&&!s.interviewRoundAllowedLocked(sess){return models.InterviewSession{},models.CandidateRecord{},models.FinalInterviewEvaluation{},false,ErrInterviewNotInvited}
	if sess.Status=="paused"{return models.InterviewSession{},models.CandidateRecord{},models.FinalInterviewEvaluation{},false,ErrSessionPaused}
	if sess.Status=="terminated"{return models.InterviewSession{},models.CandidateRecord{},models.FinalInterviewEvaluation{},false,ErrSessionTerminated}
	if len(requireReady)>0&&requireReady[0]&&!sess.ReadyToComplete{return models.InterviewSession{},models.CandidateRecord{},models.FinalInterviewEvaluation{},false,ErrInterviewNotReady}
	if len(sess.Turns) == 0 && len(fallbackTurns) > 0 {
		sess.Turns = append(sess.Turns, fallbackTurns...)
	}
	if len(sess.Turns) == 0 {
		return models.InterviewSession{}, models.CandidateRecord{}, models.FinalInterviewEvaluation{}, false, ErrNoTurns
	}

	eval := finalEvaluation(tpl, sess.Turns)
	now := time.Now().UTC().Format(time.RFC3339)

	if strings.TrimSpace(integrityNote) == "" {
		integrityNote = "Rubric-locked semantic evaluation · Zero visual/facial scoring · Candidate used bidirectional TTS studio"
	}

	cand := models.CandidateRecord{
		ID:              auth.GenerateRandomID("cand"),
		Name:            sess.CandidateName,
		Email:           sess.CandidateEmail,
		RoleID:          sess.RoleID,
		RoleTitle:       sess.RoleTitle,
		AppliedAt:       sess.StartedAt,
		InterviewedAt:   now,
		Status:          "AI Interviewed",
		OverallScore:    eval.OverallScore,
		Scores:          eval.Scores,
		Summary:         eval.Summary,
		Strengths:       eval.Strengths,
		Improvements:    eval.Improvements,
		IntegrityNote:   integrityNote,
		RecruiterNotes:  "New AI interview submission — ready for recruiter review.",
		Transcript:      sess.Turns,
		IsNewSubmission: true,
	}

 // Reuse the original application record rather than creating a duplicate.
 existingIndex := -1
 for i, application := range s.candidates {
  if application.RoleID == cand.RoleID && ((sess.UserID!=""&&application.ApplicantID==sess.UserID)||(sess.UserID==""&&strings.EqualFold(application.Email,cand.Email))) {
   existingIndex=i; cand.InterviewRound=interviewRound(application.InterviewRound);cand.PreviousRounds=application.PreviousRounds; cand.Events=appendApplicationEvent(application,models.ApplicationEvent{Kind:"completed",At:now,Round:cand.InterviewRound}); cand.ApplicantID=application.ApplicantID; cand.HiringOwnerID=application.HiringOwnerID; cand.ID=application.ID; cand.AppliedAt=application.AppliedAt; cand.InterviewSchedule=application.InterviewSchedule;
   cand.ATSScore, cand.ATSDecision, cand.ATSScreenedAt = application.ATSScore, application.ATSDecision, application.ATSScreenedAt
   cand.ATSMatchedSkills, cand.ATSMissingSkills, cand.ATSRecommendations = application.ATSMatchedSkills, application.ATSMissingSkills, application.ATSRecommendations
    if application.Status!="New" && application.Status!="Screening passed" {cand.Status=application.Status}; if application.RecruiterNotes!="" {cand.RecruiterNotes=application.RecruiterNotes}; break
  }
 }
	if existingIndex<0 {cand.Events=[]models.ApplicationEvent{{Kind:"completed",At:now}}}
	sess.Status = "completed"
	sess.CompletedAt = now
	sess.CandidateRecordID = cand.ID
	sess.ActiveFollowUp = nil

	previousSession:=s.interviews[idx]
	previousCandidates:=append([]models.CandidateRecord(nil),s.candidates...)
	s.interviews[idx] = sess
	if existingIndex >= 0 { s.candidates[existingIndex] = cand } else { s.candidates = append([]models.CandidateRecord{cand}, s.candidates...) }
	if err := s.persistLocked(); err != nil {
		s.interviews[idx]=previousSession;s.candidates=previousCandidates
		return models.InterviewSession{}, models.CandidateRecord{}, models.FinalInterviewEvaluation{}, false, err
	}
	return sess, cand, eval, false, nil
}

// ListCandidates filters candidates by optional roleId, status, and search query.
func (s *Store) ListCandidates(roleID, status, q string, owner ...string) []models.CandidateRecord {
	s.mu.RLock()
	defer s.mu.RUnlock()

	qLower := strings.ToLower(strings.TrimSpace(q))
	out := make([]models.CandidateRecord, 0, len(s.candidates))
 	for _, c := range s.candidates {
		if len(owner)>0 && c.HiringOwnerID!=owner[0] { continue }
		if roleID != "" && roleID != "ALL" && c.RoleID != roleID {
			continue
		}
		if status != "" && status != "ALL" && c.Status != status {
			continue
		}
		if qLower != "" {
			if !strings.Contains(strings.ToLower(c.Name), qLower) &&
				!strings.Contains(strings.ToLower(c.Email), qLower) &&
				!strings.Contains(strings.ToLower(c.RoleTitle), qLower) {
				continue
			}
		}
		out = append(out, c)
	}
	return out
}

// UpdateCandidate patches status and/or recruiterNotes on a CandidateRecord.
func (s *Store) UpdateCandidate(id string,status *string,recruiterNotes *string,owner ...string)(models.CandidateRecord,error){
 updated,_,err:=s.UpdateCandidateWithChange(id,status,recruiterNotes,owner...)
 return updated,err
}

func (s *Store) UpdateCandidateWithChange(id string, status *string, recruiterNotes *string, owner ...string) (models.CandidateRecord, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	for i := range s.candidates {
		if s.candidates[i].ID == id && (len(owner)==0 || s.candidates[i].HiringOwnerID==owner[0]) {
			prior := s.candidates[i]
			if status != nil && *status!=prior.Status {
				if (prior.ATSDecision == "pending" || prior.ATSDecision == "delayed") && *status != "Rejected" {
					return models.CandidateRecord{}, false, ErrScreeningPending
				}
				if *status=="AI Interviewed" && prior.InterviewedAt=="" {return models.CandidateRecord{},false,ErrInterviewNotReady}
				s.candidates[i].Events=appendApplicationEvent(prior,models.ApplicationEvent{Kind:"status",At:time.Now().UTC().Format(time.RFC3339),Status:*status})
				s.candidates[i].Status = *status
			}
			if recruiterNotes != nil {
				s.candidates[i].RecruiterNotes = *recruiterNotes
			}
			updated := s.candidates[i]
			if err := s.persistLocked(); err != nil {
				s.candidates[i] = prior
				return models.CandidateRecord{}, false, err
			}
			return updated, updated.Status!=prior.Status, nil
		}
	}
	return models.CandidateRecord{}, false, ErrNotFound
}

// CreateScorecard creates and prepends a new CandidateRecord directly from CompleteInterviewInput.
func (s *Store) CreateScorecard(cand models.CandidateRecord) (models.CandidateRecord, error) {
 cand.ApplicantID, cand.HiringOwnerID = "", ""
	s.mu.Lock()
	defer s.mu.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	if cand.ID == "" {
		cand.ID = auth.GenerateRandomID("cand")
	}
	if cand.AppliedAt == "" {
		cand.AppliedAt = now
	}
	if cand.InterviewedAt == "" {
		cand.InterviewedAt = now
	}
	if cand.Status == "" {
		cand.Status = "AI Interviewed"
	}
	if cand.RecruiterNotes == "" {
		cand.RecruiterNotes = "New AI interview submission — ready for recruiter review."
	}
	if cand.Transcript == nil {
		cand.Transcript = []models.TranscriptTurn{}
	}
	if cand.Strengths == nil {
		cand.Strengths = []string{}
	}
	if cand.Improvements == nil {
		cand.Improvements = []string{}
	}
	cand.IsNewSubmission = true

	s.candidates = append([]models.CandidateRecord{cand}, s.candidates...)
	if err := s.persistLocked(); err != nil {
		return models.CandidateRecord{}, err
	}
	return cand, nil
}

// UpsertTemplate creates or updates an InterviewTemplate and returns (template, isNew, err).
func (s *Store) UpsertTemplate(tpl models.InterviewTemplate, owner ...string) (models.InterviewTemplate, bool, error) {
	if err:=validatePosting(tpl);err!=nil {return models.InterviewTemplate{},false,err}
	s.mu.Lock()
	defer s.mu.Unlock()

	if tpl.ID == "" {
		tpl.ID = auth.GenerateRandomID("tpl")
	}
	if tpl.Questions==nil{tpl.Questions=[]models.InterviewQuestion{}}
	if tpl.OpenPositions < 0 {
		tpl.OpenPositions = 0
	}
	for i := range tpl.Questions {
		if tpl.Questions[i].ID == "" {
			tpl.Questions[i].ID = auth.GenerateRandomID("q")
		}
		if tpl.Questions[i].TimeLimitSec <= 0 {
			tpl.Questions[i].TimeLimitSec = 90
		}
	}

	for i := range s.templates {
		if s.templates[i].ID == tpl.ID {
			if len(owner)>0 && s.templates[i].HiringOwnerID!=owner[0] { return models.InterviewTemplate{},false,ErrNotFound }
			if tpl.Draft&&!s.templates[i].Draft{return models.InterviewTemplate{},false,ErrInvalidPosting}
			tpl.HiringOwnerID = s.templates[i].HiringOwnerID
			tpl.Images = s.templates[i].Images // media metadata is managed only by dedicated endpoints
			s.templates[i] = tpl
			for j := range s.candidates {
				if s.candidates[j].RoleID == tpl.ID {
					s.candidates[j].RoleTitle = tpl.RoleTitle
				}
			}
			if err := s.persistLocked(); err != nil {
				return models.InterviewTemplate{}, false, err
			}
			return tpl, false, nil
		}
	}

	tpl.Images=nil
	s.templates = append([]models.InterviewTemplate{tpl}, s.templates...)
	if err := s.persistLocked(); err != nil {
		return models.InterviewTemplate{}, false, err
	}
	return tpl, true, nil
}

// DeleteTemplate deletes a template unless it is the last remaining one.
func (s *Store) DeleteTemplate(id string, owner ...string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if len(s.templates) <= 1 {
		return ErrLastTemplate
	}
	idx := -1
	for i := range s.templates {
		if s.templates[i].ID == id && (len(owner)==0 || s.templates[i].HiringOwnerID==owner[0]) {
			idx = i
			break
		}
	}
	if idx == -1 {
		return ErrNotFound
	}
	if len(owner)>0 {
		for _, application:=range s.candidates {
			if application.RoleID==id {return ErrJobHasApplications}
		}
		for _, interview:=range s.interviews {
			if interview.RoleID==id {return ErrJobHasApplications}
		}
	}
	if len(s.templates[idx].Images)>0{return ErrJobHasImages}
	previous:=append([]models.InterviewTemplate(nil),s.templates...)
	s.templates = append(s.templates[:idx], s.templates[idx+1:]...)
	if err:=s.persistLocked();err!=nil {s.templates=previous;return err}
	return nil
}

// UpdateRequisitionPositions updates openPositions for an existing templateId.
func (s *Store) UpdateRequisitionPositions(templateID string, openPositions int, owner ...string) (models.RequisitionSummary, models.InterviewTemplate, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if openPositions < 0 {
		openPositions = 0
	}
	for i := range s.templates {
		if s.templates[i].ID == templateID && (len(owner)==0 || s.templates[i].HiringOwnerID==owner[0]) {
			s.templates[i].OpenPositions = openPositions
			if err := s.persistLocked(); err != nil {
				return models.RequisitionSummary{}, models.InterviewTemplate{}, err
			}
			reqs := ComputeRequisitions([]models.InterviewTemplate{s.templates[i]}, s.candidates)
			return reqs[0], s.templates[i], nil
		}
	}
	return models.RequisitionSummary{}, models.InterviewTemplate{}, ErrNotFound
}

// UpdateVoiceSettings updates VoiceSettings fields.
func (s *Store) UpdateVoiceSettings(patch map[string]json.RawMessage) (models.VoiceSettings, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	raw, err := json.Marshal(s.voiceSettings)
	if err != nil {
		return models.VoiceSettings{}, err
	}
	var current map[string]json.RawMessage
	if err := json.Unmarshal(raw, &current); err != nil {
		return models.VoiceSettings{}, err
	}
	for k, v := range patch {
		current[k] = v
	}
	merged, err := json.Marshal(current)
	if err != nil {
		return models.VoiceSettings{}, err
	}
	var updated models.VoiceSettings
	if err := json.Unmarshal(merged, &updated); err != nil {
		return models.VoiceSettings{}, err
	}
	s.voiceSettings = updated
	if err := s.persistLocked(); err != nil {
		return models.VoiceSettings{}, err
	}
	return updated, nil
}

// ResetDemoData restores seed templates, seed candidates, and default voice settings.
func (s *Store) ResetDemoData() ([]models.InterviewTemplate, []models.CandidateRecord, []models.RequisitionSummary, models.VoiceSettings, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.templates = SeedTemplates()
	s.candidates = SeedCandidates()
	s.interviews = []models.InterviewSession{}
	s.voiceSettings = DefaultVoiceSettings()

	if err := s.persistLocked(); err != nil {
		return nil, nil, nil, models.VoiceSettings{}, err
	}
	reqs := ComputeRequisitions(s.templates, s.candidates)
	return append([]models.InterviewTemplate(nil), s.templates...),
		append([]models.CandidateRecord(nil), s.candidates...),
		reqs,
		s.voiceSettings,
		nil
}

// SaveContactMessage persists a contact inquiry atomically.
func (s *Store) SaveContactMessage(name, email, message string) (models.ContactMessage, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	msg := models.ContactMessage{
		ID:        auth.GenerateRandomID("msg"),
		Name:      strings.TrimSpace(name),
		Email:     strings.TrimSpace(email),
		Message:   strings.TrimSpace(message),
		CreatedAt: time.Now().UTC().Format(time.RFC3339),
	}
	s.contactMessages = append([]models.ContactMessage{msg}, s.contactMessages...)
	if err := s.persistLocked(); err != nil {
		return models.ContactMessage{}, err
	}
	return msg, nil
}
