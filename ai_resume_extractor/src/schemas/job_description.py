"""Strict Pydantic v2 schema for Defiine-AI ATS Recruiter Job Description JSON."""

from __future__ import annotations

from typing import Any, Literal
from pydantic import Field, field_validator

from src.schemas.common import (
    EmploymentType,
    ExperienceLevel,
    SkillItem,
    StrictBaseModel,
    WorkMode,
    coerce_optional_float,
    coerce_optional_int,
    coerce_str_list,
    normalize_literal,
)


def _coerce_optional_bool(value: Any) -> bool | None:
    if value is None:
        return None
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        low = value.strip().lower()
        if low in {"true", "yes", "1", "equity", "stock", "rsu"}:
            return True
        if low in {"false", "no", "0"}:
            return False
    return None


class EducationDetail(StrictBaseModel):
    """Normalized education requirement block."""

    minimum_level: str | None = Field(default=None, description="Minimum degree level, e.g., Bachelor's, Master's, or null")
    fields: list[str] = Field(default_factory=list, description="Accepted fields of study")
    alternatives_allowed: bool | None = Field(default=None, description="Whether equivalent experience/degrees are accepted")
    additional_requirements: list[str] = Field(default_factory=list)

    @field_validator("fields", "additional_requirements", mode="before")
    @classmethod
    def _norm_lists(cls, v: Any) -> list[str]:
        return coerce_str_list(v)

    @field_validator("alternatives_allowed", mode="before")
    @classmethod
    def _norm_bool(cls, v: Any) -> bool | None:
        return _coerce_optional_bool(v)


class ExperienceRequirement(StrictBaseModel):
    """Normalized experience requirements."""

    min_years_experience: float | None = Field(default=None, ge=0.0, le=50.0)
    max_years_experience: float | None = Field(default=None, ge=0.0, le=50.0)
    experience_level: ExperienceLevel | None = Field(default=None)
    freshers_accepted: bool | None = Field(default=None)
    internship_experience_accepted: bool | None = Field(default=None)

    @field_validator("min_years_experience", "max_years_experience", mode="before")
    @classmethod
    def _norm_years(cls, v: Any) -> float | None:
        val = coerce_optional_float(v)
        if val is not None and (val < 0.0 or val > 50.0):
            return None
        return val

    @field_validator("experience_level", mode="before")
    @classmethod
    def _norm_level(cls, v: Any) -> str | None:
        if v is None:
            return None
        val = normalize_literal(
            v,
            ("entry", "mid", "senior", "lead", "principal", "executive", "unknown"),
            "unknown",
        )
        return None if val == "unknown" else val

    @field_validator("freshers_accepted", "internship_experience_accepted", mode="before")
    @classmethod
    def _norm_bools(cls, v: Any) -> bool | None:
        return _coerce_optional_bool(v)


class LanguageRequirement(StrictBaseModel):
    """Document language vs explicitly required/preferred candidate languages."""

    document_language: str | None = Field(default=None, description="ISO 639-1 code of the JD text")
    required_languages: list[str] = Field(default_factory=list)
    preferred_languages: list[str] = Field(default_factory=list)

    @field_validator("required_languages", "preferred_languages", mode="before")
    @classmethod
    def _norm_langs(cls, v: Any) -> list[str]:
        return coerce_str_list(v)


class CompensationInfo(StrictBaseModel):
    """Structured salary and benefits details."""

    salary_min: int | None = Field(default=None, ge=0, description="Minimum salary as number or null")
    salary_max: int | None = Field(default=None, ge=0, description="Maximum salary as number or null")
    currency: str | None = Field(default=None, description="ISO 4217 currency code or null")
    period: Literal["hourly", "monthly", "annual"] | None = Field(default=None)
    equity_offered: bool | None = Field(default=None)
    benefits: list[str] = Field(default_factory=list)

    @field_validator("salary_min", "salary_max", mode="before")
    @classmethod
    def _norm_salary(cls, v: Any) -> int | None:
        val = coerce_optional_int(v)
        if val is not None and val < 0:
            return None
        return val

    @field_validator("period", mode="before")
    @classmethod
    def _norm_period(cls, v: Any) -> str | None:
        if v is None:
            return None
        val = normalize_literal(v, ("hourly", "monthly", "annual"), "")
        return val or None

    @field_validator("equity_offered", mode="before")
    @classmethod
    def _norm_equity(cls, v: Any) -> bool | None:
        return _coerce_optional_bool(v)

    @field_validator("benefits", mode="before")
    @classmethod
    def _norm_benefits(cls, v: Any) -> list[str]:
        return coerce_str_list(v)


