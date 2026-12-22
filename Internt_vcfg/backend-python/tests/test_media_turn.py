import base64
import asyncio
from unittest.mock import AsyncMock

from app import main
from app.models import TurnProcessRequest


def test_voice_and_camera_turn(monkeypatch):
    monkeypatch.setattr(main.toolkit, "_client", None)
    monkeypatch.setattr(main.toolkit, "api_key", "")
    speech = AsyncMock(return_value="I built a local API.")
    monkeypatch.setattr(main.toolkit, "transcribe_whisper", speech)
    tts = AsyncMock()
    monkeypatch.setattr(main.toolkit, "synthesize_magpie_tts", tts)
    request = TurnProcessRequest(
        session_id="test", turn_index=0, current_question="Introduce yourself",
        candidate={"full_name": "Alex", "years_experience": None},
        recruiter={"role_title": "Engineer"},
        audio_b64=base64.b64encode(bytes(32000)).decode(),
        telemetry=[{"timestamp_ms": 1000, "faces_detected": 2}],
        include_audio=False,
    )
    reply = asyncio.run(main.process_turn(request))
    speech.assert_awaited_once()
    tts.assert_not_called()
    assert reply.cleaned_transcript == "I built a local API."
    assert reply.cheating.multi_face_events == 1
    assert reply.next_stage == "TECHNICAL"
