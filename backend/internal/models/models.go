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
type CandidateRecord struct {
	ID              string           `json:"id"`
	Name            string           `json:"name"`
	Email           string           `json:"email"`
	RoleID          string           `json:"roleId"`
	RoleTitle       string           `json:"roleTitle"`
	AppliedAt       string           `json:"appliedAt"`
	InterviewedAt   string           `json:"interviewedAt,omitempty"`
	Status          string           `json:"status"`
	OverallScore    int              `json:"overallScore"`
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
type InterviewTemplate struct {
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

// CompanyProfile stores onboarding details for a registered company/recruiter account.
type CompanyProfile struct {
	CompanyName        string `json:"companyName"`
	CompanySize        string `json:"companySize"`
	HasGST             bool   `json:"hasGst"`
	GSTNumber          string `json:"gstNumber,omitempty"`
	CompanyEmail       string `json:"companyEmail"`
	ContactNumber      string `json:"contactNumber"`
	AddressLine1       string `json:"addressLine1"`
	AddressLine2       string `json:"addressLine2,omitempty"`
	Address            string `json:"address,omitempty"`
	Country            string `json:"country"`
	OfficialWebsite    string `json:"officialWebsite"`
	CompanyLogo        string `json:"companyLogo"`
	IndustryType       string `json:"industryType"`
	FoundedYear        string `json:"foundedYear"`
	LinkedInProfile    string `json:"linkedinProfile"`
	CompanyDescription string `json:"companyDescription"`
	CompletedAt        string `json:"completedAt"`
}

// User represents an authenticated Define.ai account (candidate or recruiter).
type User struct {
	ID             string          `json:"id"`
	Name           string          `json:"name"`
	Email          string          `json:"email"`
	Role           string          `json:"role"`
	Roles          []string        `json:"roles,omitempty"`
	Company        string          `json:"company,omitempty"`
	CompanyProfile *CompanyProfile `json:"companyProfile,omitempty"`
	AuthProvider   string          `json:"authProvider,omitempty"`
	PasswordHash   string          `json:"-"`
	CreatedAt      string          `json:"createdAt"`
}

// StoredUser wraps User with passwordHash persisted only in store.json (never API JSON).
type StoredUser struct {
	ID             string          `json:"id"`
	Name           string          `json:"name"`
	Email          string          `json:"email"`
	Role           string          `json:"role"`
	Roles          []string        `json:"roles,omitempty"`
	Company        string          `json:"company,omitempty"`
	CompanyProfile *CompanyProfile `json:"companyProfile,omitempty"`
	AuthProvider   string          `json:"authProvider,omitempty"`
	PasswordHash   string          `json:"passwordHash"`
	CreatedAt      string          `json:"createdAt"`
}

// HasRole reports whether the user account is enabled for the given role.
func (u StoredUser) HasRole(role string) bool {
	if u.Role == role {
		return true
	}
	for _, r := range u.Roles {
		if r == role {
			return true
		}
	}
	return false
}

// EnsureRole adds role to u.Roles if not already present.
func (u *StoredUser) EnsureRole(role string) {
	if role != "recruiter" && role != "candidate" {
		return
	}
	if u.Role != "" && !u.hasExplicitRole(u.Role) {
		u.Roles = append(u.Roles, u.Role)
	}
	if !u.hasExplicitRole(role) {
		u.Roles = append(u.Roles, role)
	}
}

func (u StoredUser) hasExplicitRole(role string) bool {
	for _, r := range u.Roles {
		if r == role {
			return true
		}
	}
	return false
}

// ToPublic converts a StoredUser to a safe API User struct without PasswordHash.
func (u StoredUser) ToPublic() User {
	roles := append([]string(nil), u.Roles...)
	if len(roles) == 0 && u.Role != "" {
		roles = []string{u.Role}
	}
	return User{
		ID:             u.ID,
		Name:           u.Name,
		Email:          u.Email,
		Role:           u.Role,
		Roles:          roles,
		Company:        u.Company,
		CompanyProfile: u.CompanyProfile,
		AuthProvider:   u.AuthProvider,
		CreatedAt:      u.CreatedAt,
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
