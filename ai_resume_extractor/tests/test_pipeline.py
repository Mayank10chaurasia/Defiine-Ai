"""End-to-end pipeline tests using local source, DOCX/PDF parser, and mocked Nemotron client."""

import io
import json
from pathlib import Path
from unittest.mock import MagicMock

from docx import Document as DocxDocument

from src.extractors.document_parser import DocumentParser
from src.extractors.normalizer import DataNormalizer
from src.pipeline import ExtractionPipeline
from src.schemas.job_description import JobDescriptionSchema
from src.schemas.resume import ResumeSchema
from src.sources.local_source import LocalDirectorySource


def test_docx_parsing():
    doc = DocxDocument()
    doc.add_paragraph("Alice Smith")
    doc.add_paragraph("Skills: Python, FastAPI, DynamoDB")
    buf = io.BytesIO()
    doc.save(buf)

    parser = DocumentParser()
    parsed = parser.parse_bytes(buf.getvalue(), "alice.docx", source_id="alice")
    assert "Alice Smith" in parsed.raw_text
    assert "DynamoDB" in parsed.raw_text


def test_pipeline_resume_and_job_local_source(tmp_path: Path):
    resumes_dir = tmp_path / "resumes"
    jobs_dir = tmp_path / "jobs"
    out_dir = tmp_path / "out"
    resumes_dir.mkdir()
    jobs_dir.mkdir()

    (resumes_dir / "cand1.txt").write_text("Bob Lee\nPython Developer", encoding="utf-8")
    (jobs_dir / "jd1.txt").write_text("Backend Engineer\nSkills: Python", encoding="utf-8")

    mock_llm = MagicMock()
    mock_llm.extract_resume.return_value = ResumeSchema(
        resume_id="cand1",
        full_name="Bob Lee",
        skills=[{"name": "py", "canonical_name": "py"}],
    )
    mock_llm.extract_job_description.return_value = JobDescriptionSchema(
        job_id="jd1",
        job_title="Backend Engineer",
        posted_date="December 1, 2026",
    )

    pipeline = ExtractionPipeline(
        parser=DocumentParser(),
        llm_client=mock_llm,
        normalizer=DataNormalizer(),
    )

    resume_src = LocalDirectorySource(resumes_dir, out_dir / "resumes")
    resume_model, resume_dest = pipeline.process_resume(resume_src, "cand1")
    assert resume_model.skills[0].canonical_name == "Python"
    assert resume_dest is not None
    saved_resume = json.loads(Path(resume_dest).read_text(encoding="utf-8"))
    assert saved_resume["full_name"] == "Bob Lee"

    job_src = LocalDirectorySource(jobs_dir, out_dir / "jobs")
    job_model, job_dest = pipeline.process_job(job_src, "jd1")
    assert job_model.posted_date == "2026-12-01"
    assert job_dest is not None
    saved_job = json.loads(Path(job_dest).read_text(encoding="utf-8"))
    assert saved_job["job_title"] == "Backend Engineer"
