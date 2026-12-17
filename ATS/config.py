"""Configuration for Defiine-AI ATS."""

from __future__ import annotations

import os
import sys
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

load_dotenv(PROJECT_ROOT / ".env")


@dataclass(frozen=True)
class ATSSettings:
    """Centralized settings for ATS providers, storage paths, and privacy."""

    nvidia_api_key: str
    nvidia_base_url: str
    mistral_model: str
    nemotron_parse_model: str
    nemotron_embed_model: str
    nemotron_rerank_model: str
    nemotron_rerank_url: str
    gliner_model: str
    resumes_json_dir: Path
    jobs_json_dir: Path
    ats_output_dir: Path

    @classmethod
    def from_env(cls) -> "ATSSettings":
        return cls(
            nvidia_api_key=os.getenv("NVIDIA_API_KEY", "").strip(),
            nvidia_base_url=os.getenv(
                "NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1"
            ).strip(),
            mistral_model=os.getenv(
                "MISTRAL_MODEL", "mistralai/mistral-large-4-1t-a52b"
            ).strip(),
            nemotron_parse_model=os.getenv(
                "NEMOTRON_MODEL", "nvidia/nemotron-3.5-super-vl-120b-a12b"
            ).strip(),
            nemotron_embed_model=os.getenv(
                "NEMOTRON_EMBED_MODEL", "nvidia/nemotron-3.5-embed-1b"
            ).strip(),
            nemotron_rerank_model=os.getenv(
                "NEMOTRON_RERANK_MODEL", "nvidia/nemotron-3.5-rerank-1b"
            ).strip(),
            nemotron_rerank_url=os.getenv(
                "NEMOTRON_RERANK_URL",
                "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-1b/reranking",
            ).strip(),
            gliner_model=os.getenv("GLINER_MODEL", "urchade/gliner_multi_pii-v1").strip(),
            resumes_json_dir=PROJECT_ROOT / "data" / "output" / "resumes",
            jobs_json_dir=PROJECT_ROOT / "data" / "output" / "jobs",
            ats_output_dir=PROJECT_ROOT / "ATS" / "output",
        )
