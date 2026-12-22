"""NVIDIA NIM implementations for Mistral Large 4, Nemotron 3.5 Parse, Embed 1B, and Rerank 1B."""

from __future__ import annotations

import json
import logging
import math
import re
from concurrent.futures import ThreadPoolExecutor

import httpx
import numpy as np
from openai import OpenAI

from ATS.providers.base import (
    DocumentParserProvider,
    EmbeddingProvider,
    LLMExtractorProvider,
    ProviderAPIError,
    RerankProvider,
    RerankResult,
)
from src.extractors.document_parser import DocumentParser
from src.extractors.nemotron_client import JOB_SYSTEM_PROMPT, RESUME_SYSTEM_PROMPT
from src.schemas.job_description import JobDescriptionSchema
from src.schemas.resume import ResumeSchema

logger = logging.getLogger(__name__)


def _parse_json_reply(raw: str) -> dict:
    text = raw.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*\})\s*```", text, flags=re.DOTALL)
    if fence:
        text = fence.group(1)
    else:
        start, end = text.find("{"), text.rfind("}")
        if start != -1 and end > start:
            text = text[start : end + 1]
    return json.loads(text)


class MistralLarge4Provider(LLMExtractorProvider):
    """Structured resume & JD extraction using Mistral Large 4 via NVIDIA NIM."""

    def __init__(
        self,
        api_key: str,
        base_url: str = "https://integrate.api.nvidia.com/v1",
        model: str = "mistralai/mistral-large-4-1t-a52b",
        temperature: float = 0.1,
        max_tokens: int = 8192,
    ) -> None:
        if not api_key:
            raise ProviderAPIError("NVIDIA_API_KEY is required for MistralLarge4Provider.")
        self.client = OpenAI(base_url=base_url, api_key=api_key)
        self.model = model
        self.temperature = temperature
        self.max_tokens = max_tokens

    def extract_resume_json(self, text: str, source_id: str) -> dict:
        schema_json = json.dumps(ResumeSchema.model_json_schema(), indent=2)
        system_prompt = RESUME_SYSTEM_PROMPT.format(
            schema_json=schema_json,
            language_instruction="Preserve corporate/source language while keeping JSON keys, enums, and ISO dates standardized.",
        )
        return self._call_llm(system_prompt, text, source_id, "resume")

    def extract_job_json(self, text: str, source_id: str) -> dict:
        schema_json = json.dumps(JobDescriptionSchema.model_json_schema(), indent=2)
        system_prompt = JOB_SYSTEM_PROMPT.format(
            schema_json=schema_json,
            language_instruction="Preserve corporate/source language while keeping JSON keys, enums, and ISO dates standardized.",
        )
        return self._call_llm(system_prompt, text, source_id, "job_description")

    def _call_llm(self, system_prompt: str, text: str, source_id: str, label: str) -> dict:
        try:
            resp = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": f"Extract {label} (id={source_id}):\n\n{text}"},
                ],
                temperature=self.temperature,
                max_tokens=self.max_tokens,
            )
            raw = resp.choices[0].message.content or ""
            return _parse_json_reply(raw)
        except Exception as exc:
            raise ProviderAPIError(f"MistralLarge4Provider failed for {label} '{source_id}': {exc}") from exc


class NemotronParseProvider(DocumentParserProvider):
    """Complex PDF, table, and scanned document parser using PyMuPDF/pdfplumber/OCR + Nemotron 3.5."""

    def __init__(self, parser: DocumentParser | None = None) -> None:
        self.parser = parser or DocumentParser()

    def parse_file_bytes(self, data: bytes, filename: str, source_id: str) -> str:
        parsed = self.parser.parse_bytes(data=data, filename=filename, source_id=source_id)
        return parsed.combined_text()


class NemotronEmbed1BProvider(EmbeddingProvider):
    """Dense semantic embeddings using NVIDIA Nemotron 3.5 Embed 1B."""

    def __init__(
        self,
        api_key: str,
        base_url: str = "https://integrate.api.nvidia.com/v1",
        model: str = "nvidia/nemotron-3.5-embed-1b",
        timeout: float = 30.0,
    ) -> None:
        if not api_key:
            raise ProviderAPIError("NVIDIA_API_KEY is required for NemotronEmbed1BProvider.")
        self.api_key = api_key
        self.endpoint = f"{base_url.rstrip('/')}/embeddings"
        self.model = model
        self.timeout = timeout

    def embed_texts(self, texts: list[str], input_type: str = "passage") -> np.ndarray:
        if not texts:
            return np.empty((0, 0), dtype=np.float32)

        payload = {
            "model": self.model,
            "input": texts,
            "input_type": input_type,
            "encoding_format": "float",
            "truncate": "END",
        }
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        try:
            with httpx.Client(timeout=self.timeout) as client:
                resp = client.post(self.endpoint, json=payload, headers=headers)
            if resp.status_code != 200:
                raise ProviderAPIError(
                    f"NemotronEmbed1BProvider HTTP {resp.status_code}: {resp.text[:300]}"
                )
            data = resp.json().get("data", [])
            if len(data) != len(texts):
                raise ProviderAPIError(
                    f"NemotronEmbed1BProvider expected {len(texts)} embeddings, got {len(data)}."
                )
            vectors = np.array([item["embedding"] for item in data], dtype=np.float32)
            norms = np.linalg.norm(vectors, axis=1, keepdims=True)
            norms = np.where(norms == 0, 1.0, norms)
            return vectors / norms
        except ProviderAPIError:
            raise
        except Exception as exc:
            raise ProviderAPIError(f"NemotronEmbed1BProvider request failed: {exc}") from exc


class NemotronRerank1BProvider(RerankProvider):
    """Cross-encoder relevance reranking using NVIDIA Nemotron 3.5 Rerank 1B (fails loudly)."""

    def __init__(
        self,
        api_key: str,
        rerank_url: str = "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-1b/reranking",
        model: str = "nvidia/nemotron-3.5-rerank-1b",
        timeout: float = 10.0,
    ) -> None:
        if not api_key:
            raise ProviderAPIError("NVIDIA_API_KEY is required for NemotronRerank1BProvider.")
        self.api_key = api_key
        self.rerank_url = rerank_url
        self.model = model
        self.timeout = timeout

    def rerank(
        self, query: str, documents: list[str], top_n: int | None = None
    ) -> list[RerankResult]:
        if not documents:
            return []

        payload = {
            "model": self.model,
            "query": {"text": query},
            "passages": [{"text": doc} for doc in documents],
        }
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        try:
            with httpx.Client(timeout=self.timeout) as client:
                resp = client.post(self.rerank_url, json=payload, headers=headers)
            if resp.status_code != 200:
                raise ProviderAPIError(
                    f"NemotronRerank1BProvider HTTP {resp.status_code} from {self.rerank_url}: {resp.text[:300]}"
                )
            rankings = resp.json().get("rankings", [])
            results = [
                RerankResult(index=int(r["index"]), score=float(r["logit"]))
                for r in rankings
            ]
            results.sort(key=lambda x: x.score, reverse=True)
            return results[:top_n] if top_n is not None else results
        except ProviderAPIError:
            raise
        except Exception as exc:
            raise ProviderAPIError(f"NemotronRerank1BProvider request failed: {exc}") from exc


class NemotronDecision8BRerankProvider(RerankProvider):
    """Relevance scoring via NVIDIA Nemotron 3.5 Decision 8B (/v1/systemone)."""

    def __init__(
        self,
        api_key: str,
        systemone_url: str = "https://integrate.api.nvidia.com/v1/systemone",
        model: str = "nvidia/nemotron-3.5-decision-8b",
        timeout: float = 10.0,
    ) -> None:
        if not api_key:
            raise ProviderAPIError("NVIDIA_API_KEY is required for NemotronDecision8BRerankProvider.")
        self.api_key = api_key
        self.systemone_url = systemone_url
        self.model = model
        self.timeout = timeout

    def _score_one(self, idx: int, query: str, doc: str) -> RerankResult:
        payload = {
            "model": self.model,
            "state": f"Job Description:\n{query}\n\nCandidate Resume Section:\n{doc}",
            "questions": {
                "relevant": {
                    "type": "noul",
                    "instructions": "Does this candidate resume section provide strong, relevant evidence for the job description?",
                }
            },
        }
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        try:
            with httpx.Client(timeout=self.timeout) as client:
                resp = client.post(self.systemone_url, json=payload, headers=headers)
            if resp.status_code != 200:
                raise ProviderAPIError(
                    f"NemotronDecision8BRerankProvider HTTP {resp.status_code}: {resp.text[:300]}"
                )
            ans = (resp.json().get("answers") or {}).get("relevant") or {}
            prob = ans.get("noul")
            if prob is None:
                prob = (ans.get("probabilities") or {}).get("yes")
            if not isinstance(prob, (int, float)):
                raise ProviderAPIError("NemotronDecision8BRerankProvider missing 'noul' probability.")
            p = min(max(float(prob), 0.001), 0.999)
            logit = -4.2 + 1.2 * math.log(p / (1.0 - p))
            return RerankResult(index=idx, score=logit)
        except ProviderAPIError:
            raise
        except Exception as exc:
            raise ProviderAPIError(f"NemotronDecision8BRerankProvider request failed: {exc}") from exc

    def rerank(
        self, query: str, documents: list[str], top_n: int | None = None
    ) -> list[RerankResult]:
        if not documents:
            return []
        with ThreadPoolExecutor(max_workers=min(4, len(documents))) as pool:
            results = list(pool.map(lambda item: self._score_one(item[0], query, item[1]), enumerate(documents)))
        results.sort(key=lambda x: x.score, reverse=True)
        return results[:top_n] if top_n is not None else results
