"""Request-scoped LangGraph workflows for the Python interview worker."""

import base64
import re
import time
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from .analyzers import analyze_cheating, analyze_confidence, review_attention
from .interview_plan import (
    CLARIFICATION, NO_EVIDENCE, QA_DONE, UNCLEAR, Question, build_plan, candidate_answer, grounded_probe, resume_example,
)
from .models import (
    CheatingBreakdown,
    ConfidenceBreakdown,
    PlanInterviewRequest,
    PlanInterviewResponse,
    ScoreBreakdown,
    TurnProcessRequest,
    TurnProcessResponse,
)
from .nvidia_clients import NvidiaToolkit


class OpeningState(TypedDict, total=False):
    request: PlanInterviewRequest
    opening: str
    model_used: str
    topics: list[str]
    response: PlanInterviewResponse


class TurnState(TypedDict, total=False):
    request: TurnProcessRequest
    started_at: float
    cleaned_pcm: bytes
    noise_removed: bool
    secondary_voice: bool
    transcript: str
    used_whisper: bool
    confidence: ConfidenceBreakdown
    cheating: CheatingBreakdown
    stage: str
    next_stage: str
    assessment_status: str
    current_item: Question
    core_question: str
    reviewed_evidence: str
    next_topic_index: int
    next_follow_up: int
    next_topic: str
    should_end: bool
    score: ScoreBreakdown | None
    rerank: tuple[float, bool]
    safety_flags: list[str]
    next_ai_text: str
    response: TurnProcessResponse


class CaptionState(TypedDict, total=False):
    pcm: bytes
    text: str


class SpeechState(TypedDict, total=False):
    text: str
    audio_b64: str | None


def build_opening_graph(toolkit: NvidiaToolkit):
    async def generate_opening(state: OpeningState) -> dict:
        req = state["request"]
        plan = build_plan(req.recruiter)
        first_name = (req.candidate.full_name.split() or ["there"])[0]
        opening = f"Welcome, {first_name}. We're discussing the {req.recruiter.role_title} role. "
        if any(item.fallback for item in plan):
            opening += "Some role details are limited, so this interview includes general questions. "
        opening += "Could you briefly introduce yourself? "
        suggestion = resume_example(req.candidate, req.recruiter, plan)
        if suggestion:
            opening += suggestion + " "
        opening += "You can ask me to repeat or clarify a question at any time."
        return {"opening": opening, "model_used": "structured-role-plan", "topics": [item.topic for item in plan]}

    async def prepare_opening_response(state: OpeningState) -> dict:
        audio = await toolkit.synthesize_magpie_tts(state["opening"]) if state["request"].include_audio else None
        return {"response": PlanInterviewResponse(
            opening_text=state["opening"],
            opening_audio_b64=audio,
            planned_topics=state["topics"],
            model_used=state["model_used"],
        )}

    graph = StateGraph(OpeningState)
    graph.add_node(generate_opening)
    graph.add_node(prepare_opening_response)
    graph.add_edge(START, "generate_opening")
    graph.add_edge("generate_opening", "prepare_opening_response")
    graph.add_edge("prepare_opening_response", END)
    return graph.compile()


