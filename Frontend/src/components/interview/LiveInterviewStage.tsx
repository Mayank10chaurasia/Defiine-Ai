import { editorialAssets } from '../../assets/editorialAssets';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  GitBranch,
  LogOut,
  RotateCcw,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type {
  InterviewTemplate,
  ResponseMode,
  TranscriptTurn,
  VoiceSettings,
} from '../../types/domain';
import { submitInterviewTurn } from '../../api/client';
import {
  evaluateTurn,
  generateAdaptiveFollowUp,
  getSampleAnswerChips,
} from '../../utils/adaptiveEngine';
import { speakText, stopAllSpeech, type SpeakHandle } from '../../utils/tts';
import {
  GradientButton,
  WaveformVisualizer,
} from '../layout/BrandPrimitives';
import { CandidateTtsComposer } from './CandidateTtsComposer';
import { LiveTranscriptPanel } from './LiveTranscriptPanel';

export interface LiveInterviewStageProps {
  template: InterviewTemplate;
  candidateName: string;
  voiceSettings: VoiceSettings;
  fastPreview: boolean;
  interviewSessionId?: string | null;
  authToken?: string | null;
  onToggleFastPreview: (enabled: boolean) => void;
  onAbortToLobby: () => void;
  onCompleteInterview: (turns: TranscriptTurn[]) => void | Promise<void>;
}

interface FollowUpState {
  prompt: string;
  reason: string;
}

