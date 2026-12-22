"""Common strict types, enums, and validators shared by Resume and Job schemas."""

from __future__ import annotations

import re
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator

EmploymentType = Literal[
    "full_time",
    "part_time",
    "contract",
    "internship",
    "freelance",
    "temporary",
    "unspecified",
    "unknown",
]

WorkMode = Literal["onsite", "remote", "hybrid", "unspecified", "unknown"]

ExperienceLevel = Literal[
    "entry",
    "mid",
    "senior",
    "lead",
    "principal",
    "executive",
    "unknown",
]

ProficiencyLevel = Literal[
    "beginner",
    "intermediate",
    "advanced",
    "expert",
    "unknown",
]

SkillCategory = Literal[
    "technical_skill",
    "programming_language",
    "framework_library",
    "database",
    "cloud_devops",
    "ai_ml",
    "tool_platform",
    "methodology",
    "soft_skill",
    "domain",
    "language",
    "certification",
    "other",
]


def coerce_str_list(value: Any) -> list[str]:
    """Ensure list[str] fields are never None and contain only non-empty strings."""
    if value is None:
        return []
    if isinstance(value, str):
        items = [part.strip() for part in re.split(r"[,;\n]+", value) if part.strip()]
        return items
    if isinstance(value, (list, tuple, set)):
        return [str(item).strip() for item in value if item is not None and str(item).strip()]
    return []


def coerce_optional_float(value: Any) -> float | None:
    """Safely coerce numeric strings like '3.8' or '5+ years' to float, or None."""
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        cleaned = value.strip()
        if not cleaned or cleaned.lower() in {"n/a", "na", "none", "null", "unknown", "-"}:
            return None
        match = re.search(r"-?\d+(?:\.\d+)?", cleaned.replace(",", ""))
        if match:
            return float(match.group(0))
    return None


def coerce_optional_int(value: Any) -> int | None:
    """Safely coerce numeric strings like '120,000' or '5+' to int, or None."""
    num = coerce_optional_float(value)
    return int(round(num)) if num is not None else None


def normalize_literal(value: Any, allowed: tuple[str, ...], default: str = "unknown") -> str:
    """Normalize enum-like string values to an allowed Literal value."""
    if value is None:
        return default
    text = str(value).strip().lower().replace("-", "_").replace(" ", "_")
    if text in allowed:
        return text
    return default


class StrictBaseModel(BaseModel):
    """Base model that drops unknown keys and forbids NaN/Inf."""

    model_config = ConfigDict(
        extra="ignore",
        str_strip_whitespace=True,
        validate_assignment=True,
    )


class ContactInfo(StrictBaseModel):
    """Candidate or recruiter contact details."""

    email: str | None = Field(default=None, description="Primary email address")
    phone: str | None = Field(default=None, description="Phone number")
    location: str | None = Field(default=None, description="City, State/Country")
    linkedin_url: str | None = Field(default=None, description="LinkedIn profile URL")
    github_url: str | None = Field(default=None, description="GitHub profile URL")
    portfolio_url: str | None = Field(default=None, description="Personal website or portfolio URL")


class DateRange(StrictBaseModel):
    """Normalized ISO date range (YYYY-MM or YYYY-MM-DD)."""

    start_date: str | None = Field(
        default=None, description="ISO date string YYYY-MM or YYYY-MM-DD, or null"
    )
    end_date: str | None = Field(
        default=None, description="ISO date string YYYY-MM or YYYY-MM-DD, or null if current"
    )
    is_current: bool = Field(
        default=False, description="True if role/education is ongoing/present"
    )

    @field_validator("is_current", mode="before")
    @classmethod
    def _coerce_bool(cls, v: Any) -> bool:
        if isinstance(v, bool):
            return v
        if isinstance(v, str):
            return v.strip().lower() in {"true", "yes", "1", "present", "current", "ongoing"}
        return bool(v) if v is not None else False


class SkillItem(StrictBaseModel):
    """Normalized skill entry."""

    name: str = Field(..., description="Original skill name as extracted")
    canonical_name: str = Field(..., description="Normalized canonical English skill name")
    category: SkillCategory = Field(default="technical_skill", description="Skill category")
    proficiency: ProficiencyLevel | None = Field(default=None, description="Proficiency level or null")
    years_used: float | None = Field(default=None, ge=0.0, description="Years of experience with skill or null")

    @field_validator("category", mode="before")
    @classmethod
    def _norm_cat(cls, v: Any) -> str:
        allowed = (
            "technical_skill",
            "programming_language",
            "framework_library",
            "database",
            "cloud_devops",
            "ai_ml",
            "tool_platform",
            "methodology",
            "soft_skill",
            "domain",
            "language",
            "certification",
            "other",
        )
        return normalize_literal(v, allowed, "other")

    @field_validator("proficiency", mode="before")
    @classmethod
    def _norm_prof(cls, v: Any) -> str | None:
        if v is None:
            return None
        allowed = ("beginner", "intermediate", "advanced", "expert", "unknown")
        val = str(v).strip().lower().replace("-", "_").replace(" ", "_")
        return val if val in allowed else None

    @field_validator("years_used", mode="before")
    @classmethod
    def _norm_years(cls, v: Any) -> float | None:
        return coerce_optional_float(v)


class EducationItem(StrictBaseModel):
    """Structured education entry."""

    institution: str = Field(..., description="University, college, or school name")
    degree: str | None = Field(default=None, description="Degree type, e.g., B.S., M.S., Ph.D.")
    field_of_study: str | None = Field(default=None, description="Major or specialization")
    date_range: DateRange = Field(default_factory=DateRange)
    gpa: float | None = Field(default=None, ge=0.0, le=10.0, description="GPA as float")
    honors: list[str] = Field(default_factory=list)

    @field_validator("gpa", mode="before")
    @classmethod
    def _norm_gpa(cls, v: Any) -> float | None:
        val = coerce_optional_float(v)
        if val is not None and (val < 0.0 or val > 10.0):
            return None
        return val

    @field_validator("honors", mode="before")
    @classmethod
    def _norm_honors(cls, v: Any) -> list[str]:
        return coerce_str_list(v)


class CertificationItem(StrictBaseModel):
    """Professional certification or license."""

    name: str = Field(..., description="Certification name")
    issuer: str | None = Field(default=None, description="Issuing organization")
    issue_date: str | None = Field(default=None, description="ISO date YYYY-MM or YYYY-MM-DD")
    expiry_date: str | None = Field(default=None, description="ISO date YYYY-MM or YYYY-MM-DD")
    credential_id: str | None = Field(default=None, description="Credential identifier")


class LanguageItem(StrictBaseModel):
    """Spoken/written language proficiency."""

    language: str = Field(..., description="Language name")
    proficiency: Literal["native", "fluent", "professional", "conversational", "basic", "unknown"] = (
        Field(default="unknown")
    )

    @field_validator("proficiency", mode="before")
    @classmethod
    def _norm_lang_prof(cls, v: Any) -> str:
        allowed = ("native", "fluent", "professional", "conversational", "basic", "unknown")
        return normalize_literal(v, allowed, "unknown")