def build_turn_graph(toolkit: NvidiaToolkit):
    async def prepare_audio(state: TurnState) -> dict:
        req = state["request"]
        raw_pcm = b""
        if req.audio_b64:
            try:
                raw_pcm = base64.b64decode(req.audio_b64)
            except ValueError:
                raw_pcm = b""
        cleaned_pcm, noise_removed, secondary_voice = await toolkit.remove_background_voice(
            raw_pcm, req.audio_sample_rate
        )
        return {"cleaned_pcm": cleaned_pcm, "noise_removed": noise_removed, "secondary_voice": secondary_voice}

    async def transcribe_answer(state: TurnState) -> dict:
        req = state["request"]
        cleaned_pcm = state["cleaned_pcm"]
        transcript = (req.transcript_override or "").strip()
        used_whisper = False
        if not transcript and cleaned_pcm:
            transcript = await toolkit.transcribe_whisper(cleaned_pcm, req.audio_sample_rate)
            used_whisper = bool(transcript)
        if not transcript:
            transcript = "(No speech detected)"
        return {"transcript": transcript, "used_whisper": used_whisper}

    def inspect_answer(state: TurnState) -> dict:
        req = state["request"]
        transcript = state["transcript"]
        cleaned_pcm = state["cleaned_pcm"]
        secondary_voice = state["secondary_voice"]
        confidence = analyze_confidence(
            transcript=transcript,
            pcm_bytes=cleaned_pcm,
            sample_rate=req.audio_sample_rate,
        )
        cheating = review_attention(req.telemetry) if req.review_only else analyze_cheating(
            telemetry=req.telemetry,
            transcript=transcript,
            response_latency_ms=req.response_latency_ms,
            filler_count=confidence.filler_count,
            secondary_voice_detected=secondary_voice,
        )
        return {"confidence": confidence, "cheating": cheating}

    async def route_interview(state: TurnState) -> dict:
        req = state["request"]
        answer = state["transcript"]
        plan = build_plan(req.recruiter)
        stage = req.interview_stage or "INTRO"
        index = req.topic_index
        item = plan[min(max(0, index), len(plan) - 1)]
        next_stage, next_index, next_count = "TECHNICAL", index + 1, 0
        status = "conversational"
        core_question = req.current_question
        evidence = answer
        prompt = ""

        if stage == "CANDIDATE_QA":
            if QA_DONE.fullmatch(answer):
                next_stage, next_index = "WRAP_UP", index
                prompt = "Thank you. You can now review your answers and submit the interview when you're ready."
            else:
                next_stage, next_index = stage, index
                prompt = candidate_answer(req.recruiter, answer) + " What else would you like to ask? Say or type ‘done’ to review your interview."
        elif CLARIFICATION.fullmatch(answer):
            next_stage, next_index, next_count = stage, index, req.follow_up_count
            status = "clarification"
            guidance = " Focus on the steps you would take and what would guide your choice. You can also say ‘skip’ to move on."
            original = req.current_question.removeprefix("Of course. ").removesuffix(guidance)
            prompt = "Of course. " + original
            if not any(word in answer.casefold() for word in ("repeat", "again")):
                prompt += guidance
        elif stage == "INTRO":
            next_index = 0
            project_tail = "What was difficult about getting it to work?"
            project_question = "You mentioned a project. Pick one and walk me through something you built yourself. " + project_tail
            already_asked = project_tail in req.current_question or any(
                project_tail in message.get("content", "") for message in req.conversation_history
                if message.get("role") == "assistant"
            )
            offered = re.search(r"Your résumé lists the project “([^”]+)”", req.current_question)
            confirmed = offered and re.search(
                r"\bI (?:built|made|developed|worked on|created) (?:the )?" + re.escape(offered[1]) + r"(?!\w)",
                answer, re.I,
            )
            if confirmed:
                project_question = f"You mentioned “{offered[1]}”. Could you walk me through your contribution? " + project_tail
            if not already_asked and (confirmed or re.search(r"\b(?:built|made|developed|worked on|created)\b[^.!?]{0,100}\bprojects?\b", answer, re.I)):
                next_stage, status, prompt = "INTRO", "project_context", project_question
        else:
            if UNCLEAR.search(answer) or NO_EVIDENCE.fullmatch(answer) or not any(c.isalnum() for c in answer):
                status = "transcript_review"
            elif item.fallback:
                status = "role_review"
            else:
                status = "scored"
                probe = grounded_probe(answer, item, req.current_question, req.conversation_history) if (
                    stage == "TECHNICAL" and req.max_follow_ups and not req.follow_up_count
                ) else None
                if probe:
                    next_stage, next_index, next_count = "FOLLOW_UP", index, 1
                    prompt = probe
            if stage == "FOLLOW_UP" and status == "scored":
                # The persisted, reviewed core answer is the previous non-clarification exchange.
                history = req.conversation_history
                for question, reply in reversed(list(zip(history[::2], history[1::2]))):
                    previous = reply.get("content", "")
                    if question.get("role") == "assistant" and reply.get("role") == "user" and not CLARIFICATION.fullmatch(previous):
                        core_question = question.get("content") or item.prompt
                        evidence = f"{previous}\n\n{answer}"
                        break

        if not prompt and next_index >= len(plan):
            next_stage, next_index = "CANDIDATE_QA", len(plan)
            prompt = f"What questions do you have about the {req.recruiter.role_title} role? Say or type ‘done’ when you’re ready to review."
        elif not prompt:
            lead = "Let's start with this scenario. " if stage == "INTRO" else "Let's move on. "
            if status == "transcript_review":
                lead = "I'll leave that answer for the hiring team to review. Let's move on. "
            prompt = lead + plan[next_index].prompt
        next_topic = {"CANDIDATE_QA": "Candidate Q&A", "WRAP_UP": "Wrap-up"}.get(next_stage)
        return {
            "stage": stage, "next_stage": next_stage, "next_topic_index": next_index,
            "next_follow_up": next_count, "next_topic": next_topic or plan[next_index].topic,
            "should_end": next_stage == "WRAP_UP", "next_ai_text": prompt,
            "assessment_status": status, "current_item": item,
            "core_question": core_question, "reviewed_evidence": evidence,
        }

    async def score_answer(state: TurnState) -> dict:
        if state["assessment_status"] != "scored":
            return {"score": None}
        item = state["current_item"]
        score = await toolkit.score_answer_equate(
            transcript=state["reviewed_evidence"], question=state["core_question"],
            expected_concepts=list(item.evidence), reference_answer=item.reference,
            recruiter=state["request"].recruiter,
        )
        return {"score": score}

    async def rank_answer(state: TurnState) -> dict:
        if state["assessment_status"] != "scored":
            return {"rerank": (0.0, False)}
        return {"rerank": await toolkit.rerank_answer(
            state["core_question"], state["reviewed_evidence"], list(state["current_item"].evidence),
        )}

    async def check_safety(state: TurnState) -> dict:
        return {"safety_flags": await toolkit.check_safety(state["transcript"])}

    def combine_scores(state: TurnState) -> dict:
        score = state["score"]
        rerank_val, rerank_ok = state["rerank"]
        if score is None:
            score = ScoreBreakdown(
                answer_equate_score=0.0, rubric_score=0.0, combined_score=0.0,
                evaluator_feedback="No rubric grade for this turn.", evaluator_model="ungraded",
            )
        elif rerank_ok:
            combined = 0.35 * score.answer_equate_score + 0.20 * rerank_val + 0.45 * score.rubric_score
            score = score.model_copy(update={"rerank_score": rerank_val, "combined_score": round(combined, 1)})
        return {"score": score}

    async def prepare_turn_response(state: TurnState) -> dict:
        req = state["request"]
        score = state["score"]
        assert score is not None
        _, rerank_ok = state["rerank"]
        fast_model = "structured-role-plan"
        bench_used = ["1:BNR/Gate"]
        if state["used_whisper"]:
            bench_used.append("2:Groq-Whisper-v3")
        bench_used.append("4:structured-role-plan")
        if state["assessment_status"] == "scored":
            bench_used.append("5:Embed-1B")
            if rerank_ok:
                bench_used.append("6:Rerank-1B")
            bench_used.append(f"7:{score.evaluator_model.split('/')[-1]}")
        bench_used.append("8:Safety+Proctor")
        next_ai_text = state["next_ai_text"]
        next_audio_b64 = await toolkit.synthesize_magpie_tts(next_ai_text) if req.include_audio else None
        latency_ms = int((time.perf_counter() - state["started_at"]) * 1000)
        return {"response": TurnProcessResponse(
            cleaned_transcript=state["transcript"],
            noise_removed=state["noise_removed"],
            confidence=state["confidence"],
            cheating=state["cheating"],
            score=score,
            next_ai_text=next_ai_text,
            next_ai_audio_b64=next_audio_b64,
            next_question_topic=state["next_topic"],
            next_stage=state["next_stage"],
            next_topic_index=state["next_topic_index"],
            next_follow_up_count=state["next_follow_up"],
            should_end_interview=state["should_end"],
            fast_llm_model=fast_model,
            assessment_status=state["assessment_status"],
            competency=state["current_item"].topic if state["assessment_status"] in ("scored", "transcript_review", "role_review") else "",
            bench_models_used=bench_used,
            safety_flags=state["safety_flags"],
            latency_ms=latency_ms,
        )}

    graph = StateGraph(TurnState)
    for node in (prepare_audio, transcribe_answer, inspect_answer, route_interview,
                 score_answer, rank_answer, check_safety, combine_scores, prepare_turn_response):
        graph.add_node(node)
    graph.add_edge(START, "prepare_audio")
    graph.add_edge("prepare_audio", "transcribe_answer")
    graph.add_edge("transcribe_answer", "inspect_answer")
    graph.add_edge("inspect_answer", "route_interview")
    for node in ("score_answer", "rank_answer", "check_safety"):
        graph.add_edge("route_interview", node)
    graph.add_edge(["score_answer", "rank_answer", "check_safety"], "combine_scores")
    graph.add_edge("combine_scores", "prepare_turn_response")
    graph.add_edge("prepare_turn_response", END)
    return graph.compile()


def build_caption_graph(toolkit: NvidiaToolkit):
    async def transcribe_chunk(state: CaptionState) -> dict:
        return {"text": await toolkit.transcribe_whisper(state["pcm"], 16000)}

    graph = StateGraph(CaptionState)
    graph.add_node(transcribe_chunk)
    graph.add_edge(START, "transcribe_chunk")
    graph.add_edge("transcribe_chunk", END)
    return graph.compile()


def build_speech_graph(toolkit: NvidiaToolkit):
    async def synthesize(state: SpeechState) -> dict:
        return {"audio_b64": await toolkit.synthesize_magpie_tts(state["text"])}

    graph = StateGraph(SpeechState)
    graph.add_node(synthesize)
    graph.add_edge(START, "synthesize")
    graph.add_edge("synthesize", END)
    return graph.compile()
