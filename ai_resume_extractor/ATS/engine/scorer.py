"""Industry-ready, calibrated Hybrid ATS Scorer with section chunking and explainability."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.special import expit

from ATS.engine.chunker import chunk_job_description, chunk_resume
from ATS.engine.schemas import (
    ATSScoreBreakdown,
    EducationMatchDetail,
    ExperienceMatchDetail,
)
from ATS.engine.skill_matcher import TaxonomySkillMatcher
from ATS.providers.base import EmbeddingProvider, RerankProvider
from src.schemas.job_description import JobDescriptionSchema
from src.schemas.resume import ResumeSchema

DEGREE_RANK: dict[str, int] = {
    "high school": 1,
    "diploma": 2,
    "associate": 2,
    "bachelor": 3,
    "b.s": 3,
    "b.sc": 3,
    "b.tech": 3,
    "b.e": 3,
    "bca": 3,
    "master": 4,
    "m.s": 4,
    "m.sc": 4,
    "m.tech": 4,
    "mba": 4,
    "mca": 4,
    "phd": 5,
    "ph.d": 5,
    "doctorate": 5,
}


def _degree_level_rank(text: str | None) -> int:
    if not text:
        return 0
    low = text.lower()
    for key, rank in DEGREE_RANK.items():
        if key in low:
            return rank
    return 0


@dataclass(frozen=True)
class ATSScoringConfig:
    """Weights, calibration parameters, and decision thresholds (uncalibrated defaults)."""

    weight_skills: float = 0.40
    weight_experience: float = 0.20
    weight_education: float = 0.10
    weight_semantic: float = 0.15
    weight_rerank: float = 0.15
    use_embeddings: bool = True
    use_reranker: bool = True
    use_rules: bool = True
    apply_mandatory_gate: bool = True
    # Calibration defaults (marked uncalibrated until tuned on recruiter-labeled data)
    rerank_logit_center: float = -4.2
    rerank_logit_scale: float = 1.2
    embed_min_sim: float = 0.18
    embed_max_sim: float = 0.62
    shortlist_threshold: float = 75.0
    review_threshold: float = 65.0
    thresholds_calibrated: bool = False


class HybridATSScorer:
    """
    Multi-stage industry-standard ATS scorer:
      1. Mandatory & Disqualifier Gate Check
      2. Taxonomy-First Skill Matching (canonical + aliases + guarded fuzzy fallback)
      3. Experience & Education Fit
      4. Section-Chunked Dense Retrieval (Nemotron 3.5 Embed 1B)
      5. Section-Chunked Cross-Encoder Reranking (Nemotron 3.5 Rerank 1B)
      6. Calibrated Hybrid Fusion
    """

    def __init__(
        self,
        skill_matcher: TaxonomySkillMatcher | None = None,
        embed_provider: EmbeddingProvider | None = None,
        rerank_provider: RerankProvider | None = None,
        config: ATSScoringConfig | None = None,
    ) -> None:
        self.skill_matcher = skill_matcher or TaxonomySkillMatcher()
        self.embed_provider = embed_provider
        self.rerank_provider = rerank_provider
        self.config = config or ATSScoringConfig()

    def score(
        self,
        resume: ResumeSchema,
        job: JobDescriptionSchema,
        pii_redacted_fields_count: int = 0,
    ) -> ATSScoreBreakdown:
        cfg = self.config

        # Gather extra technology tokens & prose from summary, work experience, and projects
        extra_tokens: list[str] = []
        prose_parts: list[str] = []
        if resume.headline:
            prose_parts.append(resume.headline)
        if resume.summary:
            prose_parts.append(resume.summary)
        for exp in resume.work_experience:
            extra_tokens.extend(exp.technologies_used)
            prose_parts.extend(exp.responsibilities)
        for proj in resume.projects:
            extra_tokens.extend(proj.technologies)
            if proj.description:
                prose_parts.append(proj.description)

        skill_res = self.skill_matcher.match_skills(
            required_skills=job.requirements.required_skills,
            preferred_skills=job.requirements.preferred_skills,
            candidate_skills=resume.skills,
            extra_candidate_tokens=extra_tokens,
            resume_prose="\n".join(prose_parts),
        )

        exp_detail = self._score_experience(resume, job)
        edu_detail = self._score_education(resume, job)
        gate_flags = (
            self._check_mandatory_gates(resume, job, exp_detail, edu_detail)
            if cfg.apply_mandatory_gate
            else []
        )
        gate_passed = len(gate_flags) == 0

        # Section-chunked semantic similarity & reranking (fails loudly if provider API errors)
        jd_query = chunk_job_description(job)
        resume_chunks = chunk_resume(resume)

        semantic_score = 0.0
        if cfg.use_embeddings:
            if self.embed_provider is None:
                raise RuntimeError("use_embeddings=True but embed_provider is None.")
            semantic_score = self._compute_semantic_score(jd_query, resume_chunks)

        rerank_score = 0.0
        if cfg.use_reranker:
            if self.rerank_provider is None:
                raise RuntimeError("use_reranker=True but rerank_provider is None.")
            rerank_score = self._compute_rerank_score(jd_query, resume_chunks)

        # Calibrated fusion across enabled components (UNCAPPED overall_score)
        weighted_sum = 0.0
        total_weight = 0.0
        if cfg.use_rules:
            weighted_sum += (
                cfg.weight_skills * skill_res.weighted_skill_score
                + cfg.weight_experience * exp_detail.score
                + cfg.weight_education * edu_detail.score
            )
            total_weight += cfg.weight_skills + cfg.weight_experience + cfg.weight_education

        if cfg.use_embeddings:
            weighted_sum += cfg.weight_semantic * semantic_score
            total_weight += cfg.weight_semantic

        if cfg.use_reranker:
            weighted_sum += cfg.weight_rerank * rerank_score
            total_weight += cfg.weight_rerank

        overall = round(float(np.clip((weighted_sum / total_weight) if total_weight > 0 else 0.0, 0.0, 100.0)), 2)

        if overall >= cfg.shortlist_threshold and not gate_flags:
            decision = "shortlist"
        elif overall >= cfg.review_threshold:
            decision = "review"
        else:
            decision = "not_shortlisted"

        return ATSScoreBreakdown(
            overall_score=overall,
            decision=decision,
            needs_human_review=bool(gate_flags) or (decision == "review"),
            mandatory_gate_passed=gate_passed,
            gate_flags=gate_flags,
            shortlist_threshold=cfg.shortlist_threshold,
            review_threshold=cfg.review_threshold,
            thresholds_calibrated=cfg.thresholds_calibrated,
            skill_score=skill_res.weighted_skill_score,
            required_skill_coverage=skill_res.required_coverage,
            preferred_skill_coverage=skill_res.preferred_coverage,
            experience_detail=exp_detail,
            education_detail=edu_detail,
            semantic_similarity_score=round(semantic_score, 2),
            rerank_score=round(rerank_score, 2),
            matched_required_skills=skill_res.required_details,
            missing_required_skills=skill_res.missing_required,
            matched_preferred_skills=skill_res.preferred_details,
            pii_redacted_fields_count=pii_redacted_fields_count,
        )

    def _compute_semantic_score(self, jd_query: str, chunks: list) -> float:
        assert self.embed_provider is not None
        cfg = self.config
        jd_vec = self.embed_provider.embed_texts([jd_query], input_type="query")[0]
        chunk_texts = [c.text for c in chunks]
        chunk_vecs = self.embed_provider.embed_texts(chunk_texts, input_type="passage")
        sims = np.sort(chunk_vecs @ jd_vec)[::-1]  # Descending cosine similarities
        max_sim = float(sims[0])
        top_k_mean = float(np.mean(sims[:3]))
        blended = 0.6 * max_sim + 0.4 * top_k_mean
        span = max(cfg.embed_max_sim - cfg.embed_min_sim, 1e-6)
        calibrated = (blended - cfg.embed_min_sim) / span
        return float(np.clip(calibrated * 100.0, 0.0, 100.0))

    def _compute_rerank_score(self, jd_query: str, chunks: list) -> float:
        assert self.rerank_provider is not None
        cfg = self.config
        chunk_texts = [c.text for c in chunks]
        results = self.rerank_provider.rerank(jd_query, chunk_texts)
        if not results:
            return 0.0
        scale = max(cfg.rerank_logit_scale, 1e-6)
        top_scores = [
            float(expit((r.score - cfg.rerank_logit_center) / scale) * 100.0)
            for r in results[:3]
        ]
        # Top-section weighted aggregation (emphasizes strongest matching sections)
        weights = [0.6, 0.25, 0.15][: len(top_scores)]
        return float(np.average(top_scores, weights=weights))

    def _score_experience(
        self, resume: ResumeSchema, job: JobDescriptionSchema
    ) -> ExperienceMatchDetail:
        exp_req = job.requirements.experience
        cand_yrs = resume.total_years_experience
        min_yrs = exp_req.min_years_experience
        max_yrs = exp_req.max_years_experience

        if min_yrs is None:
            return ExperienceMatchDetail(
                candidate_years=cand_yrs,
                required_min_years=None,
                required_max_years=max_yrs,
                freshers_accepted=exp_req.freshers_accepted,
                meets_minimum=True,
                score=100.0,
            )

        if cand_yrs is None:
            return ExperienceMatchDetail(
                candidate_years=None,
                required_min_years=min_yrs,
                required_max_years=max_yrs,
                freshers_accepted=exp_req.freshers_accepted,
                meets_minimum=min_yrs == 0,
                score=50.0 if min_yrs > 0 else 100.0,
            )

        if cand_yrs >= min_yrs:
            meets_min = True
            # Never penalize higher experience unless an explicit upper bound is exceeded significantly
            score = 100.0
        else:
            meets_min = False
            gap = min_yrs - cand_yrs
            score = max(0.0, 100.0 * float(np.exp(-0.55 * gap)))

        return ExperienceMatchDetail(
            candidate_years=cand_yrs,
            required_min_years=min_yrs,
            required_max_years=max_yrs,
            freshers_accepted=exp_req.freshers_accepted,
            meets_minimum=meets_min,
            score=round(score, 2),
        )

    def _score_education(
        self, resume: ResumeSchema, job: JobDescriptionSchema
    ) -> EducationMatchDetail:
        mand = job.requirements.mandatory_education
        req_rank = _degree_level_rank(mand.minimum_level)
        cand_ranks = [_degree_level_rank(e.degree) for e in resume.education]
        cand_best_rank = max(cand_ranks, default=0)
        cand_best_label = (
            resume.education[cand_ranks.index(cand_best_rank)].degree
            if resume.education and cand_ranks
            else None
        )

        if req_rank == 0:
            return EducationMatchDetail(
                required_level=mand.minimum_level,
                candidate_highest_level=cand_best_label,
                meets_mandatory_education=True,
                score=100.0,
            )

        if cand_best_rank >= req_rank:
            return EducationMatchDetail(
                required_level=mand.minimum_level,
                candidate_highest_level=cand_best_label,
                meets_mandatory_education=True,
                score=100.0,
            )

        if mand.alternatives_allowed and (resume.total_years_experience or 0.0) >= 3.0:
            return EducationMatchDetail(
                required_level=mand.minimum_level,
                candidate_highest_level=cand_best_label,
                meets_mandatory_education=True,
                score=85.0,
            )

        return EducationMatchDetail(
            required_level=mand.minimum_level,
            candidate_highest_level=cand_best_label,
            meets_mandatory_education=False,
            score=40.0 if cand_best_rank > 0 else 20.0,
        )

    def _check_mandatory_gates(
        self,
        resume: ResumeSchema,
        job: JobDescriptionSchema,
        exp_detail: ExperienceMatchDetail,
        edu_detail: EducationMatchDetail,
    ) -> list[str]:
        flags: list[str] = []
        # Do not trigger experience gate for entry-level / 0-1 year roles
        if (
            exp_detail.required_min_years is not None
            and exp_detail.required_min_years > 1.0
            and exp_detail.candidate_years is not None
            and (exp_detail.required_min_years - exp_detail.candidate_years) > 1.5
        ):
            flags.append(
                f"Candidate has {exp_detail.candidate_years} yrs; minimum required is {exp_detail.required_min_years} yrs."
            )

        mand_edu = job.requirements.mandatory_education
        if (
            not edu_detail.meets_mandatory_education
            and mand_edu.minimum_level
            and mand_edu.alternatives_allowed is not True
        ):
            flags.append(
                f"Education review: JD specifies {mand_edu.minimum_level}; candidate has {edu_detail.candidate_highest_level or 'unspecified'}."
            )

        # Explicitly required candidate languages
        if job.languages.required_languages:
            cand_langs = {l.language.lower().strip() for l in resume.languages}
            if cand_langs:
                for req_lang in job.languages.required_languages:
                    if req_lang.lower().strip() not in cand_langs:
                        flags.append(f"Language review: JD requires {req_lang}.")

        return flags
