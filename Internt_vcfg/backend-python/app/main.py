import asyncio
import base64
import os
import time
from pathlib import Path
from typing import List

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

def _load_dotenv() -> None:
    for candidate in (Path(".env"), Path("../.env")):
        if candidate.is_file():
            for line in candidate.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())
            break

_load_dotenv()

from .analyzers import analyze_cheating, analyze_confidence, review_attention
from .models import (
    CandidateProfile,
    PlanInterviewRequest,
    PlanInterviewResponse,
    RecruiterProfile,
    TurnProcessRequest,
    TurnProcessResponse,
)
from .interview_context import RULES, context, difficulty
from .nvidia_clients import NvidiaToolkit

app = FastAPI(title="AI Interviewer Python Worker", version="1.0.0")
toolkit = NvidiaToolkit()


class TTSRequest(BaseModel):
    text: str


def _build_question_plan(recruiter: RecruiterProfile, candidate: CandidateProfile) -> List[dict]:
    """Merge recruiter rubric questions with candidate-specific skill probes."""
    plan = []
    for rq in recruiter.rubric_questions:
        plan.append(
            {
                "topic": rq.topic,
                "prompt": rq.question_prompt,
                "expected_concepts": rq.expected_concepts,
                "reference_answer": rq.reference_answer,
            }
        )

    # Fill remaining slots up to max_questions by intersecting required & claimed skills
    overlap = [s for s in recruiter.required_skills if s.lower() in {c.lower() for c in candidate.claimed_skills}]
    for skill in overlap:
        if len(plan) >= recruiter.max_questions:
            break
        if any(skill.lower() in p["topic"].lower() for p in plan):
            continue
        plan.append(
            {
                "topic": skill,
                "prompt": f"Can you describe a practical {recruiter.role_title} task involving {skill} and how you verified the outcome?",
                "expected_concepts": [skill, "decision", "evidence", "outcome"],
                "reference_answer": f"Explain the task, decisions, evidence and measurable results using {skill}.",
            }
        )

    if not plan:
        plan.append(
            {
                "topic": "Core Experience",
                "prompt": f"Tell me about a project or responsibility relevant to {recruiter.role_title}.",
                "expected_concepts": recruiter.required_skills[:4] or ["evidence", "ownership", "impact"],
                "reference_answer": "Structured walkthrough covering problem, design choices, and measurable results.",
            }
        )
    return plan[: max(1, recruiter.max_questions)]


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "nvidia_api_configured": toolkit.has_api_key,
        "fast_model": toolkit.fast_model,
        "scorer_model": toolkit.scorer_model,
        "embed_model": toolkit.embed_model,
    }


@app.post("/ai/plan-interview", response_model=PlanInterviewResponse)
async def plan_interview(req: PlanInterviewRequest):
    plan = _build_question_plan(req.recruiter, req.candidate)
    first_name = req.candidate.full_name.split()[0] if req.candidate.full_name else "there"

    # Stage 1: Warm Human Intro & Icebreaker (not a cold technical interrogation!)
    opening = (f"Welcome, {first_name}. We're discussing the {req.recruiter.role_title} role. "
               "Could you introduce yourself and describe a relevant responsibility or project?")
    model_used = "template-human-intro"

    if toolkit._client:
        for model in (toolkit.tiny_model, toolkit.fast_model):
            try:
                resp = await asyncio.wait_for(
                    toolkit._client.chat.completions.create(
                        model=model,
                        messages=[
                            {
                                "role": "system",
                                "content": RULES + "Greet the candidate by first name and ask one introductory question about a relevant project or responsibility if available. Under 45 words.",
                            },
                            {"role": "user", "content": context(req.recruiter, req.candidate),
                            },
                        ],
                        temperature=0.7,
                        max_tokens=110,
                    ),
                    timeout=6.0,
                )
                generated = (resp.choices[0].message.content or "").strip()
                if generated:
                    opening = generated
                    model_used = model
                    break
            except Exception as exc:
                print(f"[Plan opening {model} fallback] {exc}")

    audio_b64 = await toolkit.synthesize_magpie_tts(opening) if req.include_audio else None
    return PlanInterviewResponse(
        opening_text=opening,
        opening_audio_b64=audio_b64,
        planned_topics=[p["topic"] for p in plan],
        model_used=model_used,
    )


