"""Abstract AI provider interfaces so models can be swapped without rewriting the ATS engine."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field

import numpy as np


class ProviderAPIError(RuntimeError):
    """Raised loudly when an AI provider API fails (no silent fallbacks)."""


@dataclass(frozen=True)
class RerankResult:
    """Single reranked document score."""

    index: int
    score: float


@dataclass(frozen=True)
class PIIEntity:
    """Detected PII span."""

    label: str
    text: str
    start: int
    end: int
    score: float = 1.0


@dataclass(frozen=True)
class RedactionResult:
    """Result of PII detection and redaction."""

    redacted_text: str
    entities: list[PIIEntity] = field(default_factory=list)


class LLMExtractorProvider(ABC):
    """Interface for structured JSON extraction LLMs (e.g., Mistral Large 4)."""

    @abstractmethod
    def extract_resume_json(self, text: str, source_id: str) -> dict:
        """Extract raw resume JSON dict from text."""

    @abstractmethod
    def extract_job_json(self, text: str, source_id: str) -> dict:
        """Extract raw job description JSON dict from text."""


class DocumentParserProvider(ABC):
    """Interface for complex PDF/table/OCR parsing (e.g., Nemotron 3.5 Parse)."""

    @abstractmethod
    def parse_file_bytes(self, data: bytes, filename: str, source_id: str) -> str:
        """Return extracted text + markdown tables."""


class EmbeddingProvider(ABC):
    """Interface for dense vector embeddings (e.g., Nemotron 3.5 Embed 1B)."""

    @abstractmethod
    def embed_texts(self, texts: list[str], input_type: str = "passage") -> np.ndarray:
        """Return L2-normalized embeddings of shape (len(texts), dim)."""


class RerankProvider(ABC):
    """Interface for cross-encoder reranking (e.g., Nemotron 3.5 Rerank 1B)."""

    @abstractmethod
    def rerank(self, query: str, documents: list[str], top_n: int | None = None) -> list[RerankResult]:
        """Score and rank documents against query."""


class PIIDetectorProvider(ABC):
    """Interface for privacy-aware PII detection and redaction (e.g., GLiNER2 PII)."""

    @abstractmethod
    def detect_and_redact(self, text: str) -> RedactionResult:
        """Detect PII entities in text and return redacted text + entity metadata."""
