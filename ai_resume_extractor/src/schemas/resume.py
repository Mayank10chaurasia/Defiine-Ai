"""Strict Pydantic v2 schema for extracted Resume JSON."""

from __future__ import annotations

from typing import Any, Literal
from pydantic import Field, field_validator

from src.schemas.common import (
    CertificationItem,
    ContactInfo,
    DateRange,
    EducationItem,
    LanguageItem,
    SkillItem,
    StrictBaseModel,
    coerce_optional_float,
    coerce_str_list,
)


class WorkExperienceItem(StrictBaseModel):
    """Structured work experience entry."""

    company: str = Field(..., description="Employer / company name")
    title: str = Field(..., description="Job title / role")
    location: str | None = Field(default=None, description="Work location")
    date_range: DateRange = Field(default_factory=DateRange)
    responsibilities: list[str] = Field(
        default_factory=list, description="Key responsibilities and achievements"
    )
    technologies_used: list[str] = Field(
        default_factory=list, description="Technologies, tools, or frameworks used"
    )

    @field_validator("responsibilities", "technologies_used", mode="before")
    @classmethod
    def _norm_lists(cls, v: Any) -> list[str]:
        return coerce_str_list(v)


class ProjectItem(StrictBaseModel):
    """Structured project entry."""

    name: str = Field(..., description="Project title")
    description: str | None = Field(default=None, description="Concise project summary")
    role: str | None = Field(default=None, description="Candidate's role in the project")
    technologies: list[str] = Field(default_factory=list)
    url: str | None = Field(default=None, description="Project or repository URL")

    @field_validator("technologies", mode="before")
    @classmethod
    def _norm_tech(cls, v: Any) -> list[str]:
        return coerce_str_list(v)


class ResumeSchema(StrictBaseModel):
    """
    Canonical, strictly-typed Resume JSON schema.
    Guaranteed consistent data types for downstream AI models.
    """

    schema_version: Literal["1.0"] = Field(default="1.0")
    document_type: Literal["resume"] = Field(default="resume")
    resume_id: str | None = Field(default=None, description="Source ID (local filename or DynamoDB key)")
    country_code: str | None = Field(
        default=None, description="ISO 3166-1 alpha-2 country code inferred from location/context, e.g. IN, JP, US"
    )
    source_language: str | None = Field(
        default=None, description="ISO 639-1 language code of the original document, e.g. en, ja, hi, de"
    )
    full_name: str = Field(..., description="Candidate full name")
    headline: str | None = Field(default=None, description="Professional headline or current title")
    summary: str | None = Field(default=None, description="Professional summary")
    total_years_experience: float | None = Field(
        default=None, ge=0.0, le=70.0, description="Total years of professional experience"
    )
    contact: ContactInfo = Field(default_factory=ContactInfo)
    skills: list[SkillItem] = Field(default_factory=list)
    work_experience: list[WorkExperienceItem] = Field(default_factory=list)
    extracurricular_activities: list[WorkExperienceItem] = Field(
        default_factory=list,
        description="College clubs, student committees, hackathons, and volunteer roles (NOT paid jobs/internships)",
    )
    education: list[EducationItem] = Field(default_factory=list)
    projects: list[ProjectItem] = Field(default_factory=list)
    certifications: list[CertificationItem] = Field(default_factory=list)
    languages: list[LanguageItem] = Field(default_factory=list)
    publications: list[str] = Field(default_factory=list)
    awards: list[str] = Field(default_factory=list)

    @field_validator("total_years_experience", mode="before")
    @classmethod
    def _norm_total_exp(cls, v: Any) -> float | None:
        val = coerce_optional_float(v)
        if val is not None and (val < 0.0 or val > 70.0):
            return None
        return val

    @field_validator("contact", mode="before")
    @classmethod
    def _coerce_contact_none(cls, v: Any) -> Any:
        return {} if v is None else v

    @field_validator(
        "skills", "work_experience", "extracurricular_activities", "education", "projects", "certifications", "languages",
        mode="before",
    )
    @classmethod
    def _coerce_lists_none(cls, v: Any) -> Any:
        return [] if v is None else v

    @field_validator("publications", "awards", mode="before")
    @classmethod
    def _norm_str_lists(cls, v: Any) -> list[str]:
        return coerce_str_list(v)
