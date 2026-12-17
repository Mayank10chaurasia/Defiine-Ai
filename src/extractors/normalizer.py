"""Skill normalization (rapidfuzz) and date normalization (dateparser)."""

from __future__ import annotations

import re
from typing import Iterable

import dateparser
from rapidfuzz import fuzz, process

from src.schemas.common import DateRange, SkillCategory, SkillItem
from src.schemas.job_description import JobDescriptionSchema
from src.schemas.resume import ResumeSchema

# Canonical skill taxonomy: canonical_name -> category
CANONICAL_SKILLS: dict[str, SkillCategory] = {
    "Python": "programming_language",
    "JavaScript": "programming_language",
    "TypeScript": "programming_language",
    "Java": "programming_language",
    "C++": "programming_language",
    "C#": "programming_language",
    "Go": "programming_language",
    "Rust": "programming_language",
    "SQL": "programming_language",
    "R": "programming_language",
    "React": "framework_library",
    "Next.js": "framework_library",
    "Angular": "framework_library",
    "Vue.js": "framework_library",
    "Node.js": "framework_library",
    "FastAPI": "framework_library",
    "Django": "framework_library",
    "Flask": "framework_library",
    "Spring Boot": "framework_library",
    "PyTorch": "ai_ml",
    "TensorFlow": "ai_ml",
    "scikit-learn": "ai_ml",
    "LangChain": "ai_ml",
    "Hugging Face": "ai_ml",
    "Large Language Models": "ai_ml",
    "Machine Learning": "ai_ml",
    "Deep Learning": "ai_ml",
    "Natural Language Processing": "ai_ml",
    "Computer Vision": "ai_ml",
    "RAG": "ai_ml",
    "PostgreSQL": "database",
    "MySQL": "database",
    "MongoDB": "database",
    "Redis": "database",
    "DynamoDB": "database",
    "Elasticsearch": "database",
    "Snowflake": "database",
    "AWS": "cloud_devops",
    "Google Cloud": "cloud_devops",
    "Microsoft Azure": "cloud_devops",
    "Docker": "cloud_devops",
    "Kubernetes": "cloud_devops",
    "Terraform": "cloud_devops",
    "CI/CD": "cloud_devops",
    "Git": "tool_platform",
    "Linux": "tool_platform",
    "Apache Kafka": "tool_platform",
    "Apache Spark": "tool_platform",
    "Agile": "methodology",
    "Scrum": "methodology",
    "Communication": "soft_skill",
    "Leadership": "soft_skill",
    "Problem Solving": "soft_skill",
}

SKILL_ALIASES: dict[str, str] = {
    "py": "Python",
    "python3": "Python",
    "python 3": "Python",
    "js": "JavaScript",
    "ts": "TypeScript",
    "reactjs": "React",
    "react.js": "React",
    "nextjs": "Next.js",
    "vuejs": "Vue.js",
    "nodejs": "Node.js",
    "node": "Node.js",
    "postgres": "PostgreSQL",
    "psql": "PostgreSQL",
    "mongo": "MongoDB",
    "amazon web services": "AWS",
    "gcp": "Google Cloud",
    "azure": "Microsoft Azure",
    "k8s": "Kubernetes",
    "ml": "Machine Learning",
    "dl": "Deep Learning",
    "nlp": "Natural Language Processing",
    "cv": "Computer Vision",
    "llm": "Large Language Models",
    "llms": "Large Language Models",
    "genai": "Large Language Models",
    "generative ai": "Large Language Models",
    "sklearn": "scikit-learn",
    "tf": "TensorFlow",
    "dynamo": "DynamoDB",
    "aws dynamodb": "DynamoDB",
}

CURRENT_DATE_TOKENS = {
    "present",
    "current",
    "now",
    "ongoing",
    "today",
    "till date",
    "現在",
    "在職中",
    "至今",
    "现在",
    "वर्तमान",
    "अभी",
    "heute",
    "aktuell",
    "présent",
    "actuel",
    "presente",
    "actual",
    "atual",
    "الآن",
    "حالي",
}


