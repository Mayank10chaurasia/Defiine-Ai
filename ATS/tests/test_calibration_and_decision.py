"""Tests for uncapped scoring, Rerank/Embed calibration, gate flags, and decision bands."""

import numpy as np

from ATS.engine.scorer import ATSScoringConfig, HybridATSScorer
from ATS.providers.base import EmbeddingProvider, RerankProvider, RerankResult
from src.schemas.common import EducationItem, SkillItem
from src.schemas.job_description import (
    EducationDetail,
    ExperienceRequirement,
    JobDescriptionSchema,
    JobRequirements,
)
from src.schemas.resume import ResumeSchema


class _FixedEmbed(EmbeddingProvider):
    def __init__(self, sim: float = 0.55) -> None:
        self.sim = sim

    def embed_texts(self, texts: list[str], input_type: str = "passage") -> np.ndarray:
        if input_type == "query":
            return np.array([[1.0, 0.0]], dtype=np.float32)
        other = float(np.sqrt(max(0.0, 1.0 - self.sim * self.sim)))
        return np.array([[self.sim, other] for _ in texts], dtype=np.float32)


class _FixedRerank(RerankProvider):
    def __init__(self, logit: float = -3.5) -> None:
        self.logit = logit

    def rerank(self, query: str, documents: list[str], top_n: int | None = None) -> list[RerankResult]:
        return [RerankResult(index=i, score=self.logit) for i in range(len(documents))]


def test_calibrated_rerank_and_embed_reach_shortlist_for_strong_candidate():
    job = JobDescriptionSchema(
        job_id="jd1",
        job_title="Backend Engineer",
        requirements=JobRequirements(
            experience=ExperienceRequirement(min_years_experience=0.0, freshers_accepted=True),
            mandatory_education=EducationDetail(minimum_level="Bachelor's", alternatives_allowed=True),
            required_skills=[
                SkillItem(name="Python", canonical_name="Python", category="technical_skill"),
                SkillItem(name="REST API", canonical_name="REST API", category="technical_skill"),
                SkillItem(name="MongoDB or MySQL", canonical_name="MongoDB or MySQL", category="technical_skill"),
                SkillItem(name="Problem Solving", canonical_name="Problem Solving", category="soft_skill"),
            ],
        ),
    )
    resume = ResumeSchema(
        resume_id="cand1",
        full_name="Test Fresher",
        summary="Built REST APIs using Python and MySQL.",
        total_years_experience=0.5,
        skills=[
            SkillItem(name="Python", canonical_name="Python"),
            SkillItem(name="MySQL", canonical_name="MySQL"),
        ],
        education=[EducationItem(institution="State Univ", degree="B.Tech")],
    )

    scorer = HybridATSScorer(
        embed_provider=_FixedEmbed(sim=0.55),
        rerank_provider=_FixedRerank(logit=-3.2),
        config=ATSScoringConfig(),
    )
    bd = scorer.score(resume, job)
    assert bd.rerank_score > 65.0  # Calibrated from negative logit (-3.2), not 2.86
    assert bd.semantic_similarity_score > 60.0
    assert bd.overall_score >= 75.0
    assert bd.decision == "shortlist"
    assert bd.gate_flags == []
    assert bd.thresholds_calibrated is False


def test_uncapped_score_with_gate_flag_routes_to_review():
    job = JobDescriptionSchema(
        job_id="jd2",
        job_title="Senior Engineer",
        requirements=JobRequirements(
            experience=ExperienceRequirement(min_years_experience=5.0),
            required_skills=[SkillItem(name="Python", canonical_name="Python", category="technical_skill")],
        ),
    )
    resume = ResumeSchema(
        resume_id="cand2",
        full_name="Mid Dev",
        total_years_experience=2.0,  # > 1.5 yrs below 5.0 -> raises gate flag
        skills=[SkillItem(name="Python", canonical_name="Python")],
        education=[EducationItem(institution="Univ", degree="B.Tech")],
    )
    scorer = HybridATSScorer(
        embed_provider=_FixedEmbed(sim=0.65),
        rerank_provider=_FixedRerank(logit=-2.5),
        config=ATSScoringConfig(),
    )
    bd = scorer.score(resume, job)
    assert bd.overall_score > 45.0  # Uncapped!
    assert len(bd.gate_flags) == 1
    assert bd.needs_human_review is True
    assert bd.decision == "review"
