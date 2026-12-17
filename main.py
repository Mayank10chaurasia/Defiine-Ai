"""CLI entry point for the AI Resume & Job Description Extractor."""

from __future__ import annotations

import argparse
import json
import logging
import sys

from src.config import Settings
from src.pipeline import ExtractionPipeline

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Extract strictly-typed JSON from Resumes and Job Descriptions using Nemotron 3.5 Parse."
    )
    parser.add_argument(
        "kind",
        choices=["resume", "job"],
        help="Type of document to extract.",
    )
    parser.add_argument(
        "--id",
        dest="doc_id",
        help="Document ID (local filename/stem or DynamoDB primary key).",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Process all documents available in the configured source.",
    )
    parser.add_argument(
        "--source",
        choices=["local", "dynamodb"],
        default=None,
        help="Override DATA_SOURCE from .env (local or dynamodb).",
    )
    parser.add_argument(
        "--no-save",
        action="store_true",
        help="Print JSON to stdout without writing to disk/DynamoDB.",
    )
    parser.add_argument(
        "--output-lang",
        default="auto",
        help="Output language for prose fields: 'auto' (keep corporate/source language) or ISO code like 'en', 'ja', 'de'.",
    )
    args = parser.parse_args()

    if not args.doc_id and not args.all:
        parser.error("Provide either --id <doc_id> or --all.")

    settings = Settings.from_env()
    pipeline = ExtractionPipeline.from_settings(settings)
    source = pipeline.build_source(settings, doc_kind=args.kind, source_override=args.source)

    target_ids = source.list_ids() if args.all else [args.doc_id]
    if not target_ids:
        print(f"No {args.kind} documents found in source.")
        return 0

    for doc_id in target_ids:
        if args.kind == "resume":
            model, dest = pipeline.process_resume(
                source, doc_id, save=not args.no_save, output_language=args.output_lang
            )
        else:
            model, dest = pipeline.process_job(
                source, doc_id, save=not args.no_save, output_language=args.output_lang
            )

        print(f"\n=== Extracted {args.kind.upper()}: {doc_id} ===")
        if dest:
            print(f"Saved to: {dest}")
        print(json.dumps(model.model_dump(mode="json"), indent=2, ensure_ascii=False))

    return 0


if __name__ == "__main__":
    sys.exit(main())
