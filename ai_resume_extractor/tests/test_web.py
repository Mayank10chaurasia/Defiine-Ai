"""Tests for the headless FastAPI extraction and ATS server endpoints."""

import asyncio
from unittest.mock import MagicMock, patch

import httpx

from app import app
from src.schemas.job_description import JobDescriptionSchema
from src.schemas.resume import ResumeSchema


def _run(coro):
    return asyncio.run(coro)


def test_root_and_health():
    async def _check():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            res = await client.get("/")
            assert res.status_code == 200
            assert res.headers["content-type"].startswith("application/json")
            root_body = res.json()
            assert root_body["status"] == "ok"
            assert root_body["health"] == "/api/health"

            health = await client.get("/api/health")
            assert health.status_code == 200
            assert health.json()["status"] == "ok"

    _run(_check())


def test_upload_resume_endpoint():
    mock_llm = MagicMock()
    mock_llm.extract_resume.return_value = ResumeSchema(
        resume_id="upload_test",
        full_name="Test Candidate",
        country_code="JP",
        source_language="ja",
        skills=[{"name": "py", "canonical_name": "py"}],
    )

    async def _check():
        transport = httpx.ASGITransport(app=app)
        with patch("app._get_llm_client", return_value=mock_llm):
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
                res = await client.post(
                    "/api/extract/resume",
                    files={"file": ("upload_test.txt", b"Test Candidate\nPython", "text/plain")},
                    data={"save_output": "false", "output_language": "auto"},
                )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "success"
        assert body["data"]["full_name"] == "Test Candidate"
        assert body["data"]["country_code"] == "JP"
        assert body["data"]["source_language"] == "ja"
        assert body["data"]["skills"][0]["canonical_name"] == "Python"

    _run(_check())


def test_upload_job_endpoint():
    mock_llm = MagicMock()
    mock_llm.extract_job_description.return_value = JobDescriptionSchema(
        job_id="pasted_job",
        job_title="AI Engineer",
        country_code="IN",
        languages={"document_language": "en"},
        posted_date="December 1, 2026",
    )

    async def _check():
        transport = httpx.ASGITransport(app=app)
        with patch("app._get_llm_client", return_value=mock_llm):
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
                res = await client.post(
                    "/api/extract/job",
                    data={
                        "raw_text": "AI Engineer at Acme",
                        "save_output": "false",
                        "output_language": "en",
                    },
                )
        assert res.status_code == 200
        body = res.json()
        assert body["data"]["job_title"] == "AI Engineer"
        assert body["data"]["country_code"] == "IN"
        assert body["data"]["posted_date"] == "2026-12-01"

    _run(_check())


def test_ats_match_one_shot_endpoint():
    mock_llm = MagicMock()
    mock_llm.extract_job_description.return_value = JobDescriptionSchema(
        job_id="jd_1",
        job_title="Python Backend Engineer",
        required_skills=[{"name": "Python", "canonical_name": "Python"}],
        min_experience_years=2.0,
    )
    mock_llm.extract_resume.return_value = ResumeSchema(
        resume_id="res_1",
        full_name="Jane Doe",
        email="jane@example.com",
        total_experience_years=4.0,
        skills=[{"name": "Python", "canonical_name": "Python"}],
    )

    async def _check():
        transport = httpx.ASGITransport(app=app)
        with patch("app._get_llm_client", return_value=mock_llm):
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
                res = await client.post(
                    "/api/ats/match",
                    data={
                        "job_text": "Python Backend Engineer with 2+ years experience.",
                        "resume_text": "Jane Doe. 4 years Python experience.",
                        "save_output": "false",
                        "use_embeddings": "false",
                        "use_reranker": "false",
                    },
                )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "success"
        assert body["blind_screening_applied"] is True
        assert body["ats_score"]["overall_score"] >= 0.0
        assert body["ats_score"]["mandatory_gate_passed"] is True
        assert body["ats_score"]["pii_redacted_fields_count"] >= 1

    _run(_check())


