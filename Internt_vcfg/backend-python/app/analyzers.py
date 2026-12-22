import math
import re
from typing import List, Sequence, Tuple
import numpy as np

from .models import CheatingBreakdown, ConfidenceBreakdown, TelemetrySample

FILLER_PATTERNS = re.compile(
    r"\b(um+|uh+|er+|ah+|like|you know|sort of|kind of|basically|literally)\b",
    re.IGNORECASE,
)
HEDGE_PATTERNS = re.compile(
    r"\b(maybe|i think|i guess|probably|perhaps|not sure|might be|could be)\b",
    re.IGNORECASE,
)
TEXTBOOK_MARKERS = re.compile(
    r"\b(firstly|secondly|thirdly|furthermore|moreover|in conclusion|additionally|consequently|specifically)\b",
    re.IGNORECASE,
)


def cosine_similarity(a: Sequence[float], b: Sequence[float]) -> float:
    """Compute cosine similarity in [-1, 1] safely."""
    va = np.asarray(a, dtype=np.float32)
    vb = np.asarray(b, dtype=np.float32)
    denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
    if denom == 0.0:
        return 0.0
    return float(np.dot(va, vb) / denom)


def compute_lexical_equate_fallback(
    transcript: str,
    expected_concepts: List[str],
    reference_answer: str = "",
) -> Tuple[float, List[str], List[str]]:
    """Deterministic concept-overlap fallback when embedding API is unavailable."""
    lower = transcript.lower()
    matched: List[str] = []
    missing: List[str] = []
    for concept in expected_concepts:
        tokens = [t for t in re.findall(r"[a-z0-9]+", concept.lower()) if len(t) > 2]
        if not tokens:
            continue
        hits = sum(1 for t in tokens if t in lower)
        if hits >= max(1, math.ceil(len(tokens) * 0.5)):
            matched.append(concept)
        else:
            missing.append(concept)

    if expected_concepts:
        concept_score = (len(matched) / len(expected_concepts)) * 100.0
    elif reference_answer:
        ref_words = set(re.findall(r"[a-z0-9]{4,}", reference_answer.lower()))
        ans_words = set(re.findall(r"[a-z0-9]{4,}", lower))
        concept_score = (len(ref_words & ans_words) / max(1, len(ref_words))) * 100.0
    else:
        word_count = len(re.findall(r"\w+", lower))
        concept_score = min(85.0, word_count * 2.2)

    return round(min(100.0, max(0.0, concept_score)), 1), matched, missing


