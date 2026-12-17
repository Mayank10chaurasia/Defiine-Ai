"""Tests for section-aware long resume chunking and GLiNER2 PII redaction."""

from ATS.engine.chunker import chunk_resume
from ATS.providers.gliner_pii import GLiNER2PIIProvider
from src.schemas.common import ContactInfo, SkillItem
from src.schemas.resume import ResumeSchema, WorkExperienceItem


def test_long_resume_section_chunking():
    long_resp = ["Built distributed microservice pipelines with FastAPI and DynamoDB. " * 25]
    resume = ResumeSchema(
        resume_id="long_cv",
        full_name="Test User",
        summary="Experienced ML Engineer. " * 40,
        skills=[SkillItem(name="Python", canonical_name="Python")],
        work_experience=[
            WorkExperienceItem(company=f"Corp{i}", title="Engineer", responsibilities=long_resp)
            for i in range(5)
        ],
    )
    chunks = chunk_resume(resume, max_chars=800)
    assert len(chunks) >= 7
    assert all(len(c.text) <= 800 for c in chunks)
    assert any(c.section_type == "profile_skills" for c in chunks)
    assert any(c.section_type == "work_experience" for c in chunks)


def test_gliner_pii_redaction_blind_screening():
    pii = GLiNER2PIIProvider(use_gliner_model=False)
    resume = ResumeSchema(
        resume_id="pii_cv",
        full_name="Priya Nair",
        summary="Contact me at priya.nair@example.com or +91-9876543210.",
        contact=ContactInfo(
            email="priya.nair@example.com",
            phone="+91-9876543210",
            linkedin_url="https://linkedin.com/in/priyanair",
            location="Bengaluru, India",
        ),
        skills=[SkillItem(name="Python", canonical_name="Python")],
        work_experience=[
            WorkExperienceItem(
                company="NovaTech",
                title="ML Engineer",
                responsibilities=["Emailed results to client@corp.com."],
            )
        ],
    )
    blind, count = pii.redact_resume_schema(resume)
    assert blind.full_name == "[REDACTED_PERSON]"
    assert blind.contact.email == "[REDACTED_EMAIL]"
    assert blind.contact.phone == "[REDACTED_PHONE]"
    assert "priya.nair@example.com" not in (blind.summary or "")
    assert "client@corp.com" not in blind.work_experience[0].responsibilities[0]
    assert count >= 6
