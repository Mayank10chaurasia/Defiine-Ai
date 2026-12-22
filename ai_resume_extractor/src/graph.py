"""LangGraph StateGraph orchestrating the Resume & Job Description extraction workflow."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Literal, TypedDict

from langgraph.graph import END, START, StateGraph

from src.extractors.document_parser import DocumentParser, ParsedDocument
from src.extractors.nemotron_client import NemotronParseClient
from src.extractors.normalizer import DataNormalizer
from src.schemas.job_description import JobDescriptionSchema
from src.schemas.resume import ResumeSchema
from src.sources.base import DocumentSource


class ExtractionState(TypedDict, total=False):
    """Shared state passed between LangGraph nodes."""

    doc_kind: Literal["resume", "job"]
    output_language: str
    source: DocumentSource | None
    doc_id: str
    filename: str
    content_bytes: bytes
    parsed_doc: ParsedDocument
    extracted_model: ResumeSchema | JobDescriptionSchema
    normalized_model: ResumeSchema | JobDescriptionSchema
    save: bool
    output_dir: str | None
    saved_path: str | None


def build_extraction_graph(
    parser: DocumentParser,
    llm_client: NemotronParseClient,
    normalizer: DataNormalizer,
):
    """
    Build and compile the LangGraph StateGraph:
      START -> fetch_document -> parse_document
            -> (extract_resume | extract_job)
            -> normalize_output
            -> (save_output -> END | END)
    """

    def fetch_document(state: ExtractionState) -> dict:
        source = state.get("source")
        if source is not None:
            record = source.get_by_id(state["doc_id"])
            return {
                "doc_id": record.source_id,
                "filename": record.filename,
                "content_bytes": record.content_bytes,
            }
        return {}

    def parse_document(state: ExtractionState) -> dict:
        parsed = parser.parse_bytes(
            data=state["content_bytes"],
            filename=state["filename"],
            source_id=state["doc_id"],
        )
        return {"parsed_doc": parsed}

    def route_by_kind(state: ExtractionState) -> Literal["extract_resume", "extract_job"]:
        return "extract_resume" if state["doc_kind"] == "resume" else "extract_job"

    def extract_resume(state: ExtractionState) -> dict:
        extracted = llm_client.extract_resume(
            state["parsed_doc"],
            output_language=state.get("output_language", "auto"),
        )
        return {"extracted_model": extracted}

    def extract_job(state: ExtractionState) -> dict:
        extracted = llm_client.extract_job_description(
            state["parsed_doc"],
            output_language=state.get("output_language", "auto"),
        )
        return {"extracted_model": extracted}

    def normalize_output(state: ExtractionState) -> dict:
        model = state["extracted_model"]
        if state["doc_kind"] == "resume":
            normalized = normalizer.normalize_resume(model)  # type: ignore[arg-type]
        else:
            normalized = normalizer.normalize_job_description(model)  # type: ignore[arg-type]
        return {"normalized_model": normalized}

    def should_save(state: ExtractionState) -> Literal["save_output", "__end__"]:
        return "save_output" if state.get("save", True) else END

    def save_output(state: ExtractionState) -> dict:
        payload = state["normalized_model"].model_dump(mode="json")
        source = state.get("source")
        if source is not None:
            dest = source.save_extracted_json(state["doc_id"], payload)
            return {"saved_path": dest}

        output_dir = state.get("output_dir")
        if output_dir:
            out_path = Path(output_dir)
            out_path.mkdir(parents=True, exist_ok=True)
            out_file = out_path / f"{Path(state['doc_id']).stem}.json"
            out_file.write_text(
                json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8"
            )
            return {"saved_path": str(out_file)}

        return {"saved_path": None}

    graph = StateGraph(ExtractionState)
    graph.add_node("fetch_document", fetch_document)
    graph.add_node("parse_document", parse_document)
    graph.add_node("extract_resume", extract_resume)
    graph.add_node("extract_job", extract_job)
    graph.add_node("normalize_output", normalize_output)
    graph.add_node("save_output", save_output)

    graph.add_edge(START, "fetch_document")
    graph.add_edge("fetch_document", "parse_document")
    graph.add_conditional_edges(
        "parse_document",
        route_by_kind,
        {
            "extract_resume": "extract_resume",
            "extract_job": "extract_job",
        },
    )
    graph.add_edge("extract_resume", "normalize_output")
    graph.add_edge("extract_job", "normalize_output")
    graph.add_conditional_edges(
        "normalize_output",
        should_save,
        {
            "save_output": "save_output",
            END: END,
        },
    )
    graph.add_edge("save_output", END)

    return graph.compile()
