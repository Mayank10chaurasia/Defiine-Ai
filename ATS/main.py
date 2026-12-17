"""CLI entry point for Defiine-AI ATS ranking."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from ATS.config import ATSSettings
from ATS.engine.ats_pipeline import ATSPipeline
from ATS.engine.scorer import ATSScoringConfig


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Defiine-AI ATS: Score and rank extracted Resume JSONs against a Job Description JSON."
    )
    parser.add_argument(
        "--job-id",
        required=False,
        default=None,
        help="Job ID (filename stem in data/output/jobs/). Defaults to first available job JSON.",
    )
    parser.add_argument("--resumes", nargs="*", default=None, help="Optional list of resume IDs")
    parser.add_argument("--no-save", action="store_true", help="Do not write ATS/output/ JSON")
    parser.add_argument("--use-gliner-model", action="store_true", help="Load local GLiNER HuggingFace model")
    args = parser.parse_args()

    settings = ATSSettings.from_env()
    job_id = args.job_id
    if not job_id:
        job_files = sorted(settings.jobs_json_dir.glob("*.json")) if settings.jobs_json_dir.exists() else []
        if not job_files:
            print(f"No job JSON files found in {settings.jobs_json_dir}. Pass --job-id <id>.")
            return 1
        job_id = job_files[0].stem
        print(f"No --job-id provided; using '{job_id}' from {settings.jobs_json_dir}")

    pipeline = ATSPipeline.from_settings(
        settings,
        scoring_config=ATSScoringConfig(),
        use_gliner_model=args.use_gliner_model,
    )
    batch, dest = pipeline.rank_candidates_for_job(
        job_id=job_id,
        resume_ids=args.resumes,
        save=not args.no_save,
    )
    if dest:
        print(f"Saved ATS ranking to: {dest}")
    print(json.dumps(batch.model_dump(mode="json"), indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
