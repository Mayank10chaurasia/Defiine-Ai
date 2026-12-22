import asyncio

from app import main
from app.models import ScoreBreakdown, TurnProcessRequest


def test_turn_waits_for_all_parallel_evaluators(monkeypatch):
    score = ScoreBreakdown(
        answer_equate_score=80, rubric_score=90, combined_score=85,
        evaluator_feedback="Evidence provided.", evaluator_model="stub",
    )

    async def run():
        started = set()
        all_started = asyncio.Event()

        def evaluator(name, result):
            async def call(*args, **kwargs):
                started.add(name)
                if len(started) == 3:
                    all_started.set()
                await all_started.wait()
                return result
            return call

        monkeypatch.setattr(main.toolkit, "score_answer_equate", evaluator("score", score))
        monkeypatch.setattr(main.toolkit, "rerank_answer", evaluator("rerank", (60, True)))
        monkeypatch.setattr(main.toolkit, "check_safety", evaluator("safety", ["review"]))
        request = TurnProcessRequest(
            session_id="graph-test", turn_index=1, interview_stage="TECHNICAL",
            current_question="How did you verify the result?",
            transcript_override="I compared the new results against the baseline.",
            candidate={"full_name": "Test Candidate"},
            recruiter={"role_title": "Engineer", "rubric_questions": [{
                "id": "q1", "topic": "verification", "question_prompt": "How did you verify the result?",
            }]},
            include_audio=False,
        )
        return await asyncio.wait_for(main.process_turn(request), timeout=5)

    result = asyncio.run(run())
    assert result.score.combined_score == 80.5
    assert result.score.rerank_score == 60
    assert result.safety_flags == ["review"]
    assert score.combined_score == 85
