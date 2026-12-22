package models

type RubricQuestion struct {
	ID               string   `json:"id" dynamodbav:"id"`
	Topic            string   `json:"topic" dynamodbav:"topic"`
	QuestionPrompt   string   `json:"question_prompt" dynamodbav:"question_prompt"`
	ExpectedConcepts []string `json:"expected_concepts" dynamodbav:"expected_concepts"`
	ReferenceAnswer  string   `json:"reference_answer" dynamodbav:"reference_answer"`
	Weight           float64  `json:"weight" dynamodbav:"weight"`
}

type RecruiterProfile struct {
	CompanyName       string                 `json:"company_name" dynamodbav:"company_name"`
	RoleTitle         string                 `json:"role_title" dynamodbav:"role_title"`
	Seniority         string                 `json:"seniority" dynamodbav:"seniority"`
	RequiredSkills    []string               `json:"required_skills" dynamodbav:"required_skills"`
	NiceToHaveSkills  []string               `json:"nice_to_have_skills" dynamodbav:"nice_to_have_skills"`
	InterviewStyle    string                 `json:"interview_style" dynamodbav:"interview_style"`
	MaxQuestions      int                    `json:"max_questions" dynamodbav:"max_questions"`
	RubricQuestions   []RubricQuestion       `json:"rubric_questions" dynamodbav:"rubric_questions"`
	ExtraContext      map[string]interface{} `json:"extra_context,omitempty" dynamodbav:"extra_context,omitempty"`
}

type CandidateProfile struct {
	CandidateID     string                 `json:"candidate_id" dynamodbav:"candidate_id"`
	FullName        string                 `json:"full_name" dynamodbav:"full_name"`
	YearsExperience float64                `json:"years_experience" dynamodbav:"years_experience"`
	ClaimedSkills   []string               `json:"claimed_skills" dynamodbav:"claimed_skills"`
	Projects        []string               `json:"projects" dynamodbav:"projects"`
	ResumeSummary   string                 `json:"resume_summary" dynamodbav:"resume_summary"`
	ExtraContext    map[string]interface{} `json:"extra_context,omitempty" dynamodbav:"extra_context,omitempty"`
}

type TelemetrySample struct {
	TimestampMs     int64   `json:"timestamp_ms" dynamodbav:"timestamp_ms"`
	GazeX           float64 `json:"gaze_x" dynamodbav:"gaze_x"`
	GazeY           float64 `json:"gaze_y" dynamodbav:"gaze_y"`
	HeadYaw         float64 `json:"head_yaw" dynamodbav:"head_yaw"`
	HeadPitch       float64 `json:"head_pitch" dynamodbav:"head_pitch"`
	LookingAtScreen bool    `json:"looking_at_screen" dynamodbav:"looking_at_screen"`
	FacesDetected   int     `json:"faces_detected" dynamodbav:"faces_detected"`
	TabHidden       bool    `json:"tab_hidden" dynamodbav:"tab_hidden"`
	ClipboardPaste  bool    `json:"clipboard_paste" dynamodbav:"clipboard_paste"`
	LipMoving       bool    `json:"lip_moving" dynamodbav:"lip_moving"`
}

type ConfidenceBreakdown struct {
	OverallConfidence float64 `json:"overall_confidence" dynamodbav:"overall_confidence"`
	AcousticStability float64 `json:"acoustic_stability" dynamodbav:"acoustic_stability"`
	SpeakingRateWPM   float64 `json:"speaking_rate_wpm" dynamodbav:"speaking_rate_wpm"`
	PauseRatio        float64 `json:"pause_ratio" dynamodbav:"pause_ratio"`
	FillerCount       int     `json:"filler_count" dynamodbav:"filler_count"`
	HedgeCount        int     `json:"hedge_count" dynamodbav:"hedge_count"`
	ToneLabel         string  `json:"tone_label" dynamodbav:"tone_label"`
}