def analyze_confidence(
    transcript: str,
    pcm_bytes: bytes = b"",
    sample_rate: int = 16000,
    duration_sec: float = 0.0,
) -> ConfidenceBreakdown:
    """Fuse acoustic stability (RMS/pause dynamics) with linguistic confidence."""
    words = re.findall(r"\b\w+\b", transcript)
    word_count = len(words)

    filler_count = len(FILLER_PATTERNS.findall(transcript))
    hedge_count = len(HEDGE_PATTERNS.findall(transcript))

    pause_ratio = 0.18
    acoustic_stability = 76.0

    if pcm_bytes and len(pcm_bytes) >= 3200:
        samples = np.frombuffer(pcm_bytes, dtype=np.int16).astype(np.float32) / 32768.0
        if duration_sec <= 0.0:
            duration_sec = len(samples) / float(max(1, sample_rate))

        frame_size = max(1, int(sample_rate * 0.03))  # 30ms frames
        usable = (len(samples) // frame_size) * frame_size
        if usable > 0:
            frames = samples[:usable].reshape(-1, frame_size)
            rms = np.sqrt(np.mean(frames ** 2, axis=1))
            silent_frames = np.sum(rms < 0.015)
            pause_ratio = float(silent_frames / len(rms))

            active_rms = rms[rms >= 0.015]
            if len(active_rms) > 3:
                cv = float(np.std(active_rms) / (np.mean(active_rms) + 1e-6))
                # Moderate variation is natural; extreme tremor/dropouts reduce stability
                acoustic_stability = max(25.0, min(98.0, 92.0 - max(0.0, cv - 0.45) * 45.0))

    if duration_sec <= 0.0:
        duration_sec = max(2.0, word_count / 2.2)

    speaking_rate_wpm = (word_count / max(0.5, duration_sec)) * 60.0

    # Ideal conversational speaking rate: 115 - 165 WPM
    rate_penalty = 0.0
    if speaking_rate_wpm < 85:
        rate_penalty = min(20.0, (85 - speaking_rate_wpm) * 0.35)
    elif speaking_rate_wpm > 195:
        rate_penalty = min(15.0, (speaking_rate_wpm - 195) * 0.25)

    linguistic_score = 92.0 - (filler_count * 4.5) - (hedge_count * 5.0) - rate_penalty
    linguistic_score = max(15.0, min(98.0, linguistic_score))

    pause_penalty = max(0.0, (pause_ratio - 0.45) * 35.0)
    overall = max(10.0, min(99.0, 0.45 * acoustic_stability + 0.55 * linguistic_score - pause_penalty))

    if overall >= 78:
        tone_label = "Confident"
    elif overall >= 58:
        tone_label = "Steady"
    elif overall >= 40:
        tone_label = "Hesitant"
    else:
        tone_label = "Nervous"

    return ConfidenceBreakdown(
        overall_confidence=round(overall, 1),
        acoustic_stability=round(acoustic_stability, 1),
        speaking_rate_wpm=round(speaking_rate_wpm, 1),
        pause_ratio=round(pause_ratio, 3),
        filler_count=filler_count,
        hedge_count=hedge_count,
        tone_label=tone_label,
    )


def review_attention(samples: List[TelemetrySample]) -> CheatingBreakdown:
    """Describe sustained movement only. Never infer a device, intent or misconduct."""
    events = []
    start = previous = None
    direction = None
    valid = 0

    def finish():
        if direction and start is not None and previous is not None:
            duration = previous - start
            if duration >= 2000:
                events.append((direction, start, previous))

    for t in samples:
        now = t.timestamp_ms
        if previous is not None and (now <= previous or now - previous > 500):
            finish()
            direction = start = previous = None
        if not t.calibrated or t.faces_detected != 1 or t.tab_hidden:
            # Permit a short blink, but never bridge a lost face or background tab.
            if t.faces_detected != 1 or t.tab_hidden:
                finish()
                direction = start = previous = None
            continue
        valid += 1
        current = None
        if t.gaze_y >= 0.19 and t.head_down >= 0.065:
            current = "down"
        elif abs(t.gaze_x) >= 0.14 and abs(t.head_side) >= 0.13 and t.gaze_x * t.head_side > 0:
            current = "side A" if t.gaze_x > 0 else "side B"
        if current != direction:
            finish()
            direction, start = current, now
        previous = now
    finish()
    flags = []
    if samples and valid >= 0.7 * len(samples) and valid >= 25:
        # A momentary neutral reading should not split one glance into many.
        distinct = []
        for event in events:
            if distinct and event[1] - distinct[-1][2] < 1000 and event[0] == distinct[-1][0]:
                continue
            distinct.append(event)
        repeated = any(distinct[i+2][2] - distinct[i][1] <= 45000 for i in range(len(distinct)-2))
        sustained = [event for event in events if event[2]-event[1] >= 6000]
        considered = distinct if repeated else sustained
        if considered:
            down = sum(d == "down" for d, _, _ in considered)
            longest = max(end - begin for _, begin, end in considered) / 1000
            flags.append(
                f"Head and eye movement during voice response · {down} downward, "
                f"{len(considered)-down} sideways · longest {longest:.1f}s. "
                "Cause unknown. Verify independently before drawing conclusions."
            )
    multi_start = last_multi = None
    for t in samples:
        if t.faces_detected < 2 or t.tab_hidden:
            multi_start = last_multi = None
            continue
        if last_multi is None or not 0 < t.timestamp_ms - last_multi <= 500:
            multi_start = t.timestamp_ms
        last_multi = t.timestamp_ms
        if last_multi - multi_start >= 4000:
            flags.append("Multiple faces in view for at least 4 seconds. Context unknown.")
            break
    return CheatingBreakdown(
        risk_score=0, risk_level="NOT_ASSESSED", ai_reading_probability=0,
        gaze_off_screen_ratio=0, reading_saccades_detected=0,
        tab_switches=0, clipboard_pastes=0, multi_face_events=0,
        secondary_voice_detected=False, flags=flags,
    )


def _count_reading_saccades(telemetry: List[TelemetrySample]) -> int:
    """Detect left-to-right horizontal eye-scanning sweeps characteristic of reading text."""
    if len(telemetry) < 4:
        return 0
    saccades = 0
    left_to_right_run = 0
    for i in range(1, len(telemetry)):
        dx = telemetry[i].gaze_x - telemetry[i - 1].gaze_x
        if 0.03 <= dx <= 0.35:
            left_to_right_run += 1
        elif dx < -0.18 and left_to_right_run >= 2:
            # Carriage-return eye snap back to start of next line
            saccades += 1
            left_to_right_run = 0
        else:
            left_to_right_run = 0
    return saccades


def analyze_cheating(
    telemetry: List[TelemetrySample],
    transcript: str,
    response_latency_ms: int,
    filler_count: int,
    secondary_voice_detected: bool = False,
) -> CheatingBreakdown:
    """Fuse eye-tracking telemetry, tab/clipboard events, and AI-reading linguistic cues."""
    flags: List[str] = []
    total_samples = max(1, len(telemetry))

    off_screen_count = sum(
        1 for t in telemetry if (not t.looking_at_screen) or abs(t.head_yaw) > 22.0 or abs(t.gaze_y) > 0.45
    )
    gaze_off_screen_ratio = off_screen_count / total_samples if telemetry else 0.0
    reading_saccades = _count_reading_saccades(telemetry)
    tab_switches = sum(1 for t in telemetry if t.tab_hidden)
    clipboard_pastes = sum(1 for t in telemetry if t.clipboard_paste)
    multi_face_events = sum(1 for t in telemetry if t.faces_detected > 1)

    words = re.findall(r"\b\w+\b", transcript)
    word_count = len(words)
    textbook_hits = len(TEXTBOOK_MARKERS.findall(transcript))
    avg_word_len = (sum(len(w) for w in words) / word_count) if word_count > 0 else 4.5

    # AI-reading probability combines: delayed start + zero fillers + reading saccades + textbook phrasing
    ai_reading_prob = 0.0
    if response_latency_ms > 2300 and word_count >= 20:
        ai_reading_prob += 22.0
        flags.append(f"Delayed start ({response_latency_ms}ms) before fluent response")
    if filler_count == 0 and word_count >= 35:
        ai_reading_prob += 18.0
    if textbook_hits >= 2 or (avg_word_len >= 5.6 and word_count >= 30):
        ai_reading_prob += 20.0
        flags.append("Structured textbook/LLM-like phrasing detected")
    if reading_saccades >= 2:
        ai_reading_prob += min(35.0, reading_saccades * 12.0)
        flags.append(f"Horizontal reading eye-saccades detected ({reading_saccades} line sweeps)")
    if gaze_off_screen_ratio > 0.30:
        ai_reading_prob += 15.0
        flags.append(f"Frequent off-screen gaze ({int(gaze_off_screen_ratio * 100)}% of turn)")

    ai_reading_prob = min(100.0, ai_reading_prob)

    risk_score = ai_reading_prob * 0.55
    if tab_switches > 0:
        risk_score += min(30.0, tab_switches * 15.0)
        flags.append(f"Tab/window switch detected ({tab_switches}x)")
    if clipboard_pastes > 0:
        risk_score += min(25.0, clipboard_pastes * 20.0)
        flags.append(f"Clipboard paste detected ({clipboard_pastes}x)")
    if multi_face_events > 0:
        risk_score += 25.0
        flags.append("Multiple faces detected in camera frame")
    if secondary_voice_detected:
        risk_score += 25.0
        flags.append("Secondary background voice detected before noise removal")

    risk_score = round(min(100.0, max(0.0, risk_score)), 1)
    if risk_score >= 60.0:
        risk_level = "HIGH"
    elif risk_score >= 30.0:
        risk_level = "MEDIUM"
    else:
        risk_level = "LOW"

    return CheatingBreakdown(
        risk_score=risk_score,
        risk_level=risk_level,
        ai_reading_probability=round(ai_reading_prob, 1),
        gaze_off_screen_ratio=round(gaze_off_screen_ratio, 3),
        reading_saccades_detected=reading_saccades,
        tab_switches=tab_switches,
        clipboard_pastes=clipboard_pastes,
        multi_face_events=multi_face_events,
        secondary_voice_detected=secondary_voice_detected,
        flags=flags,
    )
