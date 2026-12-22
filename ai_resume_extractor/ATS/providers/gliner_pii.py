"""GLiNER2 PII detection and privacy-aware redaction provider for blind ATS screening."""

from __future__ import annotations

import logging
import re

from ATS.providers.base import PIIDetectorProvider, PIIEntity, RedactionResult
from src.schemas.common import ContactInfo
from src.schemas.resume import ResumeSchema

logger = logging.getLogger(__name__)

PII_LABELS = [
    "person",
    "email",
    "phone number",
    "address",
    "date of birth",
    "social security number",
    "passport number",
    "driver license",
]

REGEX_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("EMAIL", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")),
    ("PHONE", re.compile(r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{4}\b")),
    ("URL", re.compile(r"https?://(?:www\.)?(?:linkedin\.com|github\.com)/\S+", re.IGNORECASE)),
    ("SSN_OR_ID", re.compile(r"\b\d{3}-\d{2}-\d{4}\b")),
]


class GLiNER2PIIProvider(PIIDetectorProvider):
    """
    Privacy-aware PII detector & redactor using GLiNER2 (local model when available)
    combined with deterministic regex patterns for high-recall blind screening.
    """

    def __init__(
        self,
        model_name: str = "urchade/gliner_multi_pii-v1",
        use_gliner_model: bool = False,
        threshold: float = 0.45,
    ) -> None:
        self.model_name = model_name
        self.threshold = threshold
        self._model = None
        if use_gliner_model:
            self._load_gliner(model_name)

    def _load_gliner(self, model_name: str) -> None:
        try:
            from gliner import GLiNER  # type: ignore

            self._model = GLiNER.from_pretrained(model_name)
        except Exception as exc:
            logger.warning("GLiNER model '%s' unavailable (%s); using regex PII detector.", model_name, exc)
            self._model = None

    def detect_and_redact(self, text: str) -> RedactionResult:
        if not text:
            return RedactionResult(redacted_text="", entities=[])

        spans: list[PIIEntity] = []
        if self._model is not None:
            try:
                preds = self._model.predict_entities(text, PII_LABELS, threshold=self.threshold)
                for p in preds:
                    spans.append(
                        PIIEntity(
                            label=str(p["label"]).upper().replace(" ", "_"),
                            text=str(p["text"]),
                            start=int(p["start"]),
                            end=int(p["end"]),
                            score=float(p.get("score", 1.0)),
                        )
                    )
            except Exception as exc:
                logger.warning("GLiNER prediction failed (%s); falling back to regex.", exc)

        for label, pattern in REGEX_PATTERNS:
            for m in pattern.finditer(text):
                spans.append(
                    PIIEntity(label=label, text=m.group(0), start=m.start(), end=m.end(), score=1.0)
                )

        if not spans:
            return RedactionResult(redacted_text=text, entities=[])

        # Merge overlapping spans (keep longest) and redact from right to left
        spans.sort(key=lambda s: (s.start, -(s.end - s.start)))
        merged: list[PIIEntity] = []
        for s in spans:
            if not merged or s.start >= merged[-1].end:
                merged.append(s)

        redacted = text
        for s in reversed(merged):
            redacted = f"{redacted[:s.start]}[REDACTED_{s.label}]{redacted[s.end:]}"

        return RedactionResult(redacted_text=redacted, entities=merged)

    def redact_resume_schema(self, resume: ResumeSchema) -> tuple[ResumeSchema, int]:
        """
        Return a privacy-aware blind ResumeSchema for unbiased ATS scoring,
        plus the count of redacted PII fields/spans.
        """
        redacted_count = 0

        if resume.full_name and resume.full_name != "[REDACTED_PERSON]":
            redacted_count += 1

        contact_fields = {
            "email": resume.contact.email,
            "phone": resume.contact.phone,
            "location": resume.contact.location,
            "linkedin_url": resume.contact.linkedin_url,
            "github_url": resume.contact.github_url,
            "portfolio_url": resume.contact.portfolio_url,
        }
        redacted_count += sum(1 for v in contact_fields.values() if v)
        blind_contact = ContactInfo(
            email="[REDACTED_EMAIL]" if resume.contact.email else None,
            phone="[REDACTED_PHONE]" if resume.contact.phone else None,
            location=resume.contact.location,  # Location kept for geo/work-mode eligibility
            linkedin_url="[REDACTED_URL]" if resume.contact.linkedin_url else None,
            github_url="[REDACTED_URL]" if resume.contact.github_url else None,
            portfolio_url="[REDACTED_URL]" if resume.contact.portfolio_url else None,
        )

        blind_summary = resume.summary
        if resume.summary:
            res = self.detect_and_redact(resume.summary)
            blind_summary = res.redacted_text
            redacted_count += len(res.entities)

        blind_exp = []
        for exp in resume.work_experience:
            new_resp: list[str] = []
            for r in exp.responsibilities:
                res = self.detect_and_redact(r)
                new_resp.append(res.redacted_text)
                redacted_count += len(res.entities)
            blind_exp.append(exp.model_copy(update={"responsibilities": new_resp}))

        blind_resume = resume.model_copy(
            update={
                "full_name": "[REDACTED_PERSON]",
                "contact": blind_contact,
                "summary": blind_summary,
                "work_experience": blind_exp,
            }
        )
        return blind_resume, redacted_count
