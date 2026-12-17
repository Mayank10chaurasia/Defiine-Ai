"""Tests for rapidfuzz skill normalization and dateparser ISO date normalization."""

from src.extractors.normalizer import DataNormalizer
from src.schemas.common import DateRange, SkillItem


def test_date_normalization():
    norm = DataNormalizer()
    assert norm.normalize_date_str("March 2022") == "2022-03"
    assert norm.normalize_date_str("Dec 1, 2026") == "2026-12-01"
    assert norm.normalize_date_str("2020") == "2020-01"
    assert norm.normalize_date_str("Present") is None

    dr = norm.normalize_date_range(
        DateRange(start_date="Jan 2021", end_date="Present", is_current=False)
    )
    assert dr.start_date == "2021-01"
    assert dr.end_date is None
    assert dr.is_current is True

    # Multilingual "current" tokens (Japanese, Hindi, German)
    for token in ("現在", "वर्तमान", "heute"):
        dr_ml = norm.normalize_date_range(
            DateRange(start_date="2023-04", end_date=token, is_current=False)
        )
        assert dr_ml.is_current is True
        assert dr_ml.end_date is None


def test_skill_normalization_and_deduplication():
    norm = DataNormalizer()
    skills = [
        SkillItem(name="py", canonical_name="py"),
        SkillItem(name="Python 3", canonical_name="Python 3"),
        SkillItem(name="k8s", canonical_name="k8s"),
        SkillItem(name="reactjs", canonical_name="reactjs"),
    ]
    deduped = norm.deduplicate_skills(skills)
    names = [s.canonical_name for s in deduped]
    assert names == ["Python", "Kubernetes", "React"]
    assert deduped[0].category == "programming_language"
    assert deduped[1].category == "cloud_devops"
    assert deduped[2].category == "framework_library"
