package models

// CompetencyScores mirrors Frontend/src/types/domain.ts CompetencyScores.
type CompetencyScores struct {
	Technical      int `json:"technical"`
	Communication  int `json:"communication"`
	ProblemSolving int `json:"problemSolving"`
	RoleAlignment  int `json:"roleAlignment"`
}

// TranscriptTurn mirrors Frontend/src/types/domain.ts TranscriptTurn.
type TranscriptTurn struct {
 Ungraded bool `json:"ungraded,omitempty"`
 Observations []string `json:"observations,omitempty"`
	ID              string `json:"id"`
	QuestionIndex   int    `json:"questionIndex"`
	Question        string `json:"question"`
	IsFollowUp      bool   `json:"isFollowUp"`
	FollowUpReason  string `json:"followUpReason,omitempty"`
	CandidateAnswer string `json:"candidateAnswer"`
	ResponseMode    string `json:"responseMode"`
	DurationSeconds int    `json:"durationSeconds"`
	TurnScore       int    `json:"turnScore"`
	RubricSignal    string `json:"rubricSignal"`
	Timestamp       string `json:"timestamp"`
}

// CandidateRecord mirrors Frontend/src/types/domain.ts CandidateRecord.
type InterviewSchedule struct {
 StartsAt string `json:"startsAt"`
 DurationMinutes int `json:"durationMinutes"`
}

type InterviewRoundResult struct {
 Round int `json:"round"`
 Schedule *InterviewSchedule `json:"schedule,omitempty"`
 CompletedAt string `json:"completedAt"`
 OverallScore int `json:"overallScore"`
 Scores CompetencyScores `json:"scores"`
 Summary string `json:"summary,omitempty"`
 Strengths []string `json:"strengths,omitempty"`
 Improvements []string `json:"improvements,omitempty"`
 IntegrityNote string `json:"integrityNote,omitempty"`
 Transcript []TranscriptTurn `json:"transcript,omitempty"`
}

type ApplicationEvent struct {
 Round int `json:"round,omitempty"`
 Kind string `json:"kind"`
 At string `json:"at"`
 Status string `json:"status,omitempty"`
 StartsAt string `json:"startsAt,omitempty"`
}

type ATSScreening struct {
	Score           float64  `json:"score"`
	Decision        string   `json:"decision"`
	MatchedSkills   []string `json:"matchedSkills,omitempty"`
	MissingSkills   []string `json:"missingSkills,omitempty"`
	Recommendations []string `json:"recommendations,omitempty"`
	ScreenedAt      string   `json:"screenedAt"`
}

type CandidateRecord struct {
 ReminderAttemptedAt string `json:"reminderAttemptedAt,omitempty"`
 ReminderDelivery string `json:"reminderDelivery,omitempty"`
 InterviewTerminatedAt string `json:"interviewTerminatedAt,omitempty"`
 InterviewRound int `json:"interviewRound,omitempty"`
 PreviousRounds []InterviewRoundResult `json:"previousRounds,omitempty"`
 Events []ApplicationEvent `json:"events,omitempty"`
 ApplicantID string `json:"applicantId,omitempty"`
 HiringOwnerID string `json:"hiringOwnerId,omitempty"`
	ID              string           `json:"id"`
	Name            string           `json:"name"`
	Email           string           `json:"email"`
	RoleID          string           `json:"roleId"`
	RoleTitle       string           `json:"roleTitle"`
	AppliedAt       string           `json:"appliedAt"`
	InterviewedAt   string           `json:"interviewedAt,omitempty"`
 InterviewSchedule *InterviewSchedule `json:"interviewSchedule,omitempty"`
	Status          string           `json:"status"`
	OverallScore    int              `json:"overallScore"`
	ATSScore           *float64 `json:"atsScore,omitempty"`
	ATSDecision        string   `json:"atsDecision,omitempty"`
	ATSMatchedSkills   []string `json:"atsMatchedSkills,omitempty"`
	ATSMissingSkills   []string `json:"atsMissingSkills,omitempty"`
	ATSRecommendations []string `json:"atsRecommendations,omitempty"`
	ATSScreenedAt      string   `json:"atsScreenedAt,omitempty"`
	Scores          CompetencyScores `json:"scores"`
	Summary         string           `json:"summary"`
	Strengths       []string         `json:"strengths"`
	Improvements    []string         `json:"improvements"`
	IntegrityNote   string           `json:"integrityNote"`
	RecruiterNotes  string           `json:"recruiterNotes"`
	Transcript      []TranscriptTurn `json:"transcript"`
	IsNewSubmission bool             `json:"isNewSubmission,omitempty"`
}

// InterviewQuestion mirrors Frontend/src/types/domain.ts InterviewQuestion.
type InterviewQuestion struct {
	ID              string   `json:"id"`
	Prompt          string   `json:"prompt"`
	Competency      string   `json:"competency"`
	ExpectedSignals []string `json:"expectedSignals"`
	TimeLimitSec    int      `json:"timeLimitSec"`
}

