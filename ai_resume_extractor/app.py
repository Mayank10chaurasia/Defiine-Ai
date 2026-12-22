"""Headless FastAPI server for resume/job extraction and privacy-aware ATS scoring."""

from __future__ import annotations

import logging
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from ATS.config import ATSSettings
from ATS.engine.ats_pipeline import LocalATSStorage
from ATS.engine.schemas import ATSBatchResult, ATSScoreBreakdown, RankedCandidateResult
from ATS.engine.scorer import ATSScoringConfig, HybridATSScorer
from ATS.providers.gliner_pii import GLiNER2PIIProvider
from ATS.providers.nvidia_nim import (
    NemotronDecision8BRerankProvider,
    NemotronEmbed1BProvider,
    NemotronRerank1BProvider,
)
from src.config import Settings
from src.extractors.document_parser import DocumentParser
from src.extractors.nemotron_client import NemotronParseClient
from src.extractors.normalizer import DataNormalizer
from src.pipeline import ExtractionPipeline
from src.schemas.job_description import JobDescriptionSchema
from src.schemas.resume import ResumeSchema

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


app = FastAPI(
    title="AI Resume & ATS FastAPI Server",
    description=(
        "Headless API server for third-party integrations: extracts strictly-typed JSON "
        "from resumes and job descriptions via Nemotron 3.5 and runs privacy-aware ATS "
        "matching, scoring, and candidate ranking."
    ),
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_parser = DocumentParser()
_normalizer = DataNormalizer()


class ATSScoreRequest(BaseModel):
    """JSON payload for scoring a resume against a job description."""

    resume: ResumeSchema | None = None
    job: JobDescriptionSchema | None = None
    resume_id: str | None = None
    job_id: str | None = None
    use_embeddings: bool = True
    use_reranker: bool = True
    blind_screening: bool = True


class ATSRankRequest(BaseModel):
    """JSON payload for batch-ranking resumes against a job description."""

    job: JobDescriptionSchema | None = None
    job_id: str | None = None
    resume_ids: list[str] | None = Field(
        default=None,
        description="Optional list of saved resume IDs. If omitted, ranks all saved resumes.",
    )
    save_result: bool = True
    use_embeddings: bool = True
    use_reranker: bool = True
    blind_screening: bool = True


def _get_llm_client() -> NemotronParseClient:
    settings = Settings.from_env()
    return NemotronParseClient(
        api_key=settings.nvidia_api_key,
        base_url=settings.nvidia_base_url,
        model=settings.nemotron_model,
    )


def _build_scorer(use_embeddings: bool = True, use_reranker: bool = True) -> HybridATSScorer:
    ats_settings = ATSSettings.from_env()
    cfg = ATSScoringConfig(use_embeddings=use_embeddings, use_reranker=use_reranker)
    embed_provider = (
        NemotronEmbed1BProvider(
            api_key=ats_settings.nvidia_api_key,
            base_url=ats_settings.nvidia_base_url,
            model=ats_settings.nemotron_embed_model,
        )
        if cfg.use_embeddings
        else None
    )
    rerank_provider = None
    if cfg.use_reranker:
        timeout = float(os.getenv("NEMOTRON_RERANK_TIMEOUT_SECONDS", "10"))
        if "decision" in ats_settings.nemotron_rerank_model.lower() or ats_settings.nemotron_rerank_url.endswith("/systemone"):
            rerank_provider = NemotronDecision8BRerankProvider(
                api_key=ats_settings.nvidia_api_key,
                systemone_url=ats_settings.nemotron_rerank_url,
                model=ats_settings.nemotron_rerank_model,
                timeout=timeout,
            )
        else:
            rerank_provider = NemotronRerank1BProvider(
                api_key=ats_settings.nvidia_api_key,
                rerank_url=ats_settings.nemotron_rerank_url,
                model=ats_settings.nemotron_rerank_model,
                timeout=timeout,
            )
    return HybridATSScorer(
        embed_provider=embed_provider,
        rerank_provider=rerank_provider,
        config=cfg,
    )


def _score_models(
    resume_model: ResumeSchema,
    job_model: JobDescriptionSchema,
    use_embeddings: bool = True,
    use_reranker: bool = True,
    blind_screening: bool = True,
    scorer: HybridATSScorer | None = None,
) -> tuple[ATSScoreBreakdown, bool]:
    """Optionally apply GLiNER PII redaction and score a resume against a job."""
    redacted_count = 0
    target_resume = resume_model
    if blind_screening:
        ats_settings = ATSSettings.from_env()
        pii = GLiNER2PIIProvider(model_name=ats_settings.gliner_model, use_gliner_model=False)
        target_resume, redacted_count = pii.redact_resume_schema(resume_model)

    active_scorer = scorer or _build_scorer(
        use_embeddings=use_embeddings,
        use_reranker=use_reranker,
    )
    try:
        breakdown = active_scorer.score(
            target_resume,
            job_model,
            pii_redacted_fields_count=redacted_count,
        )
    except ProviderAPIError as exc:
        if scorer is not None or (not use_reranker and not use_embeddings):
            raise
        print(f"[ATS fallback] Provider timed out/failed ({exc}); retrying without reranker")
        fallback_scorer = _build_scorer(use_embeddings=use_embeddings, use_reranker=False)
        try:
            breakdown = fallback_scorer.score(
                target_resume,
                job_model,
                pii_redacted_fields_count=redacted_count,
            )
        except ProviderAPIError as exc2:
            if not use_embeddings:
                raise
            print(f"[ATS fallback] Embed provider failed ({exc2}); retrying rules-only")
            rules_scorer = _build_scorer(use_embeddings=False, use_reranker=False)
            breakdown = rules_scorer.score(
                target_resume,
                job_model,
                pii_redacted_fields_count=redacted_count,
            )
    return breakdown, blind_screening


def _provided_source_count(
    file: UploadFile | None,
    raw_text: str | None,
    saved_id: str | None,
) -> int:
    """Count populated file/text/ID inputs for endpoints with one required source."""
    return sum(
        (
            bool(file and file.filename),
            bool(raw_text and raw_text.strip()),
            bool(saved_id and saved_id.strip()),
        )
    )


def _application_screening_payload(
    resume: ResumeSchema,
    score: ATSScoreBreakdown,
) -> dict:
    """Build the small, stable DTO the application backend can persist or return to its UI."""
    matched_skills = [
        item.matched_candidate_skill or item.required_skill
        for item in score.matched_required_skills
        if item.matched
    ]
    recommendations = list(score.gate_flags)
    if score.missing_required_skills:
        recommendations.append(
            "Add evidence for: " + ", ".join(score.missing_required_skills)
        )
    if score.needs_human_review:
        recommendations.append("Manual recruiter review is recommended.")

    return {
        "candidate": {
            "name": resume.full_name,
            "summary": resume.summary,
            "skills": [skill.canonical_name or skill.name for skill in resume.skills],
        },
        "ats": {
            "score": score.overall_score,
            # Keep the application's acceptance rule independent of scorer tuning.
            "decision": "accepted" if score.overall_score >= 75 else "rejected",
            "matched_skills": matched_skills,
            "missing_skills": score.missing_required_skills,
            "recommendations": recommendations,
            "screened_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        },
    }


def _load_saved_job(job_id: str) -> JobDescriptionSchema:
    settings = Settings.from_env()
    job_path = settings.output_dir / "jobs" / f"{Path(job_id).stem}.json"
    if not job_path.exists():
        raise HTTPException(
            status_code=404,
            detail=f"Job '{job_id}' not found in {settings.output_dir / 'jobs'}.",
        )
    return JobDescriptionSchema.model_validate_json(job_path.read_text(encoding="utf-8"))


def _load_saved_resume(resume_id: str) -> ResumeSchema:
    settings = Settings.from_env()
    resume_path = settings.output_dir / "resumes" / f"{Path(resume_id).stem}.json"
    if not resume_path.exists():
        raise HTTPException(
            status_code=404,
            detail=f"Resume '{resume_id}' not found in {settings.output_dir / 'resumes'}.",
        )
    return ResumeSchema.model_validate_json(resume_path.read_text(encoding="utf-8"))


async def _extract_document(
    kind: Literal["resume", "job"],
    file: UploadFile | None,
    raw_text: str | None,
    save_output: bool,
    output_language: str = "auto",
    doc_id_override: str | None = None,
) -> tuple[ResumeSchema | JobDescriptionSchema, str | None]:
    """Parse, extract, and normalize a resume or job from an upload or raw text."""
    if file is not None and file.filename:
        content_bytes = await file.read()
        if not content_bytes:
            raise HTTPException(status_code=400, detail=f"Uploaded {kind} file is empty.")
        filename = file.filename
        source_id = doc_id_override or Path(filename).stem
    elif raw_text is not None and raw_text.strip():
        content_bytes = raw_text.encode("utf-8")
        filename = f"pasted_{kind}.txt"
        source_id = doc_id_override or f"pasted_{kind}"
    else:
        raise HTTPException(
            status_code=400,
            detail=f"Provide a {kind} file or non-empty raw text.",
        )

    settings = Settings.from_env()
    pipeline = ExtractionPipeline(
        parser=_parser,
        llm_client=_get_llm_client(),
        normalizer=_normalizer,
    )
    out_dir = settings.output_dir / ("resumes" if kind == "resume" else "jobs")
    return await run_in_threadpool(
        pipeline.process_bytes,
        doc_kind=kind,
        content_bytes=content_bytes,
        filename=filename,
        doc_id=source_id,
        save=save_output,
        output_dir=out_dir,
        output_language=output_language,
    )


async def _score_resume_against_job_id(
    resume_model: ResumeSchema,
    job_id: str | None,
) -> tuple[dict | None, str | None, str | None, str | None]:
    """Score an extracted ResumeSchema against a saved JD JSON in data/output/jobs."""
    if not job_id:
        return None, None, None, None
    try:
        job_model = _load_saved_job(job_id)
        breakdown, _ = _score_models(resume_model, job_model)
        return (
            breakdown.model_dump(mode="json"),
            job_model.job_id or job_id,
            job_model.job_title,
            None,
        )
    except HTTPException as exc:
        return None, job_id, None, str(exc.detail)
    except Exception as exc:
        logger.warning("ATS scoring failed for job '%s': %s", job_id, exc)
        return None, job_id, None, str(exc)


@app.get("/")
async def root() -> dict[str, str]:
    """Service metadata endpoint (headless API server, no UI)."""
    return {
        "service": "AI Resume & ATS FastAPI Server",
        "version": app.version,
        "status": "ok",
        "health": "/api/health",
        "docs": "/docs",
        "openapi": "/openapi.json",
    }


@app.get("/api/health")
async def health() -> dict[str, str]:
    settings = Settings.from_env()
    ats_settings = ATSSettings.from_env()
    return {
        "status": "ok",
        "model": settings.nemotron_model,
        "embed_model": ats_settings.nemotron_embed_model,
        "rerank_model": ats_settings.nemotron_rerank_model,
        "data_source": settings.data_source,
    }


@app.get("/api/jobs")
async def list_extracted_jobs() -> dict:
    """List extracted Job Description JSONs available for ATS scoring."""
    settings = Settings.from_env()
    jobs_dir = settings.output_dir / "jobs"
    items: list[dict[str, str | None]] = []
    if jobs_dir.exists():
        for p in sorted(jobs_dir.glob("*.json")):
            try:
                jd = JobDescriptionSchema.model_validate_json(p.read_text(encoding="utf-8"))
                items.append(
                    {
                        "job_id": jd.job_id or p.stem,
                        "job_title": jd.job_title or p.stem,
                        "company_name": jd.company_name,
                    }
                )
            except Exception:
                continue
    return {"jobs": items}


@app.get("/api/jobs/{job_id}")
async def get_extracted_job(job_id: str) -> JSONResponse:
    """Fetch a single extracted Job Description JSON by ID."""
    jd = _load_saved_job(job_id)
    return JSONResponse(content={"status": "success", "data": jd.model_dump(mode="json")})


@app.get("/api/resumes")
async def list_extracted_resumes() -> dict:
    """List extracted Resume JSONs available for ATS scoring."""
    settings = Settings.from_env()
    resumes_dir = settings.output_dir / "resumes"
    items: list[dict[str, str | None]] = []
    if resumes_dir.exists():
        for p in sorted(resumes_dir.glob("*.json")):
            try:
                res = ResumeSchema.model_validate_json(p.read_text(encoding="utf-8"))
                items.append(
                    {
                        "resume_id": res.resume_id or p.stem,
                        "full_name": res.full_name,
                    }
                )
            except Exception:
                continue
    return {"resumes": items}


@app.get("/api/resumes/{resume_id}")
async def get_extracted_resume(resume_id: str) -> JSONResponse:
    """Fetch a single extracted Resume JSON by ID."""
    res = _load_saved_resume(resume_id)
    return JSONResponse(content={"status": "success", "data": res.model_dump(mode="json")})


@app.post("/api/extract/resume")
async def extract_resume_endpoint(
    file: UploadFile | None = File(default=None),
    raw_text: str | None = Form(default=None),
    save_output: bool = Form(default=True),
    output_language: str = Form(default="auto"),
    resume_id: str | None = Form(default=None),
    job_id: str | None = Form(default=None),
) -> JSONResponse:
    """Extract strictly-typed JSON from an uploaded resume and optionally score ATS match."""
    try:
        normalized, saved_path = await _extract_document(
            kind="resume",
            file=file,
            raw_text=raw_text,
            save_output=save_output,
            output_language=output_language,
            doc_id_override=resume_id,
        )
        ats_score, scored_job_id, scored_job_title, ats_error = await _score_resume_against_job_id(
            normalized, job_id
        )
        return JSONResponse(
            content={
                "status": "success",
                "kind": "resume",
                "saved_path": saved_path,
                "data": normalized.model_dump(mode="json"),
                "ats_score": ats_score,
                "scored_job_id": scored_job_id,
                "scored_job_title": scored_job_title,
                "ats_error": ats_error,
            }
        )
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Resume extraction failed")
        raise HTTPException(status_code=500, detail=f"Extraction failed: {exc}") from exc


@app.post("/api/extract/job")
async def extract_job_endpoint(
    file: UploadFile | None = File(default=None),
    raw_text: str | None = Form(default=None),
    save_output: bool = Form(default=True),
    output_language: str = Form(default="auto"),
    job_id: str | None = Form(default=None),
) -> JSONResponse:
    """Extract strictly-typed JSON from an uploaded job description or pasted text."""
    try:
        normalized, saved_path = await _extract_document(
            kind="job",
            file=file,
            raw_text=raw_text,
            save_output=save_output,
            output_language=output_language,
            doc_id_override=job_id,
        )
        return JSONResponse(
            content={
                "status": "success",
                "kind": "job",
                "saved_path": saved_path,
                "data": normalized.model_dump(mode="json"),
            }
        )
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Job extraction failed")
        raise HTTPException(status_code=500, detail=f"Extraction failed: {exc}") from exc


@app.post("/api/ats/match")
async def ats_match_endpoint(
    job_file: UploadFile | None = File(default=None),
    job_text: str | None = Form(default=None),
    job_id: str | None = Form(default=None),
    resume_file: UploadFile | None = File(default=None),
    resume_text: str | None = Form(default=None),
    resume_id: str | None = Form(default=None),
    save_output: bool = Form(default=False),
    output_language: str = Form(default="auto"),
    use_embeddings: bool = Form(default=True),
    use_reranker: bool = Form(default=True),
    blind_screening: bool = Form(default=True),
) -> JSONResponse:
    """One-shot third-party endpoint: ingest a job requirement and resume, then run ATS scoring."""
    try:
        job_sources = _provided_source_count(job_file, job_text, job_id)
        resume_sources = _provided_source_count(resume_file, resume_text, resume_id)
        if job_sources != 1:
            raise HTTPException(
                status_code=400,
                detail="Provide exactly one of job_file, job_text, or job_id.",
            )
        if resume_sources != 1:
            raise HTTPException(
                status_code=400,
                detail="Provide exactly one of resume_file, resume_text, or resume_id.",
            )

        if (job_file is not None and job_file.filename) or (job_text is not None and job_text.strip()):
            job_model, job_saved_path = await _extract_document(
                kind="job",
                file=job_file,
                raw_text=job_text,
                save_output=save_output,
                output_language=output_language,
                doc_id_override=job_id,
            )
        elif job_id:
            job_model = _load_saved_job(job_id)
            job_saved_path = None
        else:
            raise HTTPException(
                status_code=400,
                detail="Provide job_file, job_text, or an existing job_id.",
            )

        if (resume_file is not None and resume_file.filename) or (
            resume_text is not None and resume_text.strip()
        ):
            resume_model, resume_saved_path = await _extract_document(
                kind="resume",
                file=resume_file,
                raw_text=resume_text,
                save_output=save_output,
                output_language=output_language,
                doc_id_override=resume_id,
            )
        elif resume_id:
            resume_model = _load_saved_resume(resume_id)
            resume_saved_path = None
        else:
            raise HTTPException(
                status_code=400,
                detail="Provide resume_file, resume_text, or an existing resume_id.",
            )

        breakdown, blind_applied = await run_in_threadpool(
            _score_models,
            resume_model=resume_model,
            job_model=job_model,
            use_embeddings=use_embeddings,
            use_reranker=use_reranker,
            blind_screening=blind_screening,
        )
        return JSONResponse(
            content={
                "status": "success",
                "job_id": job_model.job_id or job_id,
                "resume_id": resume_model.resume_id or resume_id,
                "job_saved_path": job_saved_path,
                "resume_saved_path": resume_saved_path,
                "blind_screening_applied": blind_applied,
                "ats_score": breakdown.model_dump(mode="json"),
                "job_data": job_model.model_dump(mode="json"),
                "resume_data": resume_model.model_dump(mode="json"),
            }
        )
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("ATS match failed")
        raise HTTPException(status_code=500, detail=f"ATS match failed: {exc}") from exc


@app.post("/api/application/screen")
async def application_screen_endpoint(
    resume_file: UploadFile = File(...),
    job_text: str = Form(...),
    candidate_id: str | None = Form(default=None),
    role_id: str | None = Form(default=None),
    save_output: bool = Form(default=False),
    output_language: str = Form(default="auto"),
    use_embeddings: bool = Form(default=True),
    use_reranker: bool = Form(default=True),
    blind_screening: bool = Form(default=True),
) -> JSONResponse:
    """Screen an uploaded application resume against the job text supplied by an app backend.

    This endpoint deliberately has no user authentication.  Deploy it behind the application's
    authenticated server (for example the Define.ai Go API); browsers must not call it directly.
    """
    try:
        if not resume_file.filename:
            raise HTTPException(status_code=400, detail="resume_file must have a filename.")
        if not job_text.strip():
            raise HTTPException(status_code=400, detail="job_text must not be empty.")

        job_model, job_saved_path = await _extract_document(
            kind="job",
            file=None,
            raw_text=job_text,
            save_output=save_output,
            output_language=output_language,
            doc_id_override=role_id,
        )
        resume_model, resume_saved_path = await _extract_document(
            kind="resume",
            file=resume_file,
            raw_text=None,
            save_output=save_output,
            output_language=output_language,
            doc_id_override=candidate_id,
        )
        breakdown, blind_applied = _score_models(
            resume_model=resume_model,
            job_model=job_model,
            use_embeddings=use_embeddings,
            use_reranker=use_reranker,
            blind_screening=blind_screening,
        )
        application = _application_screening_payload(resume_model, breakdown)
        return JSONResponse(
            content={
                "status": "success",
                "candidate_id": candidate_id,
                "role_id": role_id,
                "job_id": job_model.job_id or role_id,
                "resume_id": resume_model.resume_id or candidate_id,
                "job_saved_path": job_saved_path,
                "resume_saved_path": resume_saved_path,
                "blind_screening_applied": blind_applied,
                "ats_score": breakdown.model_dump(mode="json"),
                "application": application,
            }
        )
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Application screening failed")
        raise HTTPException(status_code=500, detail=f"Application screening failed: {exc}") from exc


@app.post("/api/ats/score")
async def ats_score_endpoint(payload: ATSScoreRequest) -> JSONResponse:
    """Score an already-extracted ResumeSchema against a JobDescriptionSchema (or saved IDs)."""
    try:
        if payload.job is not None:
            job_model = payload.job
        elif payload.job_id:
            job_model = _load_saved_job(payload.job_id)
        else:
            raise HTTPException(status_code=400, detail="Provide 'job' or 'job_id'.")

        if payload.resume is not None:
            resume_model = payload.resume
        elif payload.resume_id:
            resume_model = _load_saved_resume(payload.resume_id)
        else:
            raise HTTPException(status_code=400, detail="Provide 'resume' or 'resume_id'.")

        breakdown, blind_applied = _score_models(
            resume_model=resume_model,
            job_model=job_model,
            use_embeddings=payload.use_embeddings,
            use_reranker=payload.use_reranker,
            blind_screening=payload.blind_screening,
        )
        return JSONResponse(
            content={
                "status": "success",
                "job_id": job_model.job_id or payload.job_id,
                "resume_id": resume_model.resume_id or payload.resume_id,
                "blind_screening_applied": blind_applied,
                "ats_score": breakdown.model_dump(mode="json"),
            }
        )
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("ATS scoring failed")
        raise HTTPException(status_code=500, detail=f"ATS scoring failed: {exc}") from exc


@app.post("/api/ats/rank")
async def ats_rank_endpoint(payload: ATSRankRequest) -> JSONResponse:
    """Rank multiple saved resumes against a JobDescriptionSchema (or saved job_id)."""
    try:
        if payload.job is not None:
            job_model = payload.job
            resolved_job_id = job_model.job_id or "inline_job"
        elif payload.job_id:
            job_model = _load_saved_job(payload.job_id)
            resolved_job_id = job_model.job_id or payload.job_id
        else:
            raise HTTPException(status_code=400, detail="Provide 'job' or 'job_id'.")

        settings = Settings.from_env()
        ats_settings = ATSSettings.from_env()
        storage = LocalATSStorage(
            resumes_dir=settings.output_dir / "resumes",
            jobs_dir=settings.output_dir / "jobs",
            output_dir=ats_settings.ats_output_dir,
        )

        if payload.resume_ids:
            resumes = [_load_saved_resume(rid) for rid in payload.resume_ids]
        else:
            resumes = storage.load_all_resumes()

        if not resumes:
            raise HTTPException(status_code=404, detail="No resumes available to rank.")

        scorer = _build_scorer(
            use_embeddings=payload.use_embeddings,
            use_reranker=payload.use_reranker,
        )

        scored: list[tuple[ResumeSchema, ATSScoreBreakdown, bool]] = []
        for res in resumes:
            breakdown, blind_applied = _score_models(
                resume_model=res,
                job_model=job_model,
                use_embeddings=payload.use_embeddings,
                use_reranker=payload.use_reranker,
                blind_screening=payload.blind_screening,
                scorer=scorer,
            )
            scored.append((res, breakdown, blind_applied))

        scored.sort(key=lambda item: item[1].overall_score, reverse=True)
        ranked_candidates = [
            RankedCandidateResult(
                rank=idx,
                resume_id=res.resume_id or f"candidate_{idx}",
                job_id=resolved_job_id,
                blind_screening_applied=blind_applied,
                breakdown=breakdown,
            )
            for idx, (res, breakdown, blind_applied) in enumerate(scored, start=1)
        ]

        batch_result = ATSBatchResult(
            job_id=resolved_job_id,
            job_title=job_model.job_title,
            total_candidates=len(ranked_candidates),
            ranked_candidates=ranked_candidates,
        )
        saved_path = storage.save_ats_result(batch_result) if payload.save_result else None

        return JSONResponse(
            content={
                "status": "success",
                "saved_path": saved_path,
                "result": batch_result.model_dump(mode="json"),
            }
        )
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("ATS ranking failed")
        raise HTTPException(status_code=500, detail=f"ATS ranking failed: {exc}") from exc
