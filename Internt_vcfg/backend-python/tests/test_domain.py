import asyncio
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

from app.interview_context import context, difficulty, domain, fallback
from app.main import toolkit, process_turn
from app.models import RecruiterProfile, CandidateProfile, TurnProcessRequest, ScoreBreakdown


def test_profession_and_difficulty():
    applicant = CandidateProfile(full_name="Alex", years_experience=4)
    for title, expected in [("CA","audit"), ("Software Developer","software"), ("Nurse","nurse")]:
        role = RecruiterProfile(role_title=title, seniority="Junior")
        assert expected in domain(role).lower()
        assert expected in fallback(role,applicant,"TECHNICAL","Describe a decision.","judgment","applied",0).lower()
        assert difficulty(role,applicant,[]) == "foundational"
        assert difficulty(role,applicant,[90,95]) == "advanced"
        assert difficulty(role,applicant,[40,45]) == "foundational"


def test_model_receives_all_exchanges_and_evidence(monkeypatch):
    response = SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='{"spoken_reply":"Which invoice would you verify?"}'))])
    create = AsyncMock(return_value=response)
    monkeypatch.setattr(toolkit, "_client", SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create))))
    history = [dict(role=who,content=str(i)+who) for i in range(5) for who in ("assistant","user")]
    role = RecruiterProfile(role_title="CA", extra_context={"job":{"description":"Prepare audit reports"}})
    applicant = CandidateProfile(full_name="Sam",extra_context={"resume":{"work_experience":[{"title":"Trainee"}]},"missing_skills":["tax"],"matched_skills":["audit"]})
    result = asyncio.run(toolkit.generate_human_reply(role,applicant,"TECHNICAL","ok","Audit","Review evidence",history,level="advanced"))
    assert result[0].startswith("Which")
    messages = create.await_args.kwargs["messages"]
    assert messages[1:-1] == history
    data = json.loads(messages[-1]["content"])
    assert data["profile"] == json.loads(context(role,applicant))
    assert data["profile"]["ats_not_found"] == ["tax"]
    assert data["difficulty"] == "advanced"


def test_multiple_follow_ups_end_at_cap(monkeypatch):
    monkeypatch.setattr(toolkit,"_client",None)
    monkeypatch.setattr(toolkit,"api_key","")
    monkeypatch.setattr(toolkit,"decide_next_step", AsyncMock(return_value=("follow_up","gap")))
    score=ScoreBreakdown(answer_equate_score=90,rubric_score=90,combined_score=90,evaluator_feedback="OK",evaluator_model="test")
    monkeypatch.setattr(toolkit,"score_answer_equate", AsyncMock(return_value=score))
    for count in range(3):
        req=TurnProcessRequest(session_id="s",turn_index=count+1,interview_stage="FOLLOW_UP" if count else "TECHNICAL",current_question="Check the balance?",transcript_override="A reply",candidate={"full_name":"Sam"},recruiter={"role_title":"CA"},follow_up_count=count,include_audio=False)
        result=asyncio.run(process_turn(req))
        assert result.next_stage == ("FOLLOW_UP" if count<2 else "CANDIDATE_QA")
        assert result.next_follow_up_count == (count+1 if count<2 else 0)


def test_decision_8b_router(monkeypatch):
    import httpx
    monkeypatch.setattr(toolkit, "api_key", "nvapi-test-key")
    monkeypatch.setattr(toolkit, "decision_model", "nvidia/nemotron-3.5-decision-8b")
    long_answer = "We configured connection pooling with ten idle connections and monitored queue latency across peak load."

    class FakeResp:
        def __init__(self, noul):
            self.status_code = 200
            self._noul = noul
        def json(self):
            return {"answers": {"needs_follow_up": {"noul": self._noul, "probabilities": {"yes": self._noul, "no": 1 - self._noul}}}}

    class FakeClient:
        def __init__(self, noul):
            self._noul = noul
        async def __aenter__(self):
            return self
        async def __aexit__(self, *args):
            return False
        async def post(self, url, **kwargs):
            assert url.endswith("/systemone")
            assert kwargs["json"]["model"] == "nvidia/nemotron-3.5-decision-8b"
            return FakeResp(self._noul)

    monkeypatch.setattr(httpx, "AsyncClient", lambda **kw: FakeClient(0.92))
    action, reason = asyncio.run(toolkit.decide_next_step("TECHNICAL", "Explain pooling", long_answer, 0, 2))
    assert action == "follow_up" and reason.startswith("decision-8b:")

    monkeypatch.setattr(httpx, "AsyncClient", lambda **kw: FakeClient(0.18))
    action2, reason2 = asyncio.run(toolkit.decide_next_step("TECHNICAL", "Explain pooling", long_answer, 0, 2))
    assert action2 == "advance" and reason2.startswith("decision-8b:")
