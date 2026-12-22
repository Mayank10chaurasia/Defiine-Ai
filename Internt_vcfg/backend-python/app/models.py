from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class RubricQuestion(BaseModel):
    id: str
    topic: str
    question_prompt: str
    expected_concepts: List[str] = Field(default_factory=list)
    reference_answer: str = ""
    weight: float = 1.0


class RecruiterProfile(BaseModel):
    company_name: str = "TechCorp"
    role_title: str
    seniority: str = "Mid-Senior"
    required_skills: List[str] = Field(default_factory=list)
    nice_to_have_skills: List[str] = Field(default_factory=list)
    interview_style: str = "conversational_technical"
    max_questions: int = 5
    rubric_questions: List[RubricQuestion] = Field(default_factory=list)
    extra_context: Dict[str, Any] = Field(default_factory=dict)


class CandidateProfile(BaseModel):
    candidate_id: str = "cand-001"
    full_name: str
    years_experience: Optional[float] = None
    claimed_skills: List[str] = Field(default_factory=list)
    projects: List[str] = Field(default_factory=list)
    resume_summary: str = ""
    extra_context: Dict[str, Any] = Field(default_factory=dict)


class TelemetrySample(BaseModel):
    calibrated: bool = False
    head_down: float = 0
    head_side: float = 0
    timestamp_ms: int
    gaze_x: float = 0.0  # -1.0 (far left) to +1.0 (far right), 0.0 = center
    gaze_y: float = 0.0  # -1.0 (top) to +1.0 (bottom), 0.0 = center
    head_yaw: float = 0.0  # degrees
    head_pitch: float = 0.0  # degrees
    looking_at_screen: bool = True
    faces_detected: int = 1
    tab_hidden: bool = False
    clipboard_paste: bool = False
    lip_moving: bool = False


class PlanInterviewRequest(BaseModel):
    include_audio: bool = True
    session_id: str
    recruiter: RecruiterProfile
    candidate: CandidateProfile


class PlanInterviewResponse(BaseModel):
    opening_text: str
    opening_audio_b64: Optional[str] = None
    planned_topics: List[str]
    model_used: str


class TurnProcessRequest(BaseModel):
    review_only: bool = False
    include_audio: bool = True
    session_id: str
    turn_index: int
    interview_stage: str = "INTRO"  # INTRO | TECHNICAL | FOLLOW_UP | CANDIDATE_QA | WRAP_UP
    topic_index: int = 0
    follow_up_count: int = 0
    max_follow_ups: int = Field(default=2, ge=0, le=3)
    graded_scores: List[float] = Field(default_factory=list)
    recruiter: RecruiterProfile
    candidate: CandidateProfile
    current_question: str
    expected_concepts: List[str] = Field(default_factory=list)
    reference_answer: str = ""
    audio_b64: Optional[str] = None
    audio_sample_rate: int = 16000
    transcript_override: Optional[str] = None
    response_latency_ms: int = 900
    telemetry: List[TelemetrySample] = Field(default_factory=list)
    conversation_history: List[Dict[str, str]] = Field(default_factory=list)


class ConfidenceBreakdown(BaseModel):
    overall_confidence: float  # 0 - 100
    acoustic_stability: float  # 0 - 100
    speaking_rate_wpm: float
    pause_ratio: float
    filler_count: int
    hedge_count: int
    tone_label: str  # "Confident", "Steady", "Hesitant", "Nervous"


class CheatingBreakdown(BaseModel):
    risk_score: float  # 0 - 100
    risk_level: str  # "LOW", "MEDIUM", "HIGH"
    ai_reading_probability: float  # 0 - 100
    gaze_off_screen_ratio: float
    reading_saccades_detected: int
    tab_switches: int
    clipboard_pastes: int
    multi_face_events: int
    secondary_voice_detected: bool
    flags: List[str] = Field(default_factory=list)


class ScoreBreakdown(BaseModel):
    answer_equate_score: float  # 0 - 100 (Embed-1B semantic equivalence)
    rerank_score: float = 0.0  # 0 - 100 (Rerank-1B rubric relevance)
    rubric_score: float  # 0 - 100 (LLM evaluation)
    combined_score: float  # 0 - 100
    matched_concepts: List[str] = Field(default_factory=list)
    missing_concepts: List[str] = Field(default_factory=list)
    evaluator_feedback: str
    evaluator_model: str


class TurnProcessResponse(BaseModel):
    cleaned_transcript: str
    noise_removed: bool
    confidence: ConfidenceBreakdown
    cheating: CheatingBreakdown
    score: ScoreBreakdown
    next_ai_text: str
    next_ai_audio_b64: Optional[str] = None
    next_question_topic: str
    next_stage: str = "TECHNICAL"
    next_topic_index: int = 0
    next_follow_up_count: int = 0
    should_end_interview: bool
    fast_llm_model: str
    ai_thinking: str = ""
    bench_models_used: List[str] = Field(default_factory=list)
    safety_flags: List[str] = Field(default_factory=list)
    latency_ms: int
