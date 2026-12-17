"""Local filesystem source adapter for resumes and job descriptions."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from src.sources.base import DocumentSource, RawDocumentRecord

SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".txt", ".md", ".json", ".png", ".jpg", ".jpeg", ".webp"}


class LocalDirectorySource(DocumentSource):
    """Reads raw documents from a local directory and writes JSON outputs locally."""

    def __init__(self, input_dir: str | Path, output_dir: str | Path) -> None:
        self.input_dir = Path(input_dir)
        self.output_dir = Path(output_dir)
        self.input_dir.mkdir(parents=True, exist_ok=True)
        self.output_dir.mkdir(parents=True, exist_ok=True)

    def list_ids(self) -> list[str]:
        ids: list[str] = []
        for path in sorted(self.input_dir.iterdir()):
            if path.is_file() and path.suffix.lower() in SUPPORTED_EXTENSIONS:
                ids.append(path.name)
        return ids

    def get_by_id(self, doc_id: str) -> RawDocumentRecord:
        candidate = self.input_dir / doc_id
        if not candidate.exists():
            # Allow matching by stem (e.g., "sample_resume" -> "sample_resume.pdf")
            matches = [
                p
                for p in self.input_dir.iterdir()
                if p.is_file() and p.stem == doc_id and p.suffix.lower() in SUPPORTED_EXTENSIONS
            ]
            if not matches:
                raise FileNotFoundError(f"Document '{doc_id}' not found in '{self.input_dir}'.")
            candidate = matches[0]

        return RawDocumentRecord(
            source_id=candidate.stem,
            filename=candidate.name,
            content_bytes=candidate.read_bytes(),
            metadata={"path": str(candidate.resolve())},
        )

    def save_extracted_json(self, doc_id: str, payload: dict[str, Any]) -> str:
        out_path = self.output_dir / f"{Path(doc_id).stem}.json"
        out_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
        return str(out_path)
