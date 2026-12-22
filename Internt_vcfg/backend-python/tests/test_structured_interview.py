import asyncio
from unittest.mock import AsyncMock

import pytest

from app import main
from app.interview_plan import build_plan
from app.models import PlanInterviewRequest, RecruiterProfile, ScoreBreakdown, TurnProcessRequest


INTERN = RecruiterProfile(
    role_title="AI Intern M", seniority="Intern", max_questions=2,
    extra_context={"job": {"description": "Evaluate models and inspect training data.", "work_mode": "Hybrid", "location": "Remote"}},
    rubric_questions=[
        {"id": "q1", "topic": "Technical", "question_prompt": "Describe a project"},
        {"id": "q2", "topic": "Creative thinking", "question_prompt": "walk me through your creative thinking"},
    ],
)


@pytest.fixture
def evaluator(monkeypatch):
    score = AsyncMock(return_value=ScoreBreakdown(
        answer_equate_score=80, rubric_score=80, combined_score=80,
        evaluator_feedback="Evidence provided.", evaluator_model="fixture",
    ))
    monkeypatch.setattr(main.toolkit, "score_answer_equate", score)
    monkeypatch.setattr(main.toolkit, "rerank_answer", AsyncMock(return_value=(0, False)))
    monkeypatch.setattr(main.toolkit, "check_safety", AsyncMock(return_value=[]))
    return score


def turn(answer, role=INTERN, stage="TECHNICAL", index=0, question=None, **kwargs):
    request = TurnProcessRequest(
        session_id="fixture", turn_index=1, recruiter=role, candidate={"full_name": "Sam"},
        interview_stage=stage, topic_index=index, current_question=question or build_plan(role)[0].prompt,
        transcript_override=answer, include_audio=False, **kwargs,
    )
    return asyncio.run(main.process_turn(request))


def test_intern_reproduction_and_cross_role_level():
    first, second = build_plan(INTERN)
    assert "rare examples" in first.prompt
    assert "training data" in second.prompt
    assert "coursework" in second.prompt
    assert "creative thinking" not in second.prompt
    assert "held-out comparison" in first.evidence

    audit = RecruiterProfile(role_title="Senior Auditor", seniority="Senior",
                             extra_context={"job": {"responsibilities": ["Perform inventory audits"]}})
    backend = RecruiterProfile(role_title="Backend Engineer", seniority="Junior", required_skills=["API design"])
    assert "ledger" in build_plan(audit)[0].prompt
    assert "trade-off you would own" in build_plan(audit)[0].prompt
    assert "API endpoint" in build_plan(backend)[0].prompt
    assert "hypothetical" in build_plan(backend)[0].prompt
    analyst = RecruiterProfile(role_title="BI Analyst", extra_context={
        "job": {"description": "Analyze customer retention using recorded subscription events."},
    })
    assert "customer retention" in build_plan(analyst)[0].prompt


def test_comparable_cores_ignore_cv_and_past_scores(evaluator):
    responses = []
    for name, skills, scores in [("Alex", ["PyTorch"], [100]), ("Sam", [], [20])]:
        req = TurnProcessRequest(
            recruiter=INTERN, candidate={"full_name": name, "claimed_skills": skills},
            session_id=name, turn_index=0, interview_stage="INTRO", graded_scores=scores,
            current_question="Introduce yourself.", transcript_override="I am a student.", include_audio=False,
        )
        responses.append(asyncio.run(main.process_turn(req)))
    assert responses[0].next_ai_text == responses[1].next_ai_text
    assert responses[0].next_topic_index == responses[1].next_topic_index == 0
    evaluator.assert_not_awaited()


def test_probe_uses_corrected_core_and_same_rubric_then_advances(evaluator):
    reviewed = "I used a held-out comparison to check errors on rare examples."
    core = build_plan(INTERN)[0]
    result = turn(reviewed, max_follow_ups=3)
    assert result.cleaned_transcript == reviewed
    assert result.next_stage == "FOLLOW_UP"
    assert result.next_topic_index == 0 and result.next_follow_up_count == 1
    assert "held-out comparison" in result.next_ai_text
    assert evaluator.await_args.kwargs["expected_concepts"] == list(core.evidence)

    repeat = turn("Could you repeat the question?", stage="FOLLOW_UP", question=result.next_ai_text, follow_up_count=1)
    assert repeat.assessment_status == "clarification"
    assert repeat.next_stage == "FOLLOW_UP" and repeat.next_follow_up_count == 1
    assert result.next_ai_text in repeat.next_ai_text
    assert evaluator.await_count == 1
    history = [{"role":"assistant", "content":core.prompt}, {"role":"user", "content":reviewed},
               {"role":"assistant", "content":result.next_ai_text}, {"role":"user", "content":"Could you repeat the question?"}]
    follow = turn("I checked the false-negative rate for the rare group on the test split.",
                  stage="FOLLOW_UP", question=repeat.next_ai_text, conversation_history=history,
                  follow_up_count=1, max_follow_ups=3)
    assert follow.next_stage == "TECHNICAL" and follow.next_topic_index == 1
    evidence = evaluator.await_args.kwargs["transcript"]
    assert reviewed in evidence and "false-negative rate" in evidence
    assert "Could you repeat" not in evidence
    assert evaluator.await_args.kwargs["expected_concepts"] == list(core.evidence)


