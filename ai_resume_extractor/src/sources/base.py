"""Abstract interfaces for resume and job description storage sources."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class RawDocumentRecord:
    """Raw document retrieved from local disk or DynamoDB."""

    source_id: str
    filename: str
    content_bytes: bytes
    metadata: dict[str, Any] = field(default_factory=dict)


class DocumentSource(ABC):
    """Abstract source for retrieving resumes or job descriptions."""

    @abstractmethod
    def list_ids(self) -> list[str]:
        """List available document IDs in the source."""

    @abstractmethod
    def get_by_id(self, doc_id: str) -> RawDocumentRecord:
        """Retrieve a single document by ID."""

    @abstractmethod
    def save_extracted_json(self, doc_id: str, payload: dict[str, Any]) -> str:
        """Persist extracted JSON and return the destination location/identifier."""
