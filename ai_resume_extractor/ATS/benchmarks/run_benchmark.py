"""
5-Configuration ATS Accuracy Benchmark Suite using `ranx`, `scikit-learn`, `scipy`, and `pandas`.
Fails loudly (ProviderAPIError) if Embed 1B or Rerank 1B APIs are unavailable.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from ranx import Qrels, Run, evaluate
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from ATS.benchmarks.dataset import build_benchmark_dataset
from ATS.config import ATSSettings
from ATS.engine.chunker import chunk_job_description, chunk_resume
from ATS.engine.scorer import ATSScoringConfig, HybridATSScorer
from ATS.providers.gliner_pii import GLiNER2PIIProvider
from ATS.providers.nvidia_nim import NemotronEmbed1BProvider, NemotronRerank1BProvider

METRICS = ["ndcg@5", "ndcg@10", "mrr", "map", "recall@10"]


def _lexical_tfidf_scores(jobs, resumes) -> dict[str, dict[str, float]]:
    """Config 1: Lexical TF-IDF + RapidFuzz-free keyword baseline."""
    run_dict: dict[str, dict[str, float]] = {}
    for job in jobs:
        jd_text = chunk_job_description(job)
        res_texts = ["\n".join(c.text for c in chunk_resume(r)) for r in resumes]
        vec = TfidfVectorizer(stop_words="english")
        mat = vec.fit_transform([jd_text] + res_texts)
        sims = cosine_similarity(mat[0:1], mat[1:]).flatten()
        run_dict[job.job_id] = {
            res.resume_id: float(sim * 100.0) for res, sim in zip(resumes, sims)
        }
    return run_dict


def _score_with_config(
    jobs,
    resumes,
    scorer: HybridATSScorer,
    pii_provider: GLiNER2PIIProvider | None = None,
) -> dict[str, dict[str, float]]:
    run_dict: dict[str, dict[str, float]] = {}
    for job in jobs:
        run_dict[job.job_id] = {}
        for resume in resumes:
            target_resume = resume
            redacted_count = 0
            if pii_provider is not None:
                target_resume, redacted_count = pii_provider.redact_resume_schema(resume)
            bd = scorer.score(target_resume, job, pii_redacted_fields_count=redacted_count)
            run_dict[job.job_id][resume.resume_id] = bd.overall_score
    return run_dict


def run_5_model_benchmark(
    embed_provider=None,
    rerank_provider=None,
    save_dir: Path | None = None,
) -> pd.DataFrame:
    """
    Execute the 5-configuration ATS benchmark.
    Raises ProviderAPIError loudly if Embed 1B or Rerank 1B fails.
    """
    settings = ATSSettings.from_env()
    if embed_provider is None:
        embed_provider = NemotronEmbed1BProvider(
            api_key=settings.nvidia_api_key,
            base_url=settings.nvidia_base_url,
            model=settings.nemotron_embed_model,
        )
    if rerank_provider is None:
        rerank_provider = NemotronRerank1BProvider(
            api_key=settings.nvidia_api_key,
            rerank_url=settings.nemotron_rerank_url,
            model=settings.nemotron_rerank_model,
        )

    pii_provider = GLiNER2PIIProvider(model_name=settings.gliner_model, use_gliner_model=False)
    jobs, resumes, qrels_dict = build_benchmark_dataset()
    qrels = Qrels(qrels_dict)

    configs: dict[str, dict[str, dict[str, float]]] = {
        "1_lexical_tfidf": _lexical_tfidf_scores(jobs, resumes),
        "2_embed_1b_only": _score_with_config(
            jobs,
            resumes,
            HybridATSScorer(
                embed_provider=embed_provider,
                config=ATSScoringConfig(
                    use_rules=False,
                    use_embeddings=True,
                    use_reranker=False,
                    apply_mandatory_gate=False,
                ),
            ),
        ),
        "3_embed_plus_rerank": _score_with_config(
            jobs,
            resumes,
            HybridATSScorer(
                embed_provider=embed_provider,
                rerank_provider=rerank_provider,
                config=ATSScoringConfig(
                    use_rules=False,
                    use_embeddings=True,
                    use_reranker=True,
                    apply_mandatory_gate=False,
                ),
            ),
        ),
        "4_rule_plus_embed_hybrid": _score_with_config(
            jobs,
            resumes,
            HybridATSScorer(
                embed_provider=embed_provider,
                config=ATSScoringConfig(
                    use_rules=True,
                    use_embeddings=True,
                    use_reranker=False,
                    apply_mandatory_gate=True,
                ),
            ),
        ),
        "5_full_defiine_ats": _score_with_config(
            jobs,
            resumes,
            HybridATSScorer(
                embed_provider=embed_provider,
                rerank_provider=rerank_provider,
                config=ATSScoringConfig(
                    use_rules=True,
                    use_embeddings=True,
                    use_reranker=True,
                    apply_mandatory_gate=True,
                ),
            ),
            pii_provider=pii_provider,
        ),
    }

    rows: list[dict] = []
    for name, run_dict in configs.items():
        run = Run(run_dict, name=name)
        scores = evaluate(qrels, run, METRICS)
        row = {"configuration": name, **{k: round(float(v), 4) for k, v in scores.items()}}
        rows.append(row)

    df = pd.DataFrame(rows)
    out_dir = save_dir or settings.ats_output_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    df.to_csv(out_dir / "benchmark_results.csv", index=False)
    (out_dir / "benchmark_results.json").write_text(
        json.dumps(rows, indent=2), encoding="utf-8"
    )
    return df


if __name__ == "__main__":
    df_res = run_5_model_benchmark()
    print("\n=== Defiine-AI ATS 5-Configuration Benchmark (ranx) ===")
    print(df_res.to_string(index=False))
