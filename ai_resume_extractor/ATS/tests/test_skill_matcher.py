"""Tests for taxonomy-first skill matching and anti-collision guards."""

from ATS.engine.skill_matcher import TaxonomySkillMatcher
from src.schemas.common import SkillItem


def test_java_never_matches_javascript():
    matcher = TaxonomySkillMatcher()
    res = matcher.match_skills(
        required_skills=[SkillItem(name="Java", canonical_name="Java")],
        preferred_skills=[],
        candidate_skills=[SkillItem(name="JavaScript", canonical_name="JavaScript")],
    )
    assert res.required_details[0].matched is False
    assert res.missing_required == ["Java"]
    assert res.required_coverage == 0.0


def test_soft_skills_excluded_and_or_alternatives_and_prose_match():
    matcher = TaxonomySkillMatcher()
    res = matcher.match_skills(
        required_skills=[
            SkillItem(name="Python", canonical_name="Python", category="technical_skill"),
            SkillItem(name="MongoDB or MySQL", canonical_name="MongoDB or MySQL", category="technical_skill"),
            SkillItem(name="REST API", canonical_name="REST API", category="technical_skill"),
            SkillItem(name="Communication", canonical_name="Communication", category="soft_skill"),
        ],
        preferred_skills=[],
        candidate_skills=[
            SkillItem(name="Python", canonical_name="Python"),
            SkillItem(name="MySQL", canonical_name="MySQL"),
        ],
        resume_prose="Designed and built scalable REST APIs for e-commerce backend.",
    )
    # Soft skill ("Communication") is excluded from technical required skills
    assert len(res.required_details) == 3
    assert res.required_coverage == 1.0
    assert res.weighted_skill_score == 100.0
    assert res.missing_required == []


def test_aliases_and_exact_taxonomy_match():
    matcher = TaxonomySkillMatcher()
    res = matcher.match_skills(
        required_skills=[
            SkillItem(name="Python", canonical_name="Python"),
            SkillItem(name="Kubernetes", canonical_name="Kubernetes"),
            SkillItem(name="JavaScript", canonical_name="JavaScript"),
        ],
        preferred_skills=[SkillItem(name="PostgreSQL", canonical_name="PostgreSQL")],
        candidate_skills=[
            SkillItem(name="py", canonical_name="py"),
            SkillItem(name="k8s", canonical_name="k8s"),
            SkillItem(name="js", canonical_name="js"),
            SkillItem(name="postgres", canonical_name="postgres"),
        ],
    )
    assert res.required_coverage == 1.0
    assert res.preferred_coverage == 1.0
    assert res.weighted_skill_score == 100.0
    assert all(d.matched for d in res.required_details)


def test_c_and_r_anti_collision():
    matcher = TaxonomySkillMatcher()
    res = matcher.match_skills(
        required_skills=[
            SkillItem(name="C", canonical_name="C"),
            SkillItem(name="R", canonical_name="R"),
        ],
        preferred_skills=[],
        candidate_skills=[
            SkillItem(name="C++", canonical_name="C++"),
            SkillItem(name="React", canonical_name="React"),
        ],
    )
    assert res.required_coverage == 0.0


def test_soft_skills_excluded_and_or_alternatives_and_prose_match():
    matcher = TaxonomySkillMatcher()
    res = matcher.match_skills(
        required_skills=[
            SkillItem(name="Python", canonical_name="Python", category="technical_skill"),
            SkillItem(name="MongoDB or MySQL", canonical_name="MongoDB or MySQL", category="technical_skill"),
            SkillItem(name="REST API", canonical_name="REST API", category="technical_skill"),
            SkillItem(name="Communication", canonical_name="Communication", category="soft_skill"),
        ],
        preferred_skills=[],
        candidate_skills=[
            SkillItem(name="Python", canonical_name="Python"),
            SkillItem(name="MySQL", canonical_name="MySQL"),
        ],
        resume_prose="Designed and built scalable REST APIs for e-commerce backend.",
    )
    # Soft skill ("Communication") is excluded from technical required skills
    assert len(res.required_details) == 3
    assert res.required_coverage == 1.0
    assert res.weighted_skill_score == 100.0
    assert res.missing_required == []
