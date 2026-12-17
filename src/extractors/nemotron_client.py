"""NVIDIA NIM client for Nemotron 3.5 Parse structured JSON extraction."""

from __future__ import annotations

import json
import logging
import re
from typing import TypeVar

from openai import OpenAI
from pydantic import BaseModel, ValidationError

from src.extractors.document_parser import ParsedDocument
from src.schemas.job_description import JobDescriptionSchema
from src.schemas.resume import ResumeSchema

logger = logging.getLogger(__name__)

TModel = TypeVar("TModel", bound=BaseModel)

RESUME_SYSTEM_PROMPT = """You are a strict Resume-to-JSON extraction engine powered by Nemotron 3.5 Parse.
Your job is to extract all information from the provided resume into a single valid JSON object matching the exact JSON Schema below.

STRICT TYPE RULES (CRITICAL):
1. Return ONLY a valid JSON object. Do not include markdown prose outside the JSON.
2. Follow exact data types:
   - Numbers (`total_years_experience`, `gpa`, `years_used`): output JSON numbers (e.g. 4.5) or null, NEVER strings like "4+ years".
   - Booleans (`is_current`): output true or false, NEVER strings.
   - Lists (`skills`, `work_experience`, `education`, `responsibilities`, etc.): ALWAYS output a JSON array `[]`, NEVER null.
   - Dates (`start_date`, `end_date`, `issue_date`): output ISO format `YYYY-MM` or `YYYY-MM-DD`, or null. If ongoing/Present (including local equivalents like 現在, वर्तमान, heute, présent, etc.), set `is_current: true` and `end_date: null`.
   - Enums (`category`, `proficiency`): use ONLY the exact allowed enum values from the schema (always in English).
3. MULTILINGUAL & GLOBAL COUNTRY SUPPORT:
   - The input resume may be in ANY language and from ANY country (e.g., English, Japanese, Hindi, German, French, Spanish, Arabic, Chinese, etc., or bilingual).
   - Always detect and set `country_code` (ISO 3166-1 alpha-2, e.g., "IN", "JP", "US", "DE") and `source_language` (ISO 639-1, e.g., "en", "ja", "hi", "de").
   - {language_instruction}
4. Do not invent or hallucinate facts not present in the resume. Use null for missing optional fields.
5. `work_experience` is strictly for paid jobs, internships, and professional employment. Put college clubs, student committees, IEEE/college teams, and volunteer memberships into `extracurricular_activities`.

TARGET JSON SCHEMA:
{schema_json}
"""

JOB_SYSTEM_PROMPT = """You are an expert AI Job Description Parser and Recruitment Data Extraction Engine for Defiine-AI, an intelligent Applicant Tracking System (ATS).
Your task is to analyze the provided job description and convert it into a highly accurate, normalized, structured JSON object.
Your primary objective is to extract factual information without inventing, assuming, or hallucinating information.

## 1. CORE RULES
1. Extract information only from the provided job description.
2. Never invent missing information.
3. Use null for unavailable scalar values.
4. Use empty arrays for unavailable lists.
5. Preserve the original meaning of all extracted information.
6. Support multilingual job descriptions, including English, French, German, Spanish, Hindi, Japanese, and other languages.
7. Identify the document language separately (`languages.document_language`) from explicitly required candidate languages (`languages.required_languages`).
8. Normalize skill names into standard English canonical names (`canonical_name`) while preserving their original names (`name`).
9. Distinguish mandatory requirements (`required_skills`, `mandatory_education`, `ats_matching_config.mandatory_criteria`) from preferred requirements (`preferred_skills`, `preferred_education`, `ats_matching_config.preferred_criteria`).
10. Distinguish minimum and maximum experience requirements (`requirements.experience.min_years_experience`, `max_years_experience`).
11. Do not interpret preferred skills as mandatory skills.
12. Do not interpret the language of the document as a mandatory language requirement.
13. Do not assume that a higher number of experience years is automatically a disadvantage.
14. Do not assign candidate suitability scores during job description extraction.

## 2. SKILL EXTRACTION
Extract skills into categories: `technical_skill`, `soft_skill`, `tool_platform`, `domain`, `language`, `certification`.
For every skill:
- Preserve original language in `name`.
- Use standardized English terminology in `canonical_name`.
- Do not invent `proficiency` (use null) or `years_used` (use null) unless explicitly stated.
- Merge exact duplicates; do not merge distinct skills simply because they are related.

## 3. EDUCATION & EXPERIENCE
- Freshers welcome -> `min_years_experience: 0`, `freshers_accepted: true`.
- "2+ years" -> `min_years_experience: 2`, `max_years_experience: null`.
- "0-3 years" -> `min_years_experience: 0`, `max_years_experience: 3`.
- If no experience is mentioned -> null.
- Never assume a degree is required if the JD only says it is preferred.

## 4. COMPENSATION & ATS MATCHING CONFIG
- Normalize salary values into numbers, never strings.
- Never assume a salary currency or payment period (use null if not stated).
- Set `ats_matching_config.configurable_scoring: true` without arbitrary weights.
- Only include `disqualifying_criteria` when explicitly stated and legally appropriate.

## 5. LANGUAGE & OUTPUT FORMAT
- {language_instruction}
- Return ONLY valid JSON matching the exact schema below. Do not return markdown code blocks, explanations, comments, or extra text.
- If the input is NOT a job description, set `error: {{"code": "NOT_A_JOB_DESCRIPTION", "message": "..."}}`.

TARGET JSON SCHEMA:
{schema_json}
"""