// InterviewTemplate mirrors Frontend/src/types/domain.ts InterviewTemplate.
// JobImage exposes metadata only. Object keys are derived on the server.
type JobImage struct {
 Slot int `json:"slot"`
 ID string `json:"id"`
 Name string `json:"name"`
 ContentType string `json:"contentType"`
 Size int64 `json:"size"`
 UpdatedAt string `json:"updatedAt"`
}

type InterviewTemplate struct {
 Draft bool `json:"draft,omitempty"`
 Images []JobImage `json:"images,omitempty"`
 HiringOwnerID string `json:"hiringOwnerId,omitempty"`
	ID                  string              `json:"id"`
	RoleTitle           string              `json:"roleTitle"`
	Department          string              `json:"department"`
	Seniority           string              `json:"seniority"`
	Location            string              `json:"location"`
	EmploymentType      string              `json:"employmentType,omitempty"`
	WorkMode            string              `json:"workMode,omitempty"`
	ExperienceRequired  string              `json:"experienceRequired,omitempty"`
	SalaryCurrency      string              `json:"salaryCurrency,omitempty"`
	SalaryMin           int                 `json:"salaryMin,omitempty"`
	SalaryMax           int                 `json:"salaryMax,omitempty"`
	RequiredSkills      []string            `json:"requiredSkills,omitempty"`
	PreferredSkills     []string            `json:"preferredSkills,omitempty"`
	Education           string              `json:"education,omitempty"`
	Description         string              `json:"description,omitempty"`
	Responsibilities    []string            `json:"responsibilities,omitempty"`
	Requirements        []string            `json:"requirements,omitempty"`
	ApplicationDeadline string              `json:"applicationDeadline,omitempty"`
	PostingStartDate string `json:"postingStartDate,omitempty"`
	InternshipStartDate string `json:"internshipStartDate,omitempty"`
	InternshipDurationWeeks int `json:"internshipDurationWeeks,omitempty"`
	Closed bool `json:"closed,omitempty"`
	HistoryHidden bool `json:"historyHidden,omitempty"`
	JobLink string `json:"jobLink,omitempty"`
	FollowUpDepth       string              `json:"followUpDepth"`
	OpenPositions       int                 `json:"openPositions"`
	Questions           []InterviewQuestion `json:"questions"`
}

// VoiceSettings mirrors Frontend/src/types/domain.ts VoiceSettings.
type VoiceSettings struct {
	AIVoiceName           string  `json:"aiVoiceName"`
	CandidateVoiceName    string  `json:"candidateVoiceName"`
	Rate                  float64 `json:"rate"`
	AutoSpeakQuestions    bool    `json:"autoSpeakQuestions"`
	SpeakCandidateOnSubmit bool   `json:"speakCandidateOnSubmit"`
}

// RequisitionSummary mirrors Frontend/src/types/domain.ts RequisitionSummary.
type RequisitionSummary struct {
	TemplateID       string `json:"templateId"`
	RoleTitle        string `json:"roleTitle"`
	Department       string `json:"department"`
	Seniority        string `json:"seniority"`
	Location         string `json:"location"`
	OpenPositions    int    `json:"openPositions"`
	TotalCandidates  int    `json:"totalCandidates"`
	InterviewedCount int    `json:"interviewedCount"`
	ShortlistedCount int    `json:"shortlistedCount"`
	AdvancedCount    int    `json:"advancedCount"`
	AvgScore         int    `json:"avgScore"`
}

// User represents an authenticated Define.ai account (candidate or recruiter).
type User struct {
 GoogleConnected bool `json:"googleConnected"`
 GitHubConnected bool `json:"githubConnected"`
	ID           string `json:"id"`
	Name         string `json:"name"`
	Email        string `json:"email"`
	Role         string `json:"role"`
	Company      string `json:"company,omitempty"`
	AuthProvider string `json:"authProvider,omitempty"`
	PasswordHash string `json:"-"`
	HasPassword bool `json:"hasPassword"`
 VerificationPending bool `json:"verificationPending,omitempty"`
	CreatedAt    string `json:"createdAt"`
}

// StoredUser wraps User with passwordHash persisted only in store.json (never API JSON).
type StoredUser struct {
 GoogleSubject string `json:"googleSubject,omitempty"`
 GitHubAccountID int64 `json:"githubAccountId,omitempty"`
 NotificationReadIDs []string `json:"notificationReadIds,omitempty"`
 SavedJobIDs []string `json:"savedJobIds,omitempty"`
 RecentJobIDs []string `json:"recentJobIds,omitempty"`
	ID           string `json:"id"`
	Name         string `json:"name"`
	Email        string `json:"email"`
	Role         string `json:"role"`
	Company      string `json:"company,omitempty"`
	AuthProvider string `json:"authProvider,omitempty"`
	PasswordHash string `json:"passwordHash"`
	PasswordEnabled bool `json:"passwordEnabled,omitempty"`
	CreatedAt    string `json:"createdAt"`
 VerificationPending bool `json:"verificationPending,omitempty"`
 VerificationDeadline int64 `json:"verificationDeadline,omitempty"`
 VerificationOTPHash string `json:"verificationOtpHash,omitempty"`
 VerificationLinkHash string `json:"verificationLinkHash,omitempty"`
 VerificationSentAt int64 `json:"verificationSentAt,omitempty"`
 VerificationAttempts int `json:"verificationAttempts,omitempty"`
 PasswordResetHash string `json:"passwordResetHash,omitempty"`
 PasswordResetExpiresAt int64 `json:"passwordResetExpiresAt,omitempty"`
 PasswordResetRequestedAt int64 `json:"passwordResetRequestedAt,omitempty"`
}

