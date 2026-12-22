"""Strict Pydantic v2 schemas for Resume and Job Description JSON outputs."""

from src.schemas.common import (
    CertificationItem,
    ContactInfo,
    DateRange,
    EducationItem,
    EmploymentType,
    ExperienceLevel,
    LanguageItem,
    ProficiencyLevel,
    SkillCategory,
    SkillItem,
    WorkMode,
)
from src.schemas.job_description import (
    ATSMatchingConfig,
    CompensationInfo,
    EducationDetail,
    ExperienceRequirement,
    JobDescriptionSchema,
    JobExtractionError,
    JobRequirements,
    LanguageRequirement,
)
from src.schemas.resume import (
    ProjectItem,
    ResumeSchema,
    WorkExperienceItem,
)

__all__ = [
    "ATSMatchingConfig",
    "CertificationItem",
    "CompensationInfo",
    "ContactInfo",
    "DateRange",
    "EducationDetail",
    "EducationItem",
    "EmploymentType",
    "ExperienceLevel",
    "ExperienceRequirement",
    "JobDescriptionSchema",
    "JobExtractionError",
    "JobRequirements",
    "LanguageItem",
    "LanguageRequirement",
    "ProficiencyLevel",
    "ProjectItem",
    "ResumeSchema",
    "SkillCategory",
    "SkillItem",
    "WorkExperienceItem",
    "WorkMode",
]