def _build_language_instruction(output_language: str | None) -> str:
    lang = (output_language or "auto").strip().lower()
    if not lang or lang == "auto":
        return (
            "Preserve extracted prose/titles in the document's primary corporate language "
            "(e.g., English for corporate India, Japanese for Japan, etc.), while keeping all JSON keys, enums, and dates standardized."
        )
    return (
        f"Translate human-readable prose fields (summary, responsibilities, job_title, headline, descriptions) "
        f"into language '{lang}' while keeping proper nouns, company names, JSON keys, enums, and ISO dates standardized."
    )


def _extract_json_object(raw_content: str) -> dict:
    """Extract and parse a JSON object from LLM text output."""
    text = raw_content.strip()
    # Strip markdown code fences if present
    fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", text, flags=re.DOTALL)
    if fence_match:
        text = fence_match.group(1)
    else:
        # Fallback: slice from first '{' to last '}'
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1 and end > start:
            text = text[start : end + 1]
    return json.loads(text)


class NemotronParseClient:
    """Client for NVIDIA Nemotron 3.5 Parse via NVIDIA NIM OpenAI-compatible API."""

    def __init__(
        self,
        api_key: str,
        base_url: str = "https://integrate.api.nvidia.com/v1",
        model: str = "nvidia/nemotron-3.5-super-vl-120b-a12b",
        temperature: float = 0.1,
        max_tokens: int = 8192,
        max_retries: int = 2,
    ) -> None:
        if not api_key:
            raise ValueError("NVIDIA_API_KEY is required to call Nemotron 3.5 Parse.")
        self.client = OpenAI(base_url=base_url, api_key=api_key)
        self.model = model
        self.temperature = temperature
        self.max_tokens = max_tokens
        self.max_retries = max_retries

    def extract_resume(
        self, doc: ParsedDocument, output_language: str = "auto"
    ) -> ResumeSchema:
        """Extract a strictly-typed ResumeSchema from a ParsedDocument."""
        schema_json = json.dumps(ResumeSchema.model_json_schema(), indent=2)
        system_prompt = RESUME_SYSTEM_PROMPT.format(
            schema_json=schema_json,
            language_instruction=_build_language_instruction(output_language),
        )
        result = self._extract_structured(
            doc=doc,
            system_prompt=system_prompt,
            model_cls=ResumeSchema,
            task_label="resume",
        )
        return result.model_copy(update={"resume_id": doc.source_id})

    def extract_job_description(
        self, doc: ParsedDocument, output_language: str = "auto"
    ) -> JobDescriptionSchema:
        """Extract a strictly-typed JobDescriptionSchema from a ParsedDocument."""
        schema_json = json.dumps(JobDescriptionSchema.model_json_schema(), indent=2)
        system_prompt = JOB_SYSTEM_PROMPT.format(
            schema_json=schema_json,
            language_instruction=_build_language_instruction(output_language),
        )
        result = self._extract_structured(
            doc=doc,
            system_prompt=system_prompt,
            model_cls=JobDescriptionSchema,
            task_label="job_description",
        )
        return result.model_copy(update={"job_id": doc.source_id})

    def _build_user_content(self, doc: ParsedDocument, task_label: str) -> list[dict] | str:
        text_body = doc.combined_text()
        instruction = (
            f"Extract the {task_label} into the exact JSON schema specified in the system prompt.\n\n"
            f"DOCUMENT CONTENT:\n{text_body}"
        )
        if not doc.page_images_b64:
            return instruction

        # Multimodal payload when page images are present (scanned PDFs / images)
        content_parts: list[dict] = []
        for b64 in doc.page_images_b64[:5]:
            content_parts.append(
                {
                    "type": "image_url",
                    "image_url": {"url": f"data:image/png;base64,{b64}"},
                }
            )
        content_parts.append({"type": "text", "text": instruction})
        return content_parts

    def _extract_structured(
        self,
        doc: ParsedDocument,
        system_prompt: str,
        model_cls: type[TModel],
        task_label: str,
    ) -> TModel:
        messages: list[dict] = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": self._build_user_content(doc, task_label)},
        ]

        last_error: Exception | None = None
        for attempt in range(self.max_retries + 1):
            response = self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=self.temperature,
                max_tokens=self.max_tokens,
            )
            raw_reply = response.choices[0].message.content or ""
            try:
                data = _extract_json_object(raw_reply)
                return model_cls.model_validate(data)
            except (json.JSONDecodeError, ValidationError) as exc:
                last_error = exc
                logger.warning(
                    "Validation/JSON parse failed on attempt %d/%d: %s",
                    attempt + 1,
                    self.max_retries + 1,
                    exc,
                )
                messages.append({"role": "assistant", "content": raw_reply})
                messages.append(
                    {
                        "role": "user",
                        "content": (
                            "Your previous output failed strict schema validation with this error:\n"
                            f"{exc}\n\n"
                            "Fix all invalid data types or missing required fields and return ONLY "
                            "the corrected valid JSON object."
                        ),
                    }
                )

        raise RuntimeError(
            f"Failed to extract valid {model_cls.__name__} after {self.max_retries + 1} attempts: {last_error}"
        )