// SupportsPassword preserves native accounts and explicitly linked OAuth accounts.
func (u StoredUser) SupportsPassword() bool {
	return u.PasswordHash != "" && (u.AuthProvider == "" || u.AuthProvider == "define" || u.PasswordEnabled)
}

// ToPublic converts a StoredUser to a safe API User struct without PasswordHash.
func (u StoredUser) ToPublic() User {
	return User{
		ID:           u.ID,
		Name:         u.Name,
		Email:        u.Email,
		Role:         u.Role,
		Company:      u.Company,
		AuthProvider: u.AuthProvider,
 GoogleConnected:u.GoogleSubject!="",
 GitHubConnected:u.GitHubAccountID>0,
		HasPassword: u.SupportsPassword(),
		CreatedAt:    u.CreatedAt,
 VerificationPending:u.VerificationPending,
	}
}

// AuthSession tracks an active revocable bearer session.
type AuthSession struct {
	ID        string `json:"id"`
	UserID    string `json:"userId"`
	Role      string `json:"role"`
	ExpiresAt int64  `json:"expiresAt"`
	CreatedAt string `json:"createdAt"`
}

// ActiveFollowUp represents a pending adaptive follow-up prompt on an interview session.
type ActiveFollowUp struct {
	Prompt string `json:"prompt"`
	Reason string `json:"reason"`
}

// InterviewSession represents a persisted candidate AI interview session.
type InterviewSession struct {
 AIStage string `json:"aiStage,omitempty"`
 AIPrompt string `json:"aiPrompt,omitempty"`
 TerminatedAt string `json:"terminatedAt,omitempty"`
 Round int `json:"round,omitempty"`
 ApplicationID string `json:"applicationId,omitempty"`
 ReadyToComplete bool `json:"readyToComplete,omitempty"`
	ID                   string           `json:"id"`
	UserID               string           `json:"userId,omitempty"`
	CandidateName        string           `json:"candidateName"`
	CandidateEmail       string           `json:"candidateEmail"`
	RoleID               string           `json:"roleId"`
	RoleTitle            string           `json:"roleTitle"`
	Status               string           `json:"status"`
	CurrentQuestionIndex int              `json:"currentQuestionIndex"`
	HasFollowedUpCurrent bool             `json:"hasFollowedUpCurrent"`
	ActiveFollowUp       *ActiveFollowUp  `json:"activeFollowUp"`
	Turns                []TranscriptTurn `json:"turns"`
	CandidateRecordID    string           `json:"candidateRecordId,omitempty"`
	StartedAt            string           `json:"startedAt"`
	CompletedAt          string           `json:"completedAt,omitempty"`
}

// TurnEvaluation mirrors Frontend/src/utils/adaptiveEngine.ts TurnEvaluation.
type TurnEvaluation struct {
	TurnScore               int      `json:"turnScore"`
	MatchedSignals          []string `json:"matchedSignals"`
	MissingSignals          []string `json:"missingSignals"`
	RubricSignal            string   `json:"rubricSignal"`
	HasQuantitativeEvidence bool     `json:"hasQuantitativeEvidence"`
	HasTradeoffFraming      bool     `json:"hasTradeoffFraming"`
	WordCount               int      `json:"wordCount"`
}

// FinalInterviewEvaluation mirrors Frontend/src/utils/adaptiveEngine.ts FinalInterviewEvaluation.
type FinalInterviewEvaluation struct {
	OverallScore int              `json:"overallScore"`
	Scores       CompetencyScores `json:"scores"`
	Summary      string           `json:"summary"`
	Strengths    []string         `json:"strengths"`
	Improvements []string         `json:"improvements"`
}

// ValidCandidateStatuses lists allowed CandidateStatus values.
var ValidCandidateStatuses = map[string]bool{
	"New":            true,
	"Screening passed": true,
	"Hired": true,
	"AI Interviewed": true,
	"Shortlisted":    true,
	"Advanced":       true,
	"Rejected":       true,
}

// ValidResponseModes lists allowed ResponseMode values.
var ValidResponseModes = map[string]bool{
	"tts":        true,
	"voice":      true,
	"edited-tts": true,
}

// ContactMessage stores a contact form inquiry submitted via /contact.
type ContactMessage struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Email     string `json:"email"`
	Message   string `json:"message"`
	CreatedAt string `json:"createdAt"`
}
