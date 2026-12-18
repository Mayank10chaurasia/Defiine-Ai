import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { ResponseMode } from '../../types/domain';
import type { SampleAnswerChip } from '../../utils/adaptiveEngine';
import { speakText, type SpeakHandle } from '../../utils/tts';
import { AudioPreviewButton, GradientButton, WaveformVisualizer } from '../layout/BrandPrimitives';

export type ComposerStatus =
  | 'Ready'
  | 'Speaking via TTS'
  | 'Mic Listening'
  | 'AI Evaluating';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export interface CandidateTtsComposerProps {
  draftText: string;
  onDraftChange: (text: string) => void;
  sampleChips: SampleAnswerChip[];
  candidateVoiceName: string;
  rate: number;
  muted: boolean;
  fastPreview: boolean;
  isSubmitting: boolean;
  isAiSpeaking: boolean;
  ttsProgress: number;
  isCandidateSpeakingOnSubmit: boolean;
  onSubmitAnswer: (answer: string, responseMode: ResponseMode) => Promise<void>;
}

export function CandidateTtsComposer({
  draftText,
  onDraftChange,
  sampleChips,
  candidateVoiceName,
  rate,
  muted,
  fastPreview,
  isSubmitting,
  isAiSpeaking,
  ttsProgress,
  isCandidateSpeakingOnSubmit,
  onSubmitAnswer,
}: CandidateTtsComposerProps) {
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewProgress, setPreviewProgress] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [inputOrigin, setInputOrigin] = useState<'typed' | 'chip' | 'voice'>(
    'typed'
  );
  const [chipBaseText, setChipBaseText] = useState<string | null>(null);

  const previewHandleRef = useRef<SpeakHandle | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const isMountedRef = useRef(true);

  const stopMic = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      recognitionRef.current = null;
    }
    if (isMountedRef.current) {
      setIsListening(false);
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      previewHandleRef.current?.cancel();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore abort errors
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  // Reset origin tracking whenever draftText becomes empty (new question)
  useEffect(() => {
    if (draftText === '') {
      setInputOrigin('typed');
      setChipBaseText(null);
      setInlineError(null);
    }
  }, [draftText]);

  const status: ComposerStatus = isSubmitting
    ? isCandidateSpeakingOnSubmit
      ? 'Speaking via TTS'
      : 'AI Evaluating'
    : isPreviewing
      ? 'Speaking via TTS'
      : isListening
        ? 'Mic Listening'
        : 'Ready';

  const activeProgress = isCandidateSpeakingOnSubmit
    ? ttsProgress
    : isPreviewing
      ? previewProgress
      : 0;

  const isSpeakingWave = isPreviewing || isCandidateSpeakingOnSubmit;

  const handleSelectChip = (chip: SampleAnswerChip) => {
    if (isSubmitting) return;
    stopMic();
    previewHandleRef.current?.cancel();
    setIsPreviewing(false);
    setPreviewProgress(0);
    setInlineError(null);
    setInputOrigin('chip');
    setChipBaseText(chip.text);
    onDraftChange(chip.text);
  };

  const handleTextChange = (next: string) => {
    if (inlineError && next.trim().length > 0) {
      setInlineError(null);
    }
    onDraftChange(next);
  };

  const handlePreviewVoice = async () => {
    if (isSubmitting) return;

    if (isPreviewing) {
      previewHandleRef.current?.cancel();
      previewHandleRef.current = null;
      setIsPreviewing(false);
      setPreviewProgress(0);
      return;
    }

    const clean = draftText.trim();
    if (!clean) {
      setInlineError(
        'Enter an answer or tap a sample chip to preview your Candidate TTS voice.'
      );
      return;
    }

    setInlineError(null);
    stopMic();
    setIsPreviewing(true);
    setPreviewProgress(0);

    const handle = speakText(
      clean,
      {
        voiceName: candidateVoiceName,
        rate,
        muted,
        fastPreview,
      },
      {
        onProgress: (p) => {
          if (isMountedRef.current) setPreviewProgress(p);
        },
      }
    );
    previewHandleRef.current = handle;

    const res = await handle.promise;
    if (res.cancelled || !isMountedRef.current) return;

    previewHandleRef.current = null;
    setIsPreviewing(false);
    setPreviewProgress(0);
  };

  const handleToggleMic = () => {
    if (isSubmitting) return;

    if (isListening) {
      stopMic();
      return;
    }

    const RecognitionCtor = getSpeechRecognitionCtor();
    if (!RecognitionCtor) {
      setMicNotice(
        'Live microphone dictation is not supported in this browser. Type your response or pick a sample chip to submit via Type-to-Speech.'
      );
      return;
    }

    previewHandleRef.current?.cancel();
    setIsPreviewing(false);
    setMicNotice(null);
    setInlineError(null);

    try {
      const recognition = new RecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      const baseDraft = draftText.trim();
      let accumulatedFinal = '';

      recognition.onresult = (event) => {
        if (!isMountedRef.current) return;
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            accumulatedFinal = `${accumulatedFinal} ${text}`.trim();
          } else {
            interim = `${interim} ${text}`.trim();
          }
        }
        const combined = [baseDraft, accumulatedFinal, interim]
          .filter(Boolean)
          .join(' ')
          .trim();
        setInputOrigin('voice');
        onDraftChange(combined);
      };

      recognition.onerror = (event) => {
        if (!isMountedRef.current) return;
        setIsListening(false);
        recognitionRef.current = null;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setMicNotice(
            'Microphone permission was declined. Continuing smoothly in Type-to-Speech mode.'
          );
        } else {
          setMicNotice(
            `Mic dictation paused (${event.error}). You can edit or submit directly via TTS.`
          );
        }
      };

      recognition.onend = () => {
        if (!isMountedRef.current) return;
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      recognitionRef.current = null;
      setMicNotice(
        'Microphone unavailable right now. Type or select a chip to respond via TTS.'
      );
    }
  };

  const resolveResponseMode = (cleanAnswer: string): ResponseMode => {
    if (inputOrigin === 'voice') return 'voice';
    if (
      inputOrigin === 'chip' &&
      chipBaseText !== null &&
      cleanAnswer !== chipBaseText.trim()
    ) {
      return 'edited-tts';
    }
    return 'tts';
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;

    const clean = draftText.trim();
    if (!clean) {
      setInlineError(
        'Please enter or choose a response before speaking & submitting.'
      );
      return;
    }

    setInlineError(null);
    stopMic();
    previewHandleRef.current?.cancel();
    setIsPreviewing(false);
    setPreviewProgress(0);

    await onSubmitAnswer(clean, resolveResponseMode(clean));
  };

  const badgeTone =
    status === 'Speaking via TTS'
      ? 'bg-[#ca4148]/12 text-[#aa2630] border-[#ca4148]/40'
      : status === 'Mic Listening'
        ? 'bg-[#d1876d]/30 text-[#281a1c] border-[#d1876d]'
        : status === 'AI Evaluating'
          ? 'bg-[#c5a09b]/35 text-[#281a1c] border-[#c5a09b]'
          : 'bg-[#f8f2f0] text-[#514042] border-[#c5a09b]/35';

  return (
    <div className="surface-card rounded-3xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f8f2f0] border border-[#c5a09b]/35 shadow-2xs">
            <Volume2 className="h-4 w-4 text-[#aa2630]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#281a1c]">
              Candidate TTS Response Composer
            </h3>
            <p className="font-mono text-[11px] text-[#705b5d] truncate">
              Voice: <span className="font-semibold text-[#514042]">{candidateVoiceName}</span> ·{' '}
              <span className="tabular-nums">{rate.toFixed(2)}x</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <WaveformVisualizer
            active={isSpeakingWave || isListening}
            variant="candidate"
            barCount={8}
            className="h-6"
          />
          <span
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold tracking-wide ${badgeTone}`}
          >
            {status === 'AI Evaluating' && (
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            )}
            {status === 'Speaking via TTS' && (
              <span className="h-2 w-2 rounded-full bg-[#ca4148] animate-pulse" />
            )}
            {status === 'Mic Listening' && (
              <span className="h-2 w-2 rounded-full bg-[#aa2630] animate-pulse" />
            )}
            {status}
          </span>
        </div>
      </div>

      {/* Quick Sample Answer Chips */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#705b5d]">
          <Sparkles className="h-3 w-3 shrink-0 text-[#ca4148]" aria-hidden="true" />
          Quick Sample Answer Chips (1-Click Populate &amp; Editable)
        </div>
        <div className="flex flex-wrap gap-2">
          {sampleChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSelectChip(chip)}
              className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#c5a09b]/40 bg-[#f8f2f0] px-3.5 py-1.5 text-left text-xs font-semibold text-[#281a1c] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] hover:bg-white hover:border-[#d1876d] hover:-translate-y-[1px] hover:shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0"
            >
              <span>{chip.label}</span>
              <span className="rounded-full bg-[#d1876d]/25 px-2 py-0.5 font-mono text-[10px] font-bold text-[#281a1c]">
                {chip.badge}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Candidate Answer Textarea */}
      <div className="space-y-2">
        <label htmlFor="candidate-answer-textarea" className="sr-only">
          Candidate Interview Response
        </label>
        <textarea
          id="candidate-answer-textarea"
          rows={4}
          value={draftText}
          disabled={isSubmitting}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder="Type your response here, dictate via microphone, or tap a sample answer chip above. Define.ai will speak your response via TTS and evaluate semantic rubric signals..."
          className="w-full rounded-2xl border border-[#c5a09b]/45 bg-[#f8f2f0] p-4 text-sm leading-relaxed text-[#281a1c] placeholder:text-[#705b5d] shadow-[inset_0_1px_2px_rgba(40,26,28,0.04)] transition-all focus:bg-white focus:border-[#aa2630] focus:outline-none focus:ring-2 focus:ring-[#aa2630]/80 focus:shadow-[0_12px_28px_-16px_rgba(170,38,48,0.28)] disabled:opacity-70"
        />

        {(isPreviewing || isCandidateSpeakingOnSubmit) && (
          <div className="rounded-xl border border-[#c5a09b]/30 bg-[#f8f2f0] px-3.5 py-2.5 space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#eee5e2]">
              <div
                className="h-full brand-ribbon transition-all duration-100"
                style={{ width: `${Math.round(activeProgress * 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 font-mono text-[11px] font-medium text-[#514042] tabular-nums">
              <span>Candidate TTS playback</span>
              <span className="font-bold text-[#281a1c]">
                {Math.round(activeProgress * 100)}%
              </span>
            </div>
          </div>
        )}
      </div>

      {inlineError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-[#aa2630]/40 bg-[#aa2630]/8 px-3.5 py-2.5 text-xs font-semibold text-[#aa2630]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {inlineError}
        </div>
      )}

      {micNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-[#c5a09b]/40 bg-[#f8f2f0] px-3.5 py-2.5 text-xs text-[#514042]"
        >
          <MicOff className="h-4 w-4 shrink-0 text-[#aa2630]" aria-hidden="true" />
          <span>{micNotice}</span>
        </div>
      )}

      {/* Action Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <AudioPreviewButton
            active={isPreviewing}
            label="Preview My TTS Voice"
            activeLabel="Stop Preview"
            disabled={isSubmitting}
            onClick={handlePreviewVoice}
          />

          <GradientButton
            variant={isListening ? 'orchid' : 'secondary'}
            size="sm"
            disabled={isSubmitting}
            onClick={handleToggleMic}
          >
            {isListening ? (
              <>
                <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                Stop Mic Dictation
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5 text-[#aa2630]" aria-hidden="true" />
                Mic Dictation
              </>
            )}
          </GradientButton>
        </div>

        <div className="flex items-center gap-3">
          {isAiSpeaking && (
            <span className="text-[11px] font-medium text-[#705b5d]">
              AI is speaking (timer paused)
            </span>
          )}
          <GradientButton
            variant="primary"
            size="md"
            disabled={isSubmitting}
            onClick={handleSubmit}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {isCandidateSpeakingOnSubmit ? 'Speaking TTS...' : 'Evaluating...'}
              </>
            ) : (
              <>
                <Send className="h-4 w-4" aria-hidden="true" />
                Speak &amp; Submit Answer
              </>
            )}
          </GradientButton>
        </div>
      </div>
    </div>
  );
}
