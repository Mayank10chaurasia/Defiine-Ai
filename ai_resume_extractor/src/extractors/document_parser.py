"""Multi-backend document parser: PyMuPDF, pdfplumber, python-docx, and OCR fallback."""

from __future__ import annotations

import base64
import io
import logging
from dataclasses import dataclass, field
from pathlib import Path

import fitz  # PyMuPDF
import pdfplumber
from docx import Document as DocxDocument

logger = logging.getLogger(__name__)


@dataclass
class ParsedDocument:
    """Extracted text, tables, and optional page images from a resume or job document."""

    source_id: str
    file_type: str
    raw_text: str
    tables_markdown: list[str] = field(default_factory=list)
    page_images_b64: list[str] = field(default_factory=list)
    used_ocr: bool = False

    def combined_text(self) -> str:
        """Return text enriched with extracted markdown tables for LLM consumption."""
        parts = [self.raw_text.strip()] if self.raw_text.strip() else []
        if self.tables_markdown:
            parts.append("\n--- EXTRACTED TABLES ---\n" + "\n\n".join(self.tables_markdown))
        return "\n\n".join(parts).strip()


class DocumentParser:
    """Extracts text and tables from PDF, DOCX, TXT, and image files."""

    def __init__(self, ocr_min_chars_per_page: int = 40, render_pdf_images: bool = False) -> None:
        self.ocr_min_chars_per_page = ocr_min_chars_per_page
        self.render_pdf_images = render_pdf_images

    def parse_bytes(self, data: bytes, filename: str, source_id: str | None = None) -> ParsedDocument:
        """Parse document bytes based on file extension."""
        ext = Path(filename).suffix.lower()
        sid = source_id or filename

        if ext == ".pdf":
            return self._parse_pdf(data, sid)
        if ext in {".docx"}:
            return self._parse_docx(data, sid)
        if ext in {".txt", ".md", ".json"}:
            return ParsedDocument(
                source_id=sid,
                file_type=ext.lstrip("."),
                raw_text=data.decode("utf-8", errors="replace"),
            )
        if ext in {".png", ".jpg", ".jpeg", ".webp", ".tiff", ".bmp"}:
            return self._parse_image(data, sid, ext.lstrip("."))

        raise ValueError(f"Unsupported file extension '{ext}' for '{filename}'")

    def parse_file(self, path: str | Path) -> ParsedDocument:
        """Parse a document from a local file path."""
        p = Path(path)
        return self.parse_bytes(p.read_bytes(), p.name, source_id=p.stem)

    def _parse_pdf(self, data: bytes, source_id: str) -> ParsedDocument:
        text_pages: list[str] = []
        page_images_b64: list[str] = []
        used_ocr = False

        with fitz.open(stream=data, filetype="pdf") as doc:
            for page_idx, page in enumerate(doc):
                page_text = page.get_text("text") or ""
                if len(page_text.strip()) < self.ocr_min_chars_per_page:
                    pix = page.get_pixmap(dpi=200)
                    img_bytes = pix.tobytes("png")
                    ocr_text = self._run_ocr(img_bytes)
                    if ocr_text:
                        page_text = ocr_text
                        used_ocr = True
                    if self.render_pdf_images or not page_text.strip():
                        page_images_b64.append(base64.b64encode(img_bytes).decode("ascii"))
                elif self.render_pdf_images:
                    pix = page.get_pixmap(dpi=150)
                    page_images_b64.append(base64.b64encode(pix.tobytes("png")).decode("ascii"))

                if page_text.strip():
                    text_pages.append(f"--- Page {page_idx + 1} ---\n{page_text.strip()}")

        tables_md = self._extract_pdf_tables(data)
        return ParsedDocument(
            source_id=source_id,
            file_type="pdf",
            raw_text="\n\n".join(text_pages),
            tables_markdown=tables_md,
            page_images_b64=page_images_b64,
            used_ocr=used_ocr,
        )

    def _extract_pdf_tables(self, data: bytes) -> list[str]:
        tables_md: list[str] = []
        try:
            with pdfplumber.open(io.BytesIO(data)) as pdf:
                for page_num, page in enumerate(pdf.pages, start=1):
                    for table in page.extract_tables() or []:
                        cleaned_rows = [
                            [str(cell or "").replace("\n", " ").strip() for cell in row]
                            for row in table
                            if any(cell and str(cell).strip() for cell in row)
                        ]
                        if not cleaned_rows:
                            continue
                        header = cleaned_rows[0]
                        lines = [
                            f"Table (Page {page_num}):",
                            "| " + " | ".join(header) + " |",
                            "| " + " | ".join(["---"] * len(header)) + " |",
                        ]
                        for row in cleaned_rows[1:]:
                            padded = row + [""] * (len(header) - len(row))
                            lines.append("| " + " | ".join(padded[: len(header)]) + " |")
                        tables_md.append("\n".join(lines))
        except Exception as exc:
            logger.warning("pdfplumber table extraction skipped: %s", exc)
        return tables_md

    def _parse_docx(self, data: bytes, source_id: str) -> ParsedDocument:
        doc = DocxDocument(io.BytesIO(data))
        paragraphs = [p.text.strip() for p in doc.paragraphs if p.text and p.text.strip()]

        tables_md: list[str] = []
        for idx, table in enumerate(doc.tables, start=1):
            rows = [
                [cell.text.replace("\n", " ").strip() for cell in row.cells]
                for row in table.rows
            ]
            rows = [r for r in rows if any(r)]
            if not rows:
                continue
            header = rows[0]
            lines = [
                f"Table {idx}:",
                "| " + " | ".join(header) + " |",
                "| " + " | ".join(["---"] * len(header)) + " |",
            ]
            for row in rows[1:]:
                lines.append("| " + " | ".join(row[: len(header)]) + " |")
            tables_md.append("\n".join(lines))

        return ParsedDocument(
            source_id=source_id,
            file_type="docx",
            raw_text="\n".join(paragraphs),
            tables_markdown=tables_md,
        )

    def _parse_image(self, data: bytes, source_id: str, file_type: str) -> ParsedDocument:
        ocr_text = self._run_ocr(data)
        b64 = base64.b64encode(data).decode("ascii")
        return ParsedDocument(
            source_id=source_id,
            file_type=file_type,
            raw_text=ocr_text,
            page_images_b64=[b64],
            used_ocr=bool(ocr_text),
        )

    def _run_ocr(self, image_bytes: bytes) -> str:
        """Try PaddleOCR first (if installed), then pytesseract (if available)."""
        try:
            from paddleocr import PaddleOCR  # type: ignore
            import numpy as np
            from PIL import Image

            img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
            ocr = PaddleOCR(use_angle_cls=True, lang="en", show_log=False)
            result = ocr.ocr(np.array(img), cls=True)
            lines: list[str] = []
            for block in result or []:
                for line in block or []:
                    if len(line) >= 2 and isinstance(line[1], (list, tuple)):
                        lines.append(str(line[1][0]))
            if lines:
                return "\n".join(lines)
        except Exception as exc:
            logger.debug("PaddleOCR unavailable or failed: %s", exc)

        try:
            import pytesseract
            from PIL import Image

            img = Image.open(io.BytesIO(image_bytes))
            text = pytesseract.image_to_string(img)
            return text.strip()
        except Exception as exc:
            logger.debug("pytesseract unavailable or failed: %s", exc)

        return ""