function formatSeconds(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function LiveInterviewStage({
  template,
  candidateName,
  voiceSettings,
  fastPreview,
  interviewSessionId,
  authToken,
  onToggleFastPreview,
  onAbortToLobby,
  onCompleteInterview,
}: LiveInterviewStageProps) {
  const totalQuestions = template.questions.length;
  const [questionIndex, setQuestionIndex] = useState(0);
  const [activeFollowUp, setActiveFollowUp] = useState<FollowUpState | null>(
    null
  );
  const [hasFollowedUpCurrent, setHasFollowedUpCurrent] = useState(false);

  const currentQuestion = template.questions[questionIndex] ?? template.questions[0];
  const currentPrompt = activeFollowUp?.prompt ?? currentQuestion.prompt;

  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [draftText, setDraftText] = useState('');
  const [isMuted, setIsMuted] = useState(!voiceSettings.autoSpeakQuestions);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [aiSpeechProgress, setAiSpeechProgress] = useState(0);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCandidateSpeakingOnSubmit, setIsCandidateSpeakingOnSubmit] =
    useState(false);
  const [candidateTtsProgress, setCandidateTtsProgress] = useState(0);

  const initialLimit = currentQuestion?.timeLimitSec || 90;
  const [secondsLeft, setSecondsLeft] = useState(initialLimit);

  const isMountedRef = useRef(true);
  const isSubmittingRef = useRef(false);
  const activeSpeakHandleRef = useRef<SpeakHandle | null>(null);
  const turnStartedAtRef = useRef<number>(Date.now());

  // Lifecycle cleanup (StrictMode safe)
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeSpeakHandleRef.current?.cancel();
      activeSpeakHandleRef.current = null;
      stopAllSpeech();
    };
  }, []);

  const playQuestionTts = useCallback(
    async (textToSpeak: string, mutedOverride?: boolean) => {
      const effectiveMuted = mutedOverride ?? isMuted;
      activeSpeakHandleRef.current?.cancel();
      activeSpeakHandleRef.current = null;

      if (effectiveMuted) {
        if (isMountedRef.current) {
          setIsAiSpeaking(false);
          setAiSpeechProgress(0);
        }
        return;
      }

      if (isMountedRef.current) {
        setIsAiSpeaking(true);
        setAiSpeechProgress(0);
      }

      const handle = speakText(
        textToSpeak,
        {
          voiceName: voiceSettings.aiVoiceName,
          rate: voiceSettings.rate,
          muted: false,
          fastPreview,
        },
        {
          onProgress: (p) => {
            if (isMountedRef.current) setAiSpeechProgress(p);
          },
        }
      );
      activeSpeakHandleRef.current = handle;

      const res = await handle.promise;
      if (res.cancelled || !isMountedRef.current) return;

      if (activeSpeakHandleRef.current === handle) {
        activeSpeakHandleRef.current = null;
      }
      setIsAiSpeaking(false);
      setAiSpeechProgress(0);
    },
    [fastPreview, isMuted, voiceSettings.aiVoiceName, voiceSettings.rate]
  );

  // Auto-speak current question or adaptive follow-up whenever prompt changes
  useEffect(() => {
    turnStartedAtRef.current = Date.now();
    setSecondsLeft(currentQuestion?.timeLimitSec || 90);

    if (isMuted) {
      setIsAiSpeaking(false);
      setAiSpeechProgress(0);
      return;
    }

    let effectCancelled = false;
    activeSpeakHandleRef.current?.cancel();
    setIsAiSpeaking(true);
    setAiSpeechProgress(0);

    const handle = speakText(
      currentPrompt,
      {
        voiceName: voiceSettings.aiVoiceName,
        rate: voiceSettings.rate,
        muted: false,
        fastPreview,
      },
      {
        onProgress: (p) => {
          if (!effectCancelled && isMountedRef.current) {
            setAiSpeechProgress(p);
          }
        },
      }
    );
    activeSpeakHandleRef.current = handle;

    void handle.promise.then((res) => {
      if (effectCancelled || res.cancelled || !isMountedRef.current) return;
      if (activeSpeakHandleRef.current === handle) {
        activeSpeakHandleRef.current = null;
      }
      setIsAiSpeaking(false);
      setAiSpeechProgress(0);
    });

    return () => {
      effectCancelled = true;
      handle.cancel();
    };
    // Intentionally trigger only when prompt/question changes; mute/rate changes shouldn't restart mid-thought
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionIndex, currentPrompt]);

  // 90s Countdown Timer — pauses while AI TTS is speaking; never wipes candidate text at 00:00
  useEffect(() => {
    if (isAiSpeaking || isSubmitting) return;

    const intervalId = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(intervalId);
  }, [isAiSpeaking, isSubmitting]);

  const handleToggleMute = () => {
    if (isSubmitting) return;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (nextMuted) {
      activeSpeakHandleRef.current?.cancel();
      activeSpeakHandleRef.current = null;
      stopAllSpeech();
      setIsAiSpeaking(false);
      setAiSpeechProgress(0);
    }
  };

  const handleReplayQuestion = () => {
    if (isSubmitting) return;
    if (isMuted) {
      setIsMuted(false);
    }
    void playQuestionTts(currentPrompt, false);
  };

  const handleEndEarly = () => {
    activeSpeakHandleRef.current?.cancel();
    activeSpeakHandleRef.current = null;
    stopAllSpeech();
    isSubmittingRef.current = false;

    if (turns.length === 0) {
      onAbortToLobby();
      return;
    }
    onCompleteInterview(turns);
  };

  const handleSubmitAnswer = async (
    cleanAnswer: string,
    responseMode: ResponseMode
  ) => {
    // Single-flight submit lock prevents duplicate TranscriptTurns on double-clicks
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSubmitting(true);

    // Stop any AI question playback cleanly before candidate TTS speaks
    activeSpeakHandleRef.current?.cancel();
    activeSpeakHandleRef.current = null;
    setIsAiSpeaking(false);
    setAiSpeechProgress(0);

    try {
      if (voiceSettings.speakCandidateOnSubmit && !isMuted) {
        setIsCandidateSpeakingOnSubmit(true);
        setCandidateTtsProgress(0);

        const handle = speakText(
          cleanAnswer,
          {
            voiceName: voiceSettings.candidateVoiceName,
            rate: voiceSettings.rate,
            muted: false,
            fastPreview,
          },
          {
            onProgress: (p) => {
              if (isMountedRef.current) setCandidateTtsProgress(p);
            },
          }
        );
        activeSpeakHandleRef.current = handle;

        const res = await handle.promise;
        if (res.cancelled || !isMountedRef.current) {
          return;
        }
        if (activeSpeakHandleRef.current === handle) {
          activeSpeakHandleRef.current = null;
        }
        setIsCandidateSpeakingOnSubmit(false);
        setCandidateTtsProgress(0);
      }

      if (!isMountedRef.current) return;

      const elapsedSec = Math.max(
        4,
        Math.round((Date.now() - turnStartedAtRef.current) / 1000)
      );

      if (interviewSessionId) {
        try {
          const remote = await submitInterviewTurn(
            interviewSessionId,
            {
              answer: cleanAnswer,
              responseMode,
              durationSeconds: elapsedSec,
            },
            authToken
          );
          if (!isMountedRef.current) return;
          const nextTurns = [...turns, remote.turn];
          setTurns(nextTurns);
          setDraftText('');

          if (remote.nextAction === 'follow_up' && remote.followUp) {
            setActiveFollowUp(remote.followUp);
            setHasFollowedUpCurrent(true);
            return;
          }
          if (remote.nextAction === 'next_question') {
            setQuestionIndex(remote.nextQuestionIndex);
            setActiveFollowUp(null);
            setHasFollowedUpCurrent(false);
            return;
          }
          await onCompleteInterview(nextTurns);
          return;
        } catch {
          // Fall back to local adaptive engine if backend request fails
        }
      }

      const evaluation = evaluateTurn(
        currentQuestion,
        cleanAnswer,
        Boolean(activeFollowUp)
      );

      const newTurn: TranscriptTurn = {
        id: `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        questionIndex,
        question: currentPrompt,
        isFollowUp: Boolean(activeFollowUp),
        followUpReason: activeFollowUp?.reason,
        candidateAnswer: cleanAnswer,
        responseMode,
        durationSeconds: elapsedSec,
        turnScore: evaluation.turnScore,
        rubricSignal: evaluation.rubricSignal,
        timestamp: new Date().toISOString(),
      };

      const nextTurns = [...turns, newTurn];
      setTurns(nextTurns);
      setDraftText('');

      const decision = generateAdaptiveFollowUp(
        currentQuestion,
        cleanAnswer,
        evaluation,
        template.followUpDepth,
        hasFollowedUpCurrent
      );

      if (decision.shouldFollowUp && decision.prompt) {
        setActiveFollowUp({
          prompt: decision.prompt,
          reason: decision.reason ?? 'Adaptive depth probe',
        });
        setHasFollowedUpCurrent(true);
        return;
      }

      if (questionIndex + 1 < totalQuestions) {
        setQuestionIndex((prev) => prev + 1);
        setActiveFollowUp(null);
        setHasFollowedUpCurrent(false);
        return;
      }

      await onCompleteInterview(nextTurns);
    } finally {
      isSubmittingRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
        setIsCandidateSpeakingOnSubmit(false);
        setCandidateTtsProgress(0);
      }
    }
  };

  const sampleChips = useMemo(
    () =>
      getSampleAnswerChips(
        currentQuestion,
        template,
        Boolean(activeFollowUp),
        activeFollowUp?.reason
      ),
    [activeFollowUp, currentQuestion, template]
  );

  const progressPct = Math.round(((questionIndex + 1) / totalQuestions) * 100);
  const isOvertime = secondsLeft === 0;

  return (
    <div className="space-y-6">
      {/* Studio HUD Top Bar */}
      <div className="surface-card rounded-3xl overflow-hidden">
        {/* Precision Telemetry Strip */}
        <div className="studio-hud px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#281a1c] border border-white/20 px-3 py-1 font-mono text-[11px] font-bold tracking-[0.14em] text-white">
              <span className="h-2 w-2 rounded-full bg-[#ca4148] animate-pulse" aria-hidden="true" />
              LIVE
            </span>
            <span className="font-mono text-[11px] font-medium tracking-wide text-[#eee5e2] tabular-nums">
              Question {questionIndex + 1} of {totalQuestions}
              {activeFollowUp ? ' · Adaptive Follow-Up' : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Fast Preview quick toggle */}
            <button
              type="button"
              onClick={() => onToggleFastPreview(!fastPreview)}
              title="Toggle fast TTS preview speed"
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                fastPreview
                  ? 'border-[#d1876d] bg-[#d1876d]/25 text-white'
                  : 'border-white/20 bg-white/10 text-[#eee5e2] hover:bg-white/15'
              }`}
            >
              <Zap className="h-3.5 w-3.5 text-[#d1876d]" aria-hidden="true" />
              {fastPreview ? 'Fast Preview On' : 'Normal TTS'}
            </button>

            {/* 90s Countdown Timer */}
            <div
              role="timer"
              aria-live="off"
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs font-bold tabular-nums ${
                isOvertime
                  ? 'border-[#ca4148] bg-[#aa2630]/25 text-white'
                  : isAiSpeaking
                    ? 'border-[#c5a09b]/60 bg-white/10 text-[#eee5e2]'
                    : 'border-white/25 bg-white/10 text-white'
              }`}
            >
              <Clock className="h-3.5 w-3.5 text-[#d1876d]" aria-hidden="true" />
              {isOvertime ? (
                <span>00:00 · Overtime</span>
              ) : (
                <span>
                  {formatSeconds(secondsLeft)}
                  {isAiSpeaking ? ' (Paused)' : ''}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Role Header & Progress Track */}
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-[#281a1c] tracking-[-0.02em]">
                {template.roleTitle}
              </h1>
              <p className="text-xs text-[#514042] mt-0.5">
                Candidate:{' '}
                <span className="font-semibold text-[#281a1c]">{candidateName}</span>{' '}
                ·{' '}
                <span className="font-mono text-[11px] text-[#705b5d]">
                  {voiceSettings.aiVoiceName}
                </span>
              </p>
            </div>

            <GradientButton
              variant="secondary"
              size="sm"
              onClick={handleEndEarly}
            >
              <LogOut className="h-3.5 w-3.5 text-[#aa2630]" aria-hidden="true" />
              End Early
            </GradientButton>
          </div>

          {/* Progress Bar */}
          <div className="flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#eee5e2]">
              <div
                className="h-full brand-ribbon transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="font-mono text-[11px] font-semibold text-[#705b5d] tabular-nums shrink-0">
              {progressPct}%
            </span>
          </div>
        </div>
      </div>

      {/* Main Split Stage */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 min-w-0 space-y-6">
          {/* AI Interviewer Orb & Active Prompt Card */}
          <div className="surface-card rounded-3xl p-6 sm:p-7 space-y-5 relative overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="relative shrink-0 p-2.5">
                  <span
                    className={`pointer-events-none absolute inset-0 rounded-full border transition-colors ${
                      isAiSpeaking ? 'border-[#d1876d]/65' : 'border-[#d1876d]/35'
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className={`pointer-events-none absolute inset-1.5 rounded-full border transition-colors ${
                      isAiSpeaking ? 'border-[#c5a09b]/75' : 'border-[#c5a09b]/35'
                    }`}
                    aria-hidden="true"
                  />
                  {isAiSpeaking && (
                    <span
                      className="absolute inset-0 rounded-full border-2 border-[#d1876d]/60 animate-pulse-ring"
                      aria-hidden="true"
                    />
                  )}
                  <div
                    className={`absolute inset-1 rounded-full bg-gradient-to-tr from-[#d1876d]/45 to-[#c5a09b]/45 blur-md ${
                      isAiSpeaking ? 'animate-orb-breathe' : 'opacity-55'
                    }`}
                    aria-hidden="true"
                  />
                  <img
                    src={editorialAssets.liveVoicePortrait}
                    alt="Illustrated voice assistant speaking"
                    className="editorial-art editorial-avatar relative h-16 w-16 sm:h-20 sm:w-20 rounded-full border-2 border-white shadow-md"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm sm:text-base font-bold text-[#281a1c]">
                      {voiceSettings.aiVoiceName}
                    </span>
                    {activeFollowUp && (
                      <span className="inline-flex items-center gap-1 rounded-full coral-orchid-pill px-2.5 py-0.5 font-mono text-[11px] font-bold">
                        <GitBranch className="h-3 w-3" aria-hidden="true" />
                        Adaptive Follow-Up
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#514042]">
                    {isAiSpeaking
                      ? 'AI Interviewer speaking question via TTS...'
                      : isMuted
                        ? 'Audio muted — read prompt below & respond via TTS'
                        : 'Ready for your response'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <WaveformVisualizer
                  active={isAiSpeaking}
                  variant="ai"
                  barCount={10}
                  className="h-7"
                />
              </div>
            </div>

            {isAiSpeaking && (
              <div className="space-y-1">
                <div className="h-1 w-full overflow-hidden rounded-full bg-[#eee5e2]">
                  <div
                    className="h-full brand-ribbon transition-all duration-100"
                    style={{ width: `${Math.round(aiSpeechProgress * 100)}%` }}
                  />
                </div>
                <div className="flex justify-end">
                  <span className="font-mono text-[10px] font-semibold text-[#705b5d] tabular-nums">
                    AI TTS · {Math.round(aiSpeechProgress * 100)}%
                  </span>
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-[#c5a09b]/35 bg-[#f8f2f0] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#aa2630]">
                  {activeFollowUp
                    ? 'Adaptive Follow-Up Prompt'
                    : `Structured Prompt ${questionIndex + 1} of ${totalQuestions}`}
                </span>
                <span className="capitalize rounded-full bg-white border border-[#c5a09b]/35 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#514042]">
                  {currentQuestion.competency
                    .replace(/([A-Z])/g, ' $1')
                    .trim()}
                </span>
              </div>

              <h2 className="font-display text-lg sm:text-xl font-bold leading-snug text-[#281a1c] tracking-[-0.02em]">
                {currentPrompt}
              </h2>

              {activeFollowUp?.reason && (
                <p className="text-xs text-[#705b5d]">
                  Adaptive rationale: {activeFollowUp.reason}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <GradientButton
                variant="secondary"
                size="sm"
                disabled={isSubmitting}
                onClick={handleReplayQuestion}
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#aa2630]" aria-hidden="true" />
                Replay Question (TTS)
              </GradientButton>

              <GradientButton
                variant={isMuted ? 'orchid' : 'secondary'}
                size="sm"
                disabled={isSubmitting}
                onClick={handleToggleMute}
              >
                {isMuted ? (
                  <>
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Unmute Audio
                  </>
                ) : (
                  <>
                    <VolumeX className="h-3.5 w-3.5 text-[#514042]" aria-hidden="true" />
                    Skip Audio / Mute
                  </>
                )}
              </GradientButton>
            </div>
          </div>

          {/* Candidate TTS Composer */}
          <CandidateTtsComposer
            draftText={draftText}
            onDraftChange={setDraftText}
            sampleChips={sampleChips}
            candidateVoiceName={voiceSettings.candidateVoiceName}
            rate={voiceSettings.rate}
            muted={isMuted}
            fastPreview={fastPreview}
            isSubmitting={isSubmitting}
            isAiSpeaking={isAiSpeaking}
            ttsProgress={candidateTtsProgress}
            isCandidateSpeakingOnSubmit={isCandidateSpeakingOnSubmit}
            onSubmitAnswer={handleSubmitAnswer}
          />
        </div>

        {/* Right: Live Transcript & Rubric Coverage */}
        <div className="lg:col-span-5 min-w-0">
          <LiveTranscriptPanel
            turns={turns}
            currentQuestion={currentQuestion}
            questions={template.questions}
            isFollowUp={Boolean(activeFollowUp)}
          />
        </div>
      </div>
    </div>
  );
}
