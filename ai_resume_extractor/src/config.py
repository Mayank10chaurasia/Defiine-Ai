"""Application configuration loaded from environment variables or .env file."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    """Centralized settings for Nemotron 3.5 Parse, local files, and DynamoDB."""

    nvidia_api_key: str
    nvidia_base_url: str
    nemotron_model: str
    data_source: str
    local_resumes_dir: Path
    local_jobs_dir: Path
    output_dir: Path
    aws_region: str
    dynamodb_resumes_table: str
    dynamodb_jobs_table: str
    dynamodb_endpoint_url: str | None

    @classmethod
    def from_env(cls) -> "Settings":
        endpoint = os.getenv("DYNAMODB_ENDPOINT_URL", "").strip() or None
        return cls(
            nvidia_api_key=os.getenv("NVIDIA_API_KEY", "").strip(),
            nvidia_base_url=os.getenv(
                "NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1"
            ).strip(),
            nemotron_model=os.getenv(
                "NEMOTRON_MODEL", "nvidia/nemotron-3.5-super-vl-120b-a12b"
            ).strip(),
            data_source=os.getenv("DATA_SOURCE", "local").strip().lower(),
            local_resumes_dir=Path(os.getenv("LOCAL_RESUMES_DIR", "data/resumes")),
            local_jobs_dir=Path(os.getenv("LOCAL_JOBS_DIR", "data/jobs")),
            output_dir=Path(os.getenv("OUTPUT_DIR", "data/output")),
            aws_region=os.getenv("AWS_REGION", "us-east-1").strip(),
            dynamodb_resumes_table=os.getenv("DYNAMODB_RESUMES_TABLE", "resumes").strip(),
            dynamodb_jobs_table=os.getenv(
                "DYNAMODB_JOBS_TABLE", "job_descriptions"
            ).strip(),
            dynamodb_endpoint_url=endpoint,
        )
