import base64
from unittest.mock import AsyncMock

from fastapi.testclient import TestClient
from app import main


def test_caption_is_separate_from_scoring(monkeypatch):
    client = TestClient(main.app)
    stt = AsyncMock(return_value="A short answer")
    score = AsyncMock()
    monkeypatch.setattr(main.toolkit, "transcribe_whisper", stt)
    monkeypatch.setattr(main.toolkit, "score_answer_equate", score)
    pcm = bytes(96000)
    response = client.post("/ai/transcribe", json={"audio_b64": base64.b64encode(pcm).decode()})
    assert response.json() == {"text": "A short answer"}
    stt.assert_awaited_once_with(pcm, 16000)
    score.assert_not_called()
    for audio, code in [("!", 400), ("YQ==", 400), ("A" * 256004, 413)]:
        assert client.post("/ai/transcribe", json={"audio_b64": audio}).status_code == code


def test_browser_fallback(monkeypatch):
    monkeypatch.setattr(main.toolkit, "synthesize_magpie_tts", AsyncMock(return_value=None))
    response = TestClient(main.app).post("/ai/tts", json={"text": "Hello"})
    assert response.json()["engine"] == "browser-fallback"