type CheatingBreakdown struct {
	RiskScore              float64  `json:"risk_score" dynamodbav:"risk_score"`
	RiskLevel              string   `json:"risk_level" dynamodbav:"risk_level"`
	AIReadingProbability   float64  `json:"ai_reading_probability" dynamodbav:"ai_reading_probability"`
	GazeOffScreenRatio     float64  `json:"gaze_off_screen_ratio" dynamodbav:"gaze_off_screen_ratio"`
	ReadingSaccades        int      `json:"reading_saccades_detected" dynamodbav:"reading_saccades_detected"`
	TabSwitches            int      `json:"tab_switches" dynamodbav:"tab_switches"`
	ClipboardPastes        int      `json:"clipboard_pastes" dynamodbav:"clipboard_pastes"`
	MultiFaceEvents        int      `json:"multi_face_events" dynamodbav:"multi_face_events"`
	SecondaryVoiceDetected bool     `json:"secondary_voice_detected" dynamodbav:"secondary_voice_detected"`
	Flags                  []string `json:"flags" dynamodbav:"flags"`
}

type ScoreBreakdown struct {
	AnswerEquateScore float64  `json:"answer_equate_score" dynamodbav:"answer_equate_score"`
	RubricScore       float64  `json:"rubric_score" dynamodbav:"rubric_score"`
	CombinedScore     float64  `json:"combined_score" dynamodbav:"combined_score"`
	MatchedConcepts   []string `json:"matched_concepts" dynamodbav:"matched_concepts"`
	MissingConcepts   []string `json:"missing_concepts" dynamodbav:"missing_concepts"`
	EvaluatorFeedback string   `json:"evaluator_feedback" dynamodbav:"evaluator_feedback"`
	EvaluatorModel    string   `json:"evaluator_model" dynamodbav:"evaluator_model"`
}

type CreateSessionRequest struct {
	Recruiter RecruiterProfile `json:"recruiter"`
	Candidate CandidateProfile `json:"candidate"`
}

type SessionRecord struct {
	SessionID         string           `json:"session_id" dynamodbav:"session_id"`
	Status            string           `json:"status" dynamodbav:"status"`
	CreatedAt         string           `json:"created_at" dynamodbav:"created_at"`
	Recruiter         RecruiterProfile `json:"recruiter" dynamodbav:"recruiter"`
	Candidate         CandidateProfile `json:"candidate" dynamodbav:"candidate"`
	PlannedTopics     []string         `json:"planned_topics" dynamodbav:"planned_topics"`
	OverallScore      float64          `json:"overall_score" dynamodbav:"overall_score"`
	ConfidenceAvg     float64          `json:"confidence_avg" dynamodbav:"confidence_avg"`
	CheatingRiskScore float64          `json:"cheating_risk_score" dynamodbav:"cheating_risk_score"`
	WarningCount      int              `json:"warning_count" dynamodbav:"warning_count"`
	TerminationReason string           `json:"termination_reason,omitempty" dynamodbav:"termination_reason,omitempty"`
}

type TurnRecord struct {
	SessionID        string              `json:"session_id" dynamodbav:"session_id"`
	TurnIndex        int                 `json:"turn_index" dynamodbav:"turn_index"`
	Question         string              `json:"question" dynamodbav:"question"`
	Transcript       string              `json:"transcript" dynamodbav:"transcript"`
	Confidence       ConfidenceBreakdown `json:"confidence" dynamodbav:"confidence"`
	Cheating         CheatingBreakdown   `json:"cheating" dynamodbav:"cheating"`
	Score            ScoreBreakdown      `json:"score" dynamodbav:"score"`
	NextAIText       string              `json:"next_ai_text" dynamodbav:"next_ai_text"`
	LatencyMs        int                 `json:"latency_ms" dynamodbav:"latency_ms"`
	CreatedAt        string              `json:"created_at" dynamodbav:"created_at"`
}