class JobRequirements(StrictBaseModel):
    """Mandatory vs preferred qualifications and skills."""

    experience: ExperienceRequirement = Field(default_factory=ExperienceRequirement)
    mandatory_education: EducationDetail = Field(default_factory=EducationDetail)
    preferred_education: EducationDetail = Field(default_factory=EducationDetail)
    required_skills: list[SkillItem] = Field(default_factory=list)
    preferred_skills: list[SkillItem] = Field(default_factory=list)
    certifications_required: list[str] = Field(default_factory=list)
    certifications_preferred: list[str] = Field(default_factory=list)

    @field_validator("experience", "mandatory_education", "preferred_education", mode="before")
    @classmethod
    def _coerce_nested_none(cls, v: Any) -> Any:
        return {} if v is None else v

    @field_validator("required_skills", "preferred_skills", mode="before")
    @classmethod
    def _coerce_skills_none(cls, v: Any) -> Any:
        return [] if v is None else v

    @field_validator("certifications_required", "certifications_preferred", mode="before")
    @classmethod
    def _norm_certs(cls, v: Any) -> list[str]:
        return coerce_str_list(v)


class ATSMatchingConfig(StrictBaseModel):
    """ATS matching criteria without arbitrary scoring weights."""

    mandatory_criteria: list[str] = Field(default_factory=list)
    preferred_criteria: list[str] = Field(default_factory=list)
    disqualifying_criteria: list[str] = Field(default_factory=list)
    configurable_scoring: bool = Field(default=True)

    @field_validator("mandatory_criteria", "preferred_criteria", "disqualifying_criteria", mode="before")
    @classmethod
    def _norm_criteria(cls, v: Any) -> list[str]:
        return coerce_str_list(v)


class JobExtractionError(StrictBaseModel):
    """Structured error when input is not a valid job description."""

    code: str = Field(..., description="Error code, e.g., NOT_A_JOB_DESCRIPTION")
    message: str = Field(..., description="Human-readable error reason")


class JobDescriptionSchema(StrictBaseModel):
    """
    Canonical, strictly-typed Defiine-AI ATS Job Description JSON schema.
    """

    schema_version: Literal["1.0"] = Field(default="1.0")
    document_type: Literal["job_description"] = Field(default="job_description")
    job_id: str | None = Field(default=None, description="Source ID (local filename or DynamoDB key)")
    country_code: str | None = Field(
        default=None, description="ISO 3166-1 alpha-2 country code inferred from job location, or null"
    )
    job_title: str | None = Field(default=None, description="Official job title")
    company_name: str | None = Field(default=None, description="Hiring company name")
    department: str | None = Field(default=None, description="Department or team")
    location: str | None = Field(default=None, description="Job location")
    work_mode: WorkMode = Field(default="unspecified", description="remote, onsite, hybrid, or unspecified")
    employment_type: EmploymentType = Field(default="unspecified")
    seniority: str | None = Field(default=None, description="Seniority level if stated, or null")
    job_category: str | None = Field(default=None, description="Functional job category, e.g., Engineering, Sales")
    posted_date: str | None = Field(default=None, description="ISO date YYYY-MM-DD or YYYY-MM, or null")
    application_deadline: str | None = Field(default=None, description="ISO date YYYY-MM-DD or YYYY-MM, or null")
    summary: str | None = Field(default=None, description="Role overview / summary")
    responsibilities: list[str] = Field(default_factory=list)
    languages: LanguageRequirement = Field(default_factory=LanguageRequirement)
    requirements: JobRequirements = Field(default_factory=JobRequirements)
    compensation: CompensationInfo = Field(default_factory=CompensationInfo)
    ats_matching_config: ATSMatchingConfig = Field(default_factory=ATSMatchingConfig)
    recruiter_name: str | None = Field(default=None, description="Recruiter or hiring contact name")
    recruiter_email: str | None = Field(default=None, description="Recruiter contact email")
    application_url: str | None = Field(default=None, description="URL to apply")
    error: JobExtractionError | None = Field(default=None, description="Populated only if input is not a JD")

    @field_validator("work_mode", mode="before")
    @classmethod
    def _norm_work_mode(cls, v: Any) -> str:
        return normalize_literal(v, ("onsite", "remote", "hybrid", "unspecified"), "unspecified")

    @field_validator("employment_type", mode="before")
    @classmethod
    def _norm_emp_type(cls, v: Any) -> str:
        return normalize_literal(
            v,
            ("full_time", "part_time", "contract", "internship", "temporary", "unspecified"),
            "unspecified",
        )

    @field_validator("languages", "requirements", "compensation", "ats_matching_config", mode="before")
    @classmethod
    def _coerce_submodels_none(cls, v: Any) -> Any:
        return {} if v is None else v

    @field_validator("responsibilities", mode="before")
    @classmethod
    def _norm_resp(cls, v: Any) -> list[str]:
        return coerce_str_list(v)
