import numpy as np

from app.analyzers import (
    analyze_cheating,
    analyze_confidence,
    compute_lexical_equate_fallback,
    cosine_similarity,
)
from app.models import TelemetrySample


def test_cosine_similarity_bounds():
    assert round(cosine_similarity([1.0, 0.0], [1.0, 0.0]), 4) == 1.0
    assert round(cosine_similarity([1.0, 0.0], [0.0, 1.0]), 4) == 0.0
    assert cosine_similarity([0.0, 0.0], [1.0, 1.0]) == 0.0


def test_lexical_equate_concept_matching():
    score, matched, missing = compute_lexical_equate_fallback(
        transcript="We use Redis caching with TTL invalidation and consistent hashing across shards.",
        expected_concepts=["Redis caching", "TTL invalidation", "database sharding", "rate limiting"],
    )
    assert score >= 50.0
    assert "Redis caching" in matched
    assert "rate limiting" in missing


def test_confidence_detects_hedging_and_fillers():
    confident = analyze_confidence(
        transcript="We partitioned the Kafka topics by tenant ID and reduced p99 latency from 420ms to 38ms.",
        duration_sec=5.0,
    )
    hesitant = analyze_confidence(
        transcript="Um, I think maybe we like sort of used Kafka, uh, I guess probably for queues, not sure.",
        duration_sec=5.0,
    )
    assert confident.overall_confidence > hesitant.overall_confidence
    assert hesitant.filler_count >= 3
    assert hesitant.hedge_count >= 3


def test_confidence_with_pcm_audio():
    sr = 16000
    t = np.linspace(0, 1.5, int(sr * 1.5), endpoint=False)
    tone = (0.25 * np.sin(2 * np.pi * 220 * t) * 32767).astype(np.int16).tobytes()
    res = analyze_confidence(
        transcript="Yes, I designed the distributed lock service using etcd leases.",
        pcm_bytes=tone,
        sample_rate=sr,
    )
    assert res.acoustic_stability > 60.0
    assert res.overall_confidence > 60.0


def test_cheating_detects_ai_reading_pattern():
    # Simulate left-to-right eye reading sweeps + delayed start + textbook phrasing + tab switch
    telemetry = [
        TelemetrySample(timestamp_ms=100, gaze_x=-0.30, looking_at_screen=True, tab_hidden=True),
        TelemetrySample(timestamp_ms=250, gaze_x=-0.10, looking_at_screen=True),
        TelemetrySample(timestamp_ms=400, gaze_x=0.10, looking_at_screen=True),
        TelemetrySample(timestamp_ms=550, gaze_x=0.30, looking_at_screen=True),
        TelemetrySample(timestamp_ms=700, gaze_x=-0.28, looking_at_screen=True),
        TelemetrySample(timestamp_ms=850, gaze_x=-0.08, looking_at_screen=True),
        TelemetrySample(timestamp_ms=1000, gaze_x=0.12, looking_at_screen=True),
        TelemetrySample(timestamp_ms=1150, gaze_x=0.32, looking_at_screen=True),
        TelemetrySample(timestamp_ms=1300, gaze_x=-0.25, looking_at_screen=False, head_yaw=30.0),
    ]
    transcript = (
        "Firstly, microservices architecture provides independent scalability and fault isolation. "
        "Secondly, asynchronous event-driven communication decouples producers and consumers. "
        "Furthermore, circuit breakers prevent cascading failures across distributed infrastructure."
    )
    cheating = analyze_cheating(
        telemetry=telemetry,
        transcript=transcript,
        response_latency_ms=3200,
        filler_count=0,
        secondary_voice_detected=False,
    )
    assert cheating.reading_saccades_detected >= 2
    assert cheating.ai_reading_probability >= 50.0
    assert cheating.risk_level in ("MEDIUM", "HIGH")
    assert cheating.tab_switches == 1