def test_application_screen_endpoint_returns_ui_payload():
    mock_llm = MagicMock()
    mock_llm.extract_job_description.return_value = JobDescriptionSchema(
        job_id="tmpl_123",
        job_title="Python Backend Engineer",
        requirements={
            "required_skills": [{"name": "Python", "canonical_name": "Python"}]
        },
    )
    mock_llm.extract_resume.return_value = ResumeSchema(
        resume_id="cand_abc123",
        full_name="Asha Patel",
        summary="Backend engineer",
        skills=[{"name": "Python", "canonical_name": "Python"}],
    )

    async def _check():
        transport = httpx.ASGITransport(app=app)
        with patch("app._get_llm_client", return_value=mock_llm):
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
                res = await client.post(
                    "/api/application/screen",
                    files={"resume_file": ("asha.txt", b"Asha Patel Python", "text/plain")},
                    data={
                        "job_text": "Python Backend Engineer",
                        "candidate_id": "cand_abc123",
                        "role_id": "tmpl_123",
                        "use_embeddings": "false",
                        "use_reranker": "false",
                    },
                )
        assert res.status_code == 200
        body = res.json()
        assert body["candidate_id"] == "cand_abc123"
        assert body["application"]["candidate"]["name"] == "Asha Patel"
        assert body["application"]["ats"]["score"] == body["ats_score"]["overall_score"]
        assert body["application"]["ats"]["decision"] == "accepted"
        assert body["application"]["ats"]["matched_skills"] == ["Python"]
        assert body["application"]["ats"]["screened_at"].endswith("Z")

    _run(_check())


def test_ats_match_requires_exactly_one_source_per_document():
    async def _check():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            res = await client.post(
                "/api/ats/match",
                data={
                    "job_text": "Python job",
                    "job_id": "already_saved",
                    "resume_text": "Candidate has Python",
                    "use_embeddings": "false",
                    "use_reranker": "false",
                },
            )
        assert res.status_code == 400
        assert "exactly one of job_file, job_text, or job_id" in res.json()["detail"]

    _run(_check())


def test_ats_score_json_endpoint():
    job = JobDescriptionSchema(
        job_id="jd_json",
        job_title="Data Engineer",
        required_skills=[{"name": "Python", "canonical_name": "Python"}],
    )
    resume = ResumeSchema(
        resume_id="res_json",
        full_name="Alice",
        skills=[{"name": "Python", "canonical_name": "Python"}],
    )

    async def _check():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            res = await client.post(
                "/api/ats/score",
                json={
                    "job": job.model_dump(mode="json"),
                    "resume": resume.model_dump(mode="json"),
                    "use_embeddings": False,
                    "use_reranker": False,
                    "blind_screening": True,
                },
            )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "success"
        assert body["job_id"] == "jd_json"
        assert body["resume_id"] == "res_json"
        assert body["ats_score"]["skill_score"] == 100.0

    _run(_check())


def test_ats_rank_endpoint_with_inline_job(tmp_path, monkeypatch):
    resumes_dir = tmp_path / "resumes"
    jobs_dir = tmp_path / "jobs"
    resumes_dir.mkdir()
    jobs_dir.mkdir()

    r1 = ResumeSchema(
        resume_id="cand_a",
        full_name="Candidate A",
        skills=[{"name": "Python", "canonical_name": "Python"}],
    )
    r2 = ResumeSchema(
        resume_id="cand_b",
        full_name="Candidate B",
        skills=[{"name": "Java", "canonical_name": "Java"}],
    )
    (resumes_dir / "cand_a.json").write_text(r1.model_dump_json(), encoding="utf-8")
    (resumes_dir / "cand_b.json").write_text(r2.model_dump_json(), encoding="utf-8")

    monkeypatch.setenv("OUTPUT_DIR", str(tmp_path))

    job = JobDescriptionSchema(
        job_id="jd_rank",
        job_title="Python Dev",
        required_skills=[{"name": "Python", "canonical_name": "Python"}],
    )

    async def _check():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            res = await client.post(
                "/api/ats/rank",
                json={
                    "job": job.model_dump(mode="json"),
                    "save_result": False,
                    "use_embeddings": False,
                    "use_reranker": False,
                },
            )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "success"
        ranked = body["result"]["ranked_candidates"]
        assert len(ranked) == 2
        assert ranked[0]["resume_id"] == "cand_a"
        assert ranked[0]["rank"] == 1
        assert ranked[1]["resume_id"] == "cand_b"
        assert ranked[1]["rank"] == 2

    _run(_check())