def test_short_clear_unrelated_and_absent_evidence(evaluator):
    short = turn("Use recall.")
    assert short.assessment_status == "scored" and short.next_stage == "TECHNICAL"
    unrelated = turn("I chose the train station downtown because it was nearby.")
    assert unrelated.next_stage == "TECHNICAL"
    unclear = turn("I would use [inaudible] to decide.")
    skipped = turn("I don't know.")
    assert unclear.assessment_status == skipped.assessment_status == "transcript_review"
    assert evaluator.await_count == 2


def test_intro_project_gets_one_ungraded_walkthrough(evaluator):
    first = turn("I have built this AI project and a Leave Management project.", stage="INTRO")
    assert first.next_stage == "INTRO" and first.assessment_status == "project_context"
    assert "built yourself" in first.next_ai_text and "difficult" in first.next_ai_text
    second = turn("I built the project using Python.", stage="INTRO", question=first.next_ai_text)
    assert second.next_stage == "TECHNICAL" and second.next_topic_index == 0
    evaluator.assert_not_awaited()


def test_prior_answer_used_only_for_an_explicit_role_relevant_reference(evaluator):
    answer = "I would use the same approach."
    earlier = "I used a held-out comparison to check errors on rare examples."
    for history, expected in [
        ([{"role": "user", "content": earlier}], "FOLLOW_UP"),
        ([{"role": "assistant", "content": earlier}], "TECHNICAL"),
        ([{"role": "user", "content": "I built a bicycle with my brother."}], "TECHNICAL"),
        ([], "TECHNICAL"),
    ]:
        result = turn(answer, conversation_history=history)
        assert result.next_stage == expected
        assert ("held-out comparison" in result.next_ai_text) == (expected == "FOLLOW_UP")
        assert evaluator.await_args.kwargs["transcript"] == answer


def test_generic_seed_keeps_approved_objective_and_private_criteria():
    role = RecruiterProfile(role_title="Auditor", required_skills=["Reconciliation"], rubric_questions=[{
        "id":"one", "topic":"Audit judgment", "question_prompt":"Describe a project",
        "expected_concepts":["cut-off evidence"], "reference_answer":"internal example",
    }])
    item, = build_plan(role)
    assert item.topic == "Audit judgment" and item.evidence == ("cut-off evidence",)
    assert item.reference == "internal example" and "Reconciliation" in item.prompt
    assert "cut-off evidence" not in item.prompt and item.reference not in item.prompt


def test_resume_suggestion_uses_only_supplied_role_relevant_labels():
    role = RecruiterProfile(role_title="Auditor", required_skills=["Reconciliation"])
    for profile, wanted in [
        ({"projects":["Bicycle tracker"], "claimed_skills":["Reconciliation"]}, "skill “Reconciliation”"),
        ({"projects":["Bicycle tracker"], "extra_context":{"matched_skills":["Reconciliation"]}}, None),
        ({}, None),
    ]:
        req = PlanInterviewRequest(session_id="test", recruiter=role, candidate={"full_name":"Sam", **profile}, include_audio=False)
        opening = asyncio.run(main.plan_interview(req)).opening_text
        assert "Bicycle tracker" not in opening
        if wanted:
            assert wanted in opening
        else:
            assert "résumé lists" not in opening


def test_weak_posting_transparent_and_qa_stays_ungraded(evaluator):
    role = RecruiterProfile(role_title="AI Intern M", seniority="Intern", max_questions=1)
    req = PlanInterviewRequest(session_id="weak", recruiter=role, candidate={"full_name": "Sam"}, include_audio=False)
    opening = asyncio.run(main.plan_interview(req))
    assert "role details are limited" in opening.opening_text
    result = turn("I'd start by checking the goal.", role)
    assert result.assessment_status == "role_review" and result.next_stage == "CANDIDATE_QA"
    qa = turn("Is it hybrid?", stage="CANDIDATE_QA", index=2)
    assert "Hybrid" in qa.next_ai_text and qa.next_stage == "CANDIDATE_QA"
    unknown = turn("What is the salary and hybrid policy?", stage="CANDIDATE_QA", index=2)
    assert "hiring team can follow up" in unknown.next_ai_text
    location = turn("Where is the office?", stage="CANDIDATE_QA", index=2)
    assert "hiring team can follow up" in location.next_ai_text
    done = turn("done", stage="CANDIDATE_QA", index=2)
    assert done.should_end_interview and done.next_stage == "WRAP_UP"
    evaluator.assert_not_awaited()
