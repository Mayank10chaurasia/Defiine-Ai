"""Strict Pydantic v2 schemas for Defiine-AI ATS scoring and ranking outputs."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class ATSBaseModel(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)


class SkillMatchDetail(ATSBaseModel):
    """Per-skill match result with match method."""

    required_skill: str
    matched_candidate_skill: str | None = None
    matched: bool
    match_method: Literal["exact_canonical", "alias", "fuzzy_fallback", "none"] = "none"
    confidence: float = Field(ge=0.0, le=1.0)


class ExperienceMatchDetail(ATSBaseModel):
    """Experience evaluation against JD requirements."""

    candidate_years: float | None = None
    required_min_years: float | None = None
    required_max_years: float | None = None
    freshers_accepted: bool | None = None
    meets_minimum: bool = True
    score: float = Field(ge=0.0, le=100.0)


class EducationMatchDetail(ATSBaseModel):
    """Education evaluation against mandatory/preferred JD education."""

    required_level: str | None = None
    candidate_highest_level: str | None = None
    meets_mandatory_education: bool = True
    score: float = Field(ge=0.0, le=100.0)


class ATSScoreBreakdown(ATSBaseModel):
    """Explainable, calibrated, uncapped ATS score breakdown (0-100)."""

    overall_score: float = Field(ge=0.0, le=100.0)
    decision: Literal["shortlist", "review", "not_shortlisted"]
    needs_human_review: bool = False
    mandatory_gate_passed: bool
    gate_flags: list[str] = Field(default_factory=list)
    shortlist_threshold: float = 75.0
    review_threshold: float = 65.0
    thresholds_calibrated: bool = False
    skill_score: float = Field(ge=0.0, le=100.0)
    required_skill_coverage: float = Field(ge=0.0, le=1.0)
    preferred_skill_coverage: float = Field(ge=0.0, le=1.0)
    experience_detail: ExperienceMatchDetail
    education_detail: EducationMatchDetail
    semantic_similarity_score: float = Field(ge=0.0, le=100.0)
    rerank_score: float = Field(ge=0.0, le=100.0)
    matched_required_skills: list[SkillMatchDetail] = Field(default_factory=list)
    missing_required_skills: list[str] = Field(default_factory=list)
    matched_preferred_skills: list[SkillMatchDetail] = Field(default_factory=list)
    pii_redacted_fields_count: int = Field(default=0, ge=0)


class RankedCandidateResult(ATSBaseModel):
    """Ranked candidate entry for a Job Description."""

    rank: int = Field(ge=1)
    resume_id: str
    job_id: str
    blind_screening_applied: bool = True
    breakdown: ATSScoreBreakdown


class ATSBatchResult(ATSBaseModel):
    """Batch ATS ranking output for a Job Description against N resumes."""

    job_id: str
    job_title: str | None = None
    total_candidates: int = Field(ge=0)
    ranked_candidates: list[RankedCandidateResult] = Field(default_factory=list)
