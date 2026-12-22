"""Tests for strict type enforcement and coercion in ResumeSchema and JobDescriptionSchema."""

from src.schemas.job_description import JobDescriptionSchema
from src.schemas.resume import ResumeSchema


def test_resume_schema_coerces_types_strictly():
    raw = {
        "full_name": "Jane Doe",
        "total_years_experience": "5.5 years",
        "skills": [
            {"name": "Python", "canonical_name": "Python", "category": "INVALID_CAT", "years_used": "4+"}
        ],
        "work_experience": [
            {
                "company": "Acme",
                "title": "Engineer",
                "date_range": {"start_date": "2022-01", "end_date": None, "is_current": "Present"},
                "responsibilities": "Built APIs, Wrote tests",
                "technologies_used": None,
            }
        ],
        "education": [
            {"institution": "MIT", "gpa": "3.9", "honors": None}
        ],
        "publications": None,
        "awards": "Best Paper",
    }
    model = ResumeSchema.model_validate(raw)
    assert model.total_years_experience == 5.5
    assert isinstance(model.total_years_experience, float)
    assert model.skills[0].category == "other"
    assert model.skills[0].years_used == 4.0
    assert model.work_experience[0].date_range.is_current is True
    assert model.work_experience[0].responsibilities == ["Built APIs", "Wrote tests"]
    assert model.work_experience[0].technologies_used == []
    assert model.education[0].gpa == 3.9
    assert model.education[0].honors == []
    assert model.publications == []
    assert model.awards == ["Best Paper"]


def test_job_schema_coerces_salary_and_enums():
    raw = {
        "job_title": "ML Engineer",
        "work_mode": "Hybrid",
        "employment_type": "FULL TIME",
        "seniority": "Senior",
        "responsibilities": None,
        "languages": {
            "document_language": "en",
            "required_languages": ["English"],
            "preferred_languages": None,
        },
        "requirements": {
            "experience": {
                "min_years_experience": "4+ years",
                "max_years_experience": "N/A",
                "experience_level": "Senior",
                "freshers_accepted": False,
            },
            "mandatory_education": {
                "minimum_level": "Bachelor's",
                "fields": "Computer Science, Engineering",
                "alternatives_allowed": "Yes",
            },
        },
        "compensation": {
            "salary_min": "120,000",
            "salary_max": "$150000",
            "currency": "USD",
            "period": "Annual",
            "equity_offered": "Yes",
            "benefits": None,
        },
        "ats_matching_config": {
            "mandatory_criteria": ["Python"],
            "preferred_criteria": None,
            "disqualifying_criteria": None,
            "configurable_scoring": True,
        },
    }
    job = JobDescriptionSchema.model_validate(raw)
    assert job.work_mode == "hybrid"
    assert job.employment_type == "full_time"
    assert job.responsibilities == []
    assert job.languages.document_language == "en"
    assert job.languages.preferred_languages == []
    assert job.requirements.experience.min_years_experience == 4.0
    assert job.requirements.experience.max_years_experience is None
    assert job.requirements.experience.experience_level == "senior"
    assert job.requirements.mandatory_education.fields == ["Computer Science", "Engineering"]
    assert job.requirements.mandatory_education.alternatives_allowed is True
    assert job.compensation.salary_min == 120000
    assert job.compensation.salary_max == 150000
    assert job.compensation.period == "annual"
    assert job.compensation.equity_offered is True
    assert job.compensation.benefits == []
    assert job.ats_matching_config.configurable_scoring is True
    assert job.ats_matching_config.preferred_criteria == []


def test_job_schema_coerces_null_nested_objects():
    job = JobDescriptionSchema.model_validate(
        {
            "job_title": "Data Analyst",
            "languages": None,
            "compensation": None,
            "ats_matching_config": None,
            "requirements": {
                "experience": None,
                "mandatory_education": None,
                "preferred_education": None,
                "required_skills": None,
                "preferred_skills": None,
            },
        }
    )
    assert job.requirements.preferred_education.minimum_level is None
    assert job.requirements.preferred_education.fields == []
    assert job.requirements.required_skills == []
    assert job.compensation.benefits == []
    assert job.ats_matching_config.configurable_scoring is True
