"""ATS Pipeline: loads extracted JSONs, applies GLiNER2 PII redaction, scores & ranks candidates."""

from __future__ import annotations

import json
from abc import ABC, abstractmethod
from pathlib import Path

from ATS.config import ATSSettings
from ATS.engine.schemas import ATSBatchResult, RankedCandidateResult
from ATS.engine.scorer import ATSScoringConfig, HybridATSScorer
from ATS.providers.gliner_pii import GLiNER2PIIProvider
from ATS.providers.nvidia_nim import NemotronEmbed1BProvider, NemotronRerank1BProvider
from src.schemas.job_description import JobDescriptionSchema
from src.schemas.resume import ResumeSchema


class ATSStorageAdapter(ABC):
    """Storage abstraction for loading extracted JSONs and saving ATS results (Local now, DynamoDB later)."""

    @abstractmethod
    def load_resume(self, resume_id: str) -> ResumeSchema:
        """Load an extracted ResumeSchema."""

    @abstractmethod
    def load_all_resumes(self) -> list[ResumeSchema]:
        """Load all extracted ResumeSchemas."""

    @abstractmethod
    def load_job(self, job_id: str) -> JobDescriptionSchema:
        """Load an extracted JobDescriptionSchema."""

    @abstractmethod
    def save_ats_result(self, result: ATSBatchResult) -> str:
        """Persist ranked ATS results."""


class LocalATSStorage(ATSStorageAdapter):
    """Reads extracted Resume/JD JSONs from data/output/ and writes ATS results to ATS/output/."""

    def __init__(self, resumes_dir: Path, jobs_dir: Path, output_dir: Path) -> None:
        self.resumes_dir = resumes_dir
        self.jobs_dir = jobs_dir
        self.output_dir = output_dir
        self.output_dir.mkdir(parents=True, exist_ok=True)

    def load_resume(self, resume_id: str) -> ResumeSchema:
        path = self.resumes_dir / f"{Path(resume_id).stem}.json"
        return ResumeSchema.model_validate_json(path.read_text(encoding="utf-8"))

    def load_all_resumes(self) -> list[ResumeSchema]:
        if not self.resumes_dir.exists():
            return []
        resumes: list[ResumeSchema] = []
        for p in sorted(self.resumes_dir.glob("*.json")):
            resumes.append(ResumeSchema.model_validate_json(p.read_text(encoding="utf-8")))
        return resumes

    def load_job(self, job_id: str) -> JobDescriptionSchema:
        path = self.jobs_dir / f"{Path(job_id).stem}.json"
        return JobDescriptionSchema.model_validate_json(path.read_text(encoding="utf-8"))

    def save_ats_result(self, result: ATSBatchResult) -> str:
        out_path = self.output_dir / f"ats_ranking_{result.job_id}.json"
        out_path.write_text(
            json.dumps(result.model_dump(mode="json"), indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
        return str(out_path)


class ATSPipeline:
    """Privacy-aware Defiine-AI ATS pipeline."""

    def __init__(
        self,
        storage: ATSStorageAdapter,
        pii_provider: GLiNER2PIIProvider,
        scorer: HybridATSScorer,
    ) -> None:
        self.storage = storage
        self.pii_provider = pii_provider
        self.scorer = scorer

    @classmethod
    def from_settings(
        cls,
        settings: ATSSettings,
        scoring_config: ATSScoringConfig | None = None,
        use_gliner_model: bool = False,
    ) -> "ATSPipeline":
        cfg = scoring_config or ATSScoringConfig()
        embed_provider = (
            NemotronEmbed1BProvider(
                api_key=settings.nvidia_api_key,
                base_url=settings.nvidia_base_url,
                model=settings.nemotron_embed_model,
            )
            if cfg.use_embeddings
            else None
        )
        rerank_provider = (
            NemotronRerank1BProvider(
                api_key=settings.nvidia_api_key,
                rerank_url=settings.nemotron_rerank_url,
                model=settings.nemotron_rerank_model,
            )
            if cfg.use_reranker
            else None
        )
        return cls(
            storage=LocalATSStorage(
                resumes_dir=settings.resumes_json_dir,
                jobs_dir=settings.jobs_json_dir,
                output_dir=settings.ats_output_dir,
            ),
            pii_provider=GLiNER2PIIProvider(
                model_name=settings.gliner_model,
                use_gliner_model=use_gliner_model,
            ),
            scorer=HybridATSScorer(
                embed_provider=embed_provider,
                rerank_provider=rerank_provider,
                config=cfg,
            ),
        )

    def rank_candidates_for_job(
        self,
        job_id: str,
        resume_ids: list[str] | None = None,
        save: bool = True,
    ) -> tuple[ATSBatchResult, str | None]:
        job = self.storage.load_job(job_id)
        resumes = (
            [self.storage.load_resume(rid) for rid in resume_ids]
            if resume_ids
            else self.storage.load_all_resumes()
        )

        scored: list[tuple[str, object]] = []
        for resume in resumes:
            blind_resume, redacted_count = self.pii_provider.redact_resume_schema(resume)
            breakdown = self.scorer.score(
                resume=blind_resume,
                job=job,
                pii_redacted_fields_count=redacted_count,
            )
            scored.append((resume.resume_id or "unknown", breakdown))

        scored.sort(key=lambda x: x[1].overall_score, reverse=True)
        ranked = [
            RankedCandidateResult(
                rank=idx,
                resume_id=rid,
                job_id=job.job_id or job_id,
                blind_screening_applied=True,
                breakdown=bd,
            )
            for idx, (rid, bd) in enumerate(scored, start=1)
        ]

        batch = ATSBatchResult(
            job_id=job.job_id or job_id,
            job_title=job.job_title,
            total_candidates=len(ranked),
            ranked_candidates=ranked,
        )
        dest = self.storage.save_ats_result(batch) if save else None
        return batch, dest