@app.post("/ai/process-turn", response_model=TurnProcessResponse)
async def process_turn(req: TurnProcessRequest):
    t0 = time.perf_counter()

    raw_pcm = b""
    if req.audio_b64:
        try:
            raw_pcm = base64.b64decode(req.audio_b64)
        except Exception:
            raw_pcm = b""

    # 1. Seat 1: Background voice/noise removal
    cleaned_pcm, noise_removed, secondary_voice = await toolkit.remove_background_voice(
        raw_pcm, req.audio_sample_rate
    )

    # 2. Seat 2: Whisper ASR (Groq whisper-large-v3)
    transcript = (req.transcript_override or "").strip()
    used_whisper = False
    if not transcript and cleaned_pcm:
        transcript = await toolkit.transcribe_whisper(cleaned_pcm, req.audio_sample_rate)
        used_whisper = bool(transcript)
    if not transcript:
        transcript = "(No speech detected)"

    # 3. Confidence + Cheating/AI-reading analysis (CPU-fast, <5ms)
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

    # 4. Seat 3: Decision-8B Micro-Router + 4-Stage State Machine
    plan = _build_question_plan(req.recruiter, req.candidate)
    stage = req.interview_stage or "INTRO"
    topic_idx = req.topic_index
    follow_up_count = req.follow_up_count

    action, _ = await toolkit.decide_next_step(stage, req.current_question, transcript, follow_up_count, req.max_follow_ups)

    should_end = False
    if stage == "INTRO":
        next_stage = "TECHNICAL"
        reply_stage = "INTRO_DONE"
        next_topic_idx = 0
        next_follow_up = 0
    elif stage == "CANDIDATE_QA":
        next_stage = "WRAP_UP"
        reply_stage = "WRAP_UP"
        next_topic_idx = topic_idx
        next_follow_up = 0
        should_end = True
    elif action == "follow_up" and follow_up_count < req.max_follow_ups:
        next_stage = "FOLLOW_UP"
        reply_stage = "FOLLOW_UP"
        next_topic_idx = topic_idx
        next_follow_up = follow_up_count + 1
    else:
        next_topic_idx = topic_idx + 1
        next_follow_up = 0
        if next_topic_idx >= len(plan):
            next_stage = "CANDIDATE_QA"
            reply_stage = "CANDIDATE_QA"
        else:
            next_stage = "TECHNICAL"
            reply_stage = "TECHNICAL"

    if next_stage in ("CANDIDATE_QA", "WRAP_UP"):
        next_item = {"topic": "Candidate Q&A" if next_stage == "CANDIDATE_QA" else "Wrap-up", "prompt": ""}
    else:
        safe_idx = min(max(0, next_topic_idx), len(plan) - 1)
        next_item = plan[safe_idx]

    # 5. Seats 4, 5, 6, 7, 8 in parallel!
    if stage in ("INTRO", "CANDIDATE_QA"):
        # Don't penalize technical score on warm intro / candidate Q&A
        score_task = asyncio.sleep(0, result=None)
        rerank_task = asyncio.sleep(0, result=(0.0, False))
    else:
        score_task = toolkit.score_answer_equate(
            transcript=transcript,
            question=req.current_question,
            expected_concepts=req.expected_concepts,
            reference_answer=req.reference_answer,
            recruiter=req.recruiter,
        )
        rerank_task = toolkit.rerank_answer(req.current_question, transcript, req.expected_concepts)

    safety_task = toolkit.check_safety(transcript)
    score, (rerank_val, rerank_ok), safety_flags = await asyncio.gather(
        score_task, rerank_task, safety_task
    )

    if score is None:
        from .models import ScoreBreakdown
        score = ScoreBreakdown(
            answer_equate_score=100.0,
            rerank_score=100.0,
            rubric_score=100.0,
            combined_score=100.0,
            matched_concepts=[],
            missing_concepts=[],
            evaluator_feedback="Conversational stage (not graded on technical rubric).",
            evaluator_model="conversational-baseline",
        )
    elif rerank_ok:
        score.rerank_score = rerank_val
        score.combined_score = round(0.35 * score.answer_equate_score + 0.20 * rerank_val + 0.45 * score.rubric_score, 1)

    scores = list(req.graded_scores)
    if stage in ("TECHNICAL", "FOLLOW_UP"):
        scores.append(score.combined_score)
    next_ai_text, fast_model, ai_thinking = await toolkit.generate_human_reply(
        recruiter=req.recruiter, candidate=req.candidate, stage=reply_stage,
        last_answer=transcript, next_topic=next_item["topic"],
        next_prompt_seed=next_item["prompt"], history=req.conversation_history,
        level=difficulty(req.recruiter, req.candidate, scores),
        probe=follow_up_count, current_question=req.current_question,
    )

    bench_used = ["1:BNR/Gate"]
    if used_whisper:
        bench_used.append("2:Groq-Whisper-v3")
    bench_used.extend([f"3:{toolkit.decision_model.split('/')[-1] or 'Decision-8B'}", f"4:{fast_model.split('/')[-1]}"])
    if stage not in ("INTRO", "CANDIDATE_QA"):
        bench_used.append("5:Embed-1B")
        if rerank_ok:
            bench_used.append("6:Rerank-1B")
        bench_used.append(f"7:{score.evaluator_model.split('/')[-1]}")
    bench_used.append("8:Safety+Proctor")

    # 6. Synthesize human-level TTS via Magpie (optional if NVCF configured)
    next_audio_b64 = await toolkit.synthesize_magpie_tts(next_ai_text) if req.include_audio else None
    latency_ms = int((time.perf_counter() - t0) * 1000)

    return TurnProcessResponse(
        cleaned_transcript=transcript,
        noise_removed=noise_removed,
        confidence=confidence,
        cheating=cheating,
        score=score,
        next_ai_text=next_ai_text,
        next_ai_audio_b64=next_audio_b64,
        next_question_topic=next_item["topic"],
        next_stage=next_stage,
        next_topic_index=next_topic_idx,
        next_follow_up_count=next_follow_up,
        should_end_interview=should_end,
        fast_llm_model=fast_model,
        ai_thinking=ai_thinking,
        bench_models_used=bench_used,
        safety_flags=safety_flags,
        latency_ms=latency_ms,
    )


@app.post("/ai/tts")
async def synthesize_tts(req: TTSRequest):
    audio_b64 = await toolkit.synthesize_magpie_tts(req.text)
    return {"audio_b64": audio_b64, "engine": "magpie-tts" if audio_b64 else "browser-fallback"}


class SpeechChunk(BaseModel):
    audio_b64: str


@app.post("/ai/transcribe")
async def transcribe_chunk(req: SpeechChunk):
    """Draft captions only. A complete answer is scored through process-turn."""
    if len(req.audio_b64) > 256000:
        raise HTTPException(413, "Maximum chunk duration is six seconds")
    try:
        pcm = base64.b64decode(req.audio_b64, validate=True)
    except ValueError:
        raise HTTPException(400, "Invalid audio")
    if not pcm or len(pcm) % 2:
        raise HTTPException(400, "Expected PCM16")
    text = await toolkit.transcribe_whisper(pcm, 16000)
    return {"text": text}
