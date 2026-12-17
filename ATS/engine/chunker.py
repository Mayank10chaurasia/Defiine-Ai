"""Section-aware chunking for long resumes and job descriptions."""

from __future__ import annotations

from dataclasses import dataclass

from src.schemas.job_description import JobDescriptionSchema
from src.schemas.resume import ResumeSchema


@dataclass(frozen=True)
class ResumeChunk:
    """Logical section chunk sized for embedding and reranking model input limits."""

    section_type: str
    chunk_index: int
    text: str
    weight: float = 1.0


def _split_long_text(text: str, max_chars: int) -> list[str]:
    cleaned = text.strip()
    if not cleaned:
        return []
    if len(cleaned) <= max_chars:
        return [cleaned]

    chunks: list[str] = []
    start = 0
    while start < len(cleaned):
        end = min(start + max_chars, len(cleaned))
        if end < len(cleaned):
            split_at = cleaned.rfind(" ", start, end)
            if split_at > start + max_chars // 2:
                end = split_at
        part = cleaned[start:end].strip()
        if part:
            chunks.append(part)
        start = end
    return chunks


def chunk_resume(resume: ResumeSchema, max_chars: int = 1400) -> list[ResumeChunk]:
    """
    Chunk a ResumeSchema by logical sections (profile/skills, each work experience,
    projects, education/certifications) so long resumes fit within Embed 1B / Rerank 1B limits.
    """
    chunks: list[ResumeChunk] = []
    idx = 0

    # 1. Headline + Summary + Skills
    skill_names = ", ".join(s.canonical_name or s.name for s in resume.skills)
    header_parts = [
        f"Headline: {resume.headline}" if resume.headline else "",
        f"Total Experience: {resume.total_years_experience} years"
        if resume.total_years_experience is not None
        else "",
        f"Summary: {resume.summary}" if resume.summary else "",
        f"Skills: {skill_names}" if skill_names else "",
    ]
    header_text = "\n".join(p for p in header_parts if p)
    for part in _split_long_text(header_text, max_chars):
        chunks.append(ResumeChunk(section_type="profile_skills", chunk_index=idx, text=part, weight=1.25))
        idx += 1

    # 2. Work Experience (per role)
    for exp in resume.work_experience:
        resp = "\n- ".join(exp.responsibilities)
        tech = ", ".join(exp.technologies_used)
        role_text = "\n".join(
            p
            for p in [
                f"Role: {exp.title} at {exp.company}",
                f"Dates: {exp.date_range.start_date or ''} to {'Present' if exp.date_range.is_current else (exp.date_range.end_date or '')}",
                f"Responsibilities:\n- {resp}" if resp else "",
                f"Technologies: {tech}" if tech else "",
            ]
            if p
        )
        for part in _split_long_text(role_text, max_chars):
            chunks.append(ResumeChunk(section_type="work_experience", chunk_index=idx, text=part, weight=1.15))
            idx += 1

    # 3. Projects
    for proj in resume.projects:
        proj_text = "\n".join(
            p
            for p in [
                f"Project: {proj.name}",
                f"Role: {proj.role}" if proj.role else "",
                f"Description: {proj.description}" if proj.description else "",
                f"Technologies: {', '.join(proj.technologies)}" if proj.technologies else "",
            ]
            if p
        )
        for part in _split_long_text(proj_text, max_chars):
            chunks.append(ResumeChunk(section_type="projects", chunk_index=idx, text=part, weight=1.0))
            idx += 1

    # 4. Education + Certifications
    edu_lines = [
        f"{e.degree or ''} {e.field_of_study or ''} - {e.institution}".strip()
        for e in resume.education
    ]
    cert_lines = [c.name for c in resume.certifications]
    edu_cert_text = "\n".join(
        p
        for p in [
            "Education: " + "; ".join(edu_lines) if edu_lines else "",
            "Certifications: " + "; ".join(cert_lines) if cert_lines else "",
        ]
        if p
    )
    for part in _split_long_text(edu_cert_text, max_chars):
        chunks.append(ResumeChunk(section_type="education_certs", chunk_index=idx, text=part, weight=0.85))
        idx += 1

    if not chunks:
        chunks.append(ResumeChunk(section_type="empty", chunk_index=0, text="No resume content", weight=1.0))

    return chunks


def chunk_job_description(job: JobDescriptionSchema, max_chars: int = 1800) -> str:
    """Create a concise, bounded query representation of a JobDescriptionSchema."""
    req_skills = ", ".join(s.canonical_name or s.name for s in job.requirements.required_skills)
    pref_skills = ", ".join(s.canonical_name or s.name for s in job.requirements.preferred_skills)
    resp = "\n- ".join(job.responsibilities[:12])
    exp = job.requirements.experience

    parts = [
        f"Job Title: {job.job_title or ''}",
        f"Seniority: {job.seniority}" if job.seniority else "",
        f"Summary: {job.summary}" if job.summary else "",
        f"Required Experience: {exp.min_years_experience} to {exp.max_years_experience} years"
        if exp.min_years_experience is not None
        else "",
        f"Required Skills: {req_skills}" if req_skills else "",
        f"Preferred Skills: {pref_skills}" if pref_skills else "",
        f"Responsibilities:\n- {resp}" if resp else "",
    ]
    combined = "\n".join(p for p in parts if p).strip()
    return combined[:max_chars]
