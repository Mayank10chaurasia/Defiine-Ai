"""End-to-end extraction pipeline backed by LangGraph."""

from __future__ import annotations

from pathlib import Path
from typing import Literal

from src.config import Settings
from src.extractors.document_parser import DocumentParser
from src.extractors.nemotron_client import NemotronParseClient
from src.extractors.normalizer import DataNormalizer
from src.graph import build_extraction_graph
from src.schemas.job_description import JobDescriptionSchema
from src.schemas.resume import ResumeSchema
from src.sources.base import DocumentSource
from src.sources.dynamodb_source import DynamoDBSource
from src.sources.local_source import LocalDirectorySource


class ExtractionPipeline:
    """Coordinates document retrieval, parsing, LLM extraction, and normalization via LangGraph."""

    def __init__(
        self,
        parser: DocumentParser,
        llm_client: NemotronParseClient,
        normalizer: DataNormalizer,
    ) -> None:
        self.parser = parser
        self.llm_client = llm_client
        self.normalizer = normalizer
        self.graph = build_extraction_graph(parser, llm_client, normalizer)

    @classmethod
    def from_settings(cls, settings: Settings) -> "ExtractionPipeline":
        return cls(
            parser=DocumentParser(),
            llm_client=NemotronParseClient(
                api_key=settings.nvidia_api_key,
                base_url=settings.nvidia_base_url,
                model=settings.nemotron_model,
            ),
            normalizer=DataNormalizer(),
        )

    @staticmethod
    def build_source(
        settings: Settings,
        doc_kind: Literal["resume", "job"],
        source_override: str | None = None,
    ) -> DocumentSource:
        mode = (source_override or settings.data_source).lower()
        if mode == "local":
            input_dir = (
                settings.local_resumes_dir if doc_kind == "resume" else settings.local_jobs_dir
            )
            sub_out = settings.output_dir / ("resumes" if doc_kind == "resume" else "jobs")
            return LocalDirectorySource(input_dir=input_dir, output_dir=sub_out)

        if mode == "dynamodb":
            table = (
                settings.dynamodb_resumes_table
                if doc_kind == "resume"
                else settings.dynamodb_jobs_table
            )
            key_name = "resume_id" if doc_kind == "resume" else "job_id"
            return DynamoDBSource(
                table_name=table,
                key_name=key_name,
                region_name=settings.aws_region,
                endpoint_url=settings.dynamodb_endpoint_url,
            )

        raise ValueError(f"Unsupported DATA_SOURCE '{mode}'. Use 'local' or 'dynamodb'.")

    def process_resume(
        self,
        source: DocumentSource,
        resume_id: str,
        save: bool = True,
        output_language: str = "auto",
    ) -> tuple[ResumeSchema, str | None]:
        """Run the LangGraph workflow for a resume from a DocumentSource."""
        final_state = self.graph.invoke(
            {
                "doc_kind": "resume",
                "output_language": output_language,
                "source": source,
                "doc_id": resume_id,
                "save": save,
            }
        )
        return final_state["normalized_model"], final_state.get("saved_path")

    def process_job(
        self,
        source: DocumentSource,
        job_id: str,
        save: bool = True,
        output_language: str = "auto",
    ) -> tuple[JobDescriptionSchema, str | None]:
        """Run the LangGraph workflow for a job description from a DocumentSource."""
        final_state = self.graph.invoke(
            {
                "doc_kind": "job",
                "output_language": output_language,
                "source": source,
                "doc_id": job_id,
                "save": save,
            }
        )
        return final_state["normalized_model"], final_state.get("saved_path")

    def process_bytes(
        self,
        doc_kind: Literal["resume", "job"],
        content_bytes: bytes,
        filename: str,
        doc_id: str | None = None,
        save: bool = True,
        output_dir: str | Path | None = None,
        output_language: str = "auto",
    ) -> tuple[ResumeSchema | JobDescriptionSchema, str | None]:
        """Run the LangGraph workflow directly on uploaded/in-memory document bytes."""
        final_state = self.graph.invoke(
            {
                "doc_kind": doc_kind,
                "output_language": output_language,
                "source": None,
                "doc_id": doc_id or Path(filename).stem,
                "filename": filename,
                "content_bytes": content_bytes,
                "save": save,
                "output_dir": str(output_dir) if output_dir else None,
            }
        )
        return final_state["normalized_model"], final_state.get("saved_path")
