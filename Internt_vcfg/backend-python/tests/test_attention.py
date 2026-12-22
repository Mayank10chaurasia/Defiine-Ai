from app.analyzers import review_attention
from app.models import TelemetrySample


def sequence(*runs):
    samples = []
    for count, attrs in runs:
        for _ in range(count):
            fields = dict(calibrated=True, timestamp_ms=200 * len(samples))
            fields.update(attrs)
            samples.append(TelemetrySample(**fields))
    return samples


DOWN = dict(gaze_y=.26, head_down=.1)
SIDE = dict(gaze_x=-.19, head_side=-.17)


def test_normal_movements_are_not_flagged():
    for attrs in [dict(gaze_y=.35), dict(head_down=.16), dict(gaze_x=.4),
                  dict(faces_detected=0), dict(**DOWN, calibrated=False),
                  dict(**SIDE, tab_hidden=True), dict(gaze_x=.2, head_side=-.2)]:
        assert not review_attention(sequence((65, attrs))).flags
    assert not review_attention(sequence((20, DOWN), (20, {}), (12, SIDE))).flags


def test_uncertain_tracking_and_disconnected_frames():
    assert not review_attention(sequence((40, DOWN), (40, dict(calibrated=False)))).flags
    samples = sequence((40, DOWN))
    for t in samples[20:]:
        t.timestamp_ms += 5000
    assert not review_attention(samples).flags
    assert not review_attention(sequence((14, DOWN), (1, {}), (14, DOWN), (1, {}), (14, DOWN))).flags


def test_sustained_and_repeated_shifts_only_trigger_review():
    for samples in [sequence((36, DOWN)), sequence((16, SIDE), (8, {}), (16, DOWN), (8, {}), (16, SIDE))]:
        result = review_attention(samples)
        assert len(result.flags) == 1 and "Cause unknown" in result.flags[0]
        assert result.risk_level == "NOT_ASSESSED" and result.risk_score == 0


def test_multiple_faces_require_persistence():
    assert not review_attention(sequence((2, dict(faces_detected=2)))).flags
    assert review_attention(sequence((25, dict(faces_detected=2)))).flags
