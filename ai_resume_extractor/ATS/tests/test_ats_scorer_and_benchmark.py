"""Tests for HybridATSScorer, fail-loudly enforcement, and 5-config ranx benchmark."""

from pathlib import Path

import numpy as np
import pytest

from ATS.benchmarks.dataset import build_benchmark_dataset
from ATS.benchmarks.run_benchmark import run_5_model_benchmark
from ATS.engine.ats_pipeline import ATSPipeline, LocalATSStorage
from ATS.engine.scorer import ATSScoringConfig, HybridATSScorer
from ATS.providers.base import EmbeddingProvider, ProviderAPIError, RerankProvider, RerankResult
from ATS.providers.gliner_pii import GLiNER2PIIProvider
from ATS.providers.nvidia_nim import NemotronEmbed1BProvider, NemotronRerank1BProvider


class _StubEmbedProvider(EmbeddingProvider):
    """Deterministic stub embedding provider for offline unit tests."""

    def embed_texts(self, texts: list[str], input_type: str = "passage") -> np.ndarray:
        vecs = []
        for t in texts:
            low = t.lower()
            v = np.array(
                [
                    1.0 if "python" in low or "pytorch" in low else 0.1,
                    1.0 if "java" in low and "javascript" not in low else 0.1,
                    1.0 if "react" in low or "typescript" in low else 0.1,
                    1.0 if "dynamodb" in low or "fastapi" in low else 0.1,
                ],
                dtype=np.float32,
            )
            v /= np.linalg.norm(v)
            vecs.append(v)
        return np.vstack(vecs)


class _StubRerankProvider(RerankProvider):
    """Deterministic stub reranker for offline unit tests."""

    def rerank(self, query: str, documents: list[str], top_n: int | None = None) -> list[RerankResult]:
        q_tokens = set(query.lower().split())
        results = []
        for idx, doc in enumerate(documents):
            overlap = len(q_tokens & set(doc.lower().split()))
            results.append(RerankResult(index=idx, score=float(overlap - 2)))
        results.sort(key=lambda r: r.score, reverse=True)
        return results[:top_n] if top_n is not None else results


def test_fail_loudly_when_api_errors():
    embed = NemotronEmbed1BProvider(api_key="bad-key", base_url="http://127.0.0.1:1")
    with pytest.raises(ProviderAPIError):
        embed.embed_texts(["hello"])

    rerank = NemotronRerank1BProvider(api_key="bad-key", rerank_url="http://127.0.0.1:1")
    with pytest.raises(ProviderAPIError):
        rerank.rerank("python", ["python developer"])


def test_ats_pipeline_ranking_and_benchmark(tmp_path: Path):
    jobs, resumes, _ = build_benchmark_dataset()
    res_dir = tmp_path / "resumes"
    job_dir = tmp_path / "jobs"
    out_dir = tmp_path / "out"
    res_dir.mkdir()
    job_dir.mkdir()

    for r in resumes:
        (res_dir / f"{r.resume_id}.json").write_text(r.model_dump_json(), encoding="utf-8")
    for j in jobs:
        (job_dir / f"{j.job_id}.json").write_text(j.model_dump_json(), encoding="utf-8")

    storage = LocalATSStorage(res_dir, job_dir, out_dir)
    pipeline = ATSPipeline(
        storage=storage,
        pii_provider=GLiNER2PIIProvider(use_gliner_model=False),
        scorer=HybridATSScorer(
            embed_provider=_StubEmbedProvider(),
            rerank_provider=_StubRerankProvider(),
            config=ATSScoringConfig(),
        ),
    )

    batch, saved = pipeline.rank_candidates_for_job("jd_java_backend")
    assert saved is not None
    assert batch.ranked_candidates[0].resume_id == "cand_java_ideal"
    # Ensure JavaScript/React candidate did NOT rank above Java candidate
    java_score = next(c.breakdown.overall_score for c in batch.ranked_candidates if c.resume_id == "cand_java_ideal")
    react_score = next(c.breakdown.overall_score for c in batch.ranked_candidates if c.resume_id == "cand_react_ideal")
    assert java_score > react_score

    df = run_5_model_benchmark(
        embed_provider=_StubEmbedProvider(),
        rerank_provider=_StubRerankProvider(),
        save_dir=out_dir,
    )
    assert len(df) == 5
    assert list(df["configuration"]) == [
        "1_lexical_tfidf",
        "2_embed_1b_only",
        "3_embed_plus_rerank",
        "4_rule_plus_embed_hybrid",
        "5_full_defiine_ats",
    ]
    assert (out_dir / "benchmark_results.csv").exists()