class DataNormalizer:
    """Normalizes dates and skills so downstream AI models receive clean, uniform JSON."""

    def __init__(self, skill_match_threshold: int = 86) -> None:
        self.skill_match_threshold = skill_match_threshold
        self._canonical_names = list(CANONICAL_SKILLS.keys())

    def normalize_date_str(self, raw: str | None) -> str | None:
        """Convert arbitrary date strings to ISO YYYY-MM or YYYY-MM-DD."""
        if not raw:
            return None
        cleaned = raw.strip()
        if not cleaned or cleaned.lower() in CURRENT_DATE_TOKENS | {"n/a", "na", "none", "null", "-"}:
            return None

        # Already ISO YYYY-MM or YYYY-MM-DD
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", cleaned):
            return cleaned
        if re.fullmatch(r"\d{4}-\d{2}", cleaned):
            return cleaned
        if re.fullmatch(r"\d{4}", cleaned):
            return f"{cleaned}-01"

        parsed = dateparser.parse(
            cleaned,
            settings={"PREFER_DAY_OF_MONTH": "first", "RETURN_AS_TIMEZONE_AWARE": False},
        )
        if not parsed:
            return None

        # If day was explicitly present in input, keep YYYY-MM-DD; otherwise YYYY-MM
        has_day = bool(re.search(r"\b\d{1,2}\b", cleaned) and not re.fullmatch(r"[A-Za-z]+\s+\d{4}", cleaned))
        if has_day and re.search(r"[-/,\s]\d{1,2}[-/,\s]", f" {cleaned} "):
            return parsed.strftime("%Y-%m-%d")
        return parsed.strftime("%Y-%m")

    def normalize_date_range(self, dr: DateRange) -> DateRange:
        """Normalize start_date, end_date, and is_current on a DateRange."""
        end_raw = (dr.end_date or "").strip().lower()
        is_current = dr.is_current or (end_raw in CURRENT_DATE_TOKENS)
        start_iso = self.normalize_date_str(dr.start_date)
        end_iso = None if is_current else self.normalize_date_str(dr.end_date)
        return DateRange(start_date=start_iso, end_date=end_iso, is_current=is_current)

    def normalize_skill(self, skill: SkillItem) -> SkillItem:
        """Normalize a SkillItem's canonical_name and category via aliases + guarded rapidfuzz."""
        raw_name = skill.name.strip()
        lowered = raw_name.lower()

        if lowered in SKILL_ALIASES:
            canonical = SKILL_ALIASES[lowered]
            category = CANONICAL_SKILLS.get(canonical, skill.category)
            return skill.model_copy(update={"canonical_name": canonical, "category": category})

        # Never fuzzy-collapse compound / OR-expression skills (e.g. "MongoDB or MySQL")
        if re.search(r"\b(?:or|and|such as)\b|[/,()]", lowered):
            return skill.model_copy(update={"canonical_name": skill.canonical_name or raw_name})

        match = process.extractOne(
            raw_name,
            self._canonical_names,
            scorer=fuzz.WRatio,
            score_cutoff=self.skill_match_threshold,
        )
        if match and len(raw_name) <= len(match[0]) * 2.2:
            canonical = match[0]
            category = CANONICAL_SKILLS.get(canonical, skill.category)
            return skill.model_copy(update={"canonical_name": canonical, "category": category})

        return skill.model_copy(update={"canonical_name": skill.canonical_name or raw_name})

    def deduplicate_skills(self, skills: Iterable[SkillItem]) -> list[SkillItem]:
        """Normalize and deduplicate skills by canonical_name (case-insensitive)."""
        seen: dict[str, SkillItem] = {}
        for item in skills:
            norm = self.normalize_skill(item)
            key = norm.canonical_name.lower()
            if key not in seen:
                seen[key] = norm
        return list(seen.values())

    def normalize_resume(self, resume: ResumeSchema) -> ResumeSchema:
        """Apply date and skill normalization across an entire ResumeSchema."""
        norm_skills = self.deduplicate_skills(resume.skills)
        norm_exp = [
            exp.model_copy(update={"date_range": self.normalize_date_range(exp.date_range)})
            for exp in resume.work_experience
        ]
        norm_edu = [
            edu.model_copy(update={"date_range": self.normalize_date_range(edu.date_range)})
            for edu in resume.education
        ]
        norm_certs = [
            cert.model_copy(
                update={
                    "issue_date": self.normalize_date_str(cert.issue_date),
                    "expiry_date": self.normalize_date_str(cert.expiry_date),
                }
            )
            for cert in resume.certifications
        ]
        return resume.model_copy(
            update={
                "skills": norm_skills,
                "work_experience": norm_exp,
                "education": norm_edu,
                "certifications": norm_certs,
            }
        )

    def normalize_job_description(self, job: JobDescriptionSchema) -> JobDescriptionSchema:
        """Apply date and skill normalization across a JobDescriptionSchema."""
        norm_req_skills = self.deduplicate_skills(job.requirements.required_skills)
        norm_pref_skills = self.deduplicate_skills(job.requirements.preferred_skills)
        norm_reqs = job.requirements.model_copy(
            update={
                "required_skills": norm_req_skills,
                "preferred_skills": norm_pref_skills,
            }
        )
        return job.model_copy(
            update={
                "posted_date": self.normalize_date_str(job.posted_date),
                "application_deadline": self.normalize_date_str(job.application_deadline),
                "requirements": norm_reqs,
            }
        )
