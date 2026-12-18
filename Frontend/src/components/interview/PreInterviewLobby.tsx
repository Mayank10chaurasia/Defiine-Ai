import { SelectDropdown } from '../ui/SelectDropdown';
import { editorialAssets } from '../../assets/editorialAssets';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Mic,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import type { InterviewTemplate, VoiceSettings } from '../../types/domain';
import {
  getAvailableVoices,
  speakText,
  stopAllSpeech,
  type SpeakHandle,
} from '../../utils/tts';
import {
  AudioPreviewButton,
  GradientButton,
  WaveformVisualizer,
} from '../layout/BrandPrimitives';

export interface PreInterviewLobbyProps {
  templates: InterviewTemplate[];
  selectedTemplateId: string;
  onSelectTemplate: (templateId: string) => void;
  candidateName: string;
  candidateEmail: string;
  onCandidateNameChange: (value: string) => void;
  onCandidateEmailChange: (value: string) => void;
  voiceSettings: VoiceSettings;
  onUpdateVoiceSettings: (patch: Partial<VoiceSettings>) => void;
  fastPreview: boolean;
  onToggleFastPreview: (enabled: boolean) => void;
  missingRoleId: string | null;
  onDismissMissingRole: () => void;
  onStartInterview: () => void;
}

export function PreInterviewLobby({
  templates,
  selectedTemplateId,
  onSelectTemplate,
  candidateName,
  candidateEmail,
  onCandidateNameChange,
  onCandidateEmailChange,
  voiceSettings,
  onUpdateVoiceSettings,
  fastPreview,
  onToggleFastPreview,
  missingRoleId,
  onDismissMissingRole,
  onStartInterview,
}: PreInterviewLobbyProps) {
  const voices = useMemo(() => getAvailableVoices(), []);
  const selectedTemplate =
    templates.find((t) => t.id === selectedTemplateId) ?? templates[0];

  const [testingTarget, setTestingTarget] = useState<'ai' | 'candidate' | null>(
    null
  );
  const [testProgress, setTestProgress] = useState(0);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Optional non-blocking camera preview state
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<
    'idle' | 'active' | 'unavailable'
  >('idle');
  const [cameraMessage, setCameraMessage] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const activeSpeakRef = useRef<SpeakHandle | null>(null);
  const isMountedRef = useRef(true);

  const stopCameraTracks = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeSpeakRef.current?.cancel();
      stopAllSpeech();
      stopCameraTracks();
    };
  }, []);

  useEffect(() => {
    if (cameraEnabled && mediaStreamRef.current && videoRef.current) {
      videoRef.current.srcObject = mediaStreamRef.current;
    }
  }, [cameraEnabled, cameraStatus]);

  const handleToggleCamera = async () => {
    if (cameraEnabled) {
      stopCameraTracks();
      setCameraEnabled(false);
      setCameraStatus('idle');
      setCameraMessage(null);
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraEnabled(true);
      setCameraStatus('unavailable');
      setCameraMessage(
        'Camera hardware unavailable in this browser — studio avatar mode active.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (!isMountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;
      setCameraEnabled(true);
      setCameraStatus('active');
      setCameraMessage('Optional camera check active (zero facial analysis).');
    } catch {
      if (!isMountedRef.current) return;
      setCameraEnabled(true);
      setCameraStatus('unavailable');
      setCameraMessage(
        'Camera permission declined or absent — continuing smoothly in Voice & TTS Studio mode.'
      );
    }
  };

  const handleTestVoice = async (target: 'ai' | 'candidate') => {
    if (testingTarget === target) {
      activeSpeakRef.current?.cancel();
      activeSpeakRef.current = null;
      setTestingTarget(null);
      setTestProgress(0);
      return;
    }

    activeSpeakRef.current?.cancel();
    const voiceName =
      target === 'ai'
        ? voiceSettings.aiVoiceName
        : voiceSettings.candidateVoiceName;
    const sampleText =
      target === 'ai'
        ? `Hello ${candidateName.trim() || 'there'}, I am your Define dot A I interviewer for ${selectedTemplate?.roleTitle ?? 'this role'}.`
        : `Hi, I am testing my candidate Type to Speech voice at ${voiceSettings.rate.toFixed(2)} speed.`;

    setTestingTarget(target);
    setTestProgress(0);

    const handle = speakText(
      sampleText,
      {
        voiceName,
        rate: voiceSettings.rate,
        fastPreview,
      },
      {
        onProgress: (p) => {
          if (isMountedRef.current) setTestProgress(p);
        },
      }
    );
    activeSpeakRef.current = handle;

    const res = await handle.promise;
    if (res.cancelled || !isMountedRef.current) return;

    activeSpeakRef.current = null;
    setTestingTarget(null);
    setTestProgress(0);
  };

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = candidateName.trim();
    const cleanEmail = candidateEmail.trim();

    if (!cleanName) {
      setValidationError('Please enter your full name before starting.');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setValidationError('Please enter a valid email address for your scorecard.');
      return;
    }
    if (!selectedTemplate) {
      setValidationError('Please select an interview role track.');
      return;
    }

    setValidationError(null);
    activeSpeakRef.current?.cancel();
    stopAllSpeech();
    stopCameraTracks();
    onStartInterview();
  };

  return (
    <div className="space-y-6">
      {missingRoleId && (
        <div
          role="status"
          className="flex items-start justify-between gap-4 rounded-2xl border border-[#d1876d]/60 bg-white px-5 py-3.5 shadow-xs"
        >
          <div className="flex items-start gap-3 text-sm text-[#281a1c]">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-[#aa2630]"
              aria-hidden="true"
            />
            <div>
              <span className="font-semibold">Requested role template unavailable:</span>{' '}
              <code className="rounded bg-[#f8f2f0] px-1.5 py-0.5 text-xs">
                {missingRoleId}
              </code>{' '}
              was not found. Defaulted cleanly to{' '}
              <span className="font-semibold">
                {selectedTemplate?.roleTitle ?? 'available track'}
              </span>
              .
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissMissingRole}
            aria-label="Dismiss role fallback notice"
            className="rounded-full p-1 text-[#514042] hover:bg-[#eee5e2] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left: Candidate Setup + Voice Studio Check */}
        <form
          onSubmit={handleStart}
          noValidate
          className="lg:col-span-7 min-w-0 surface-card relative overflow-hidden rounded-3xl p-6 sm:p-8 space-y-6"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1 brand-ribbon" aria-hidden="true" />
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eee5e2] pb-5">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 rounded-full coral-orchid-pill px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Candidate Pre-Interview Studio
              </div>
              <h1 className="mt-3 font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#281a1c]">
                Configure Your Voice &amp; TTS Session
              </h1>
              <p className="mt-1.5 text-sm text-[#514042] leading-relaxed">
                Respond via Type-to-Speech (TTS), live microphone dictation, or
                both—with zero camera requirement.
              </p>
            </div>
          </div>

          {/* Candidate Info */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 min-w-0">
              <label
                htmlFor="candidate-name"
                className="block font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#514042]"
              >
                Candidate Name
              </label>
              <input
                id="candidate-name"
                type="text"
                value={candidateName}
                onChange={(e) => {
                  onCandidateNameChange(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Maya Lin"
                required
                className="w-full rounded-2xl border border-[#c5a09b]/45 bg-[#f8f2f0] px-4 py-2.5 text-sm text-[#281a1c] transition-colors focus:bg-white focus:border-[#aa2630] focus:outline-none focus:ring-2 focus:ring-[#aa2630]/80"
              />
            </div>
            <div className="space-y-1.5 min-w-0">
              <label
                htmlFor="candidate-email"
                className="block font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#514042]"
              >
                Email for Scorecard
              </label>
              <input
                id="candidate-email"
                type="email"
                value={candidateEmail}
                onChange={(e) => {
                  onCandidateEmailChange(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="maya.lin@example.com"
                required
                className="w-full rounded-2xl border border-[#c5a09b]/45 bg-[#f8f2f0] px-4 py-2.5 text-sm text-[#281a1c] transition-colors focus:bg-white focus:border-[#aa2630] focus:outline-none focus:ring-2 focus:ring-[#aa2630]/80"
              />
            </div>
          </div>

          {/* Role Track Selector */}
          <div className="space-y-2 min-w-0">
            <label
              htmlFor="role-track-select"
              className="block font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#514042]"
            >
              Interview Role Track ({templates.length} Active)
            </label>
            <SelectDropdown id="role-track-select" value={selectedTemplate?.id??''} options={templates.map(t=>({value:t.id,label:`${t.roleTitle} · ${t.seniority} (${t.questions.length} Qs)`}))} onChange={onSelectTemplate}/>
            {selectedTemplate && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#514042]">
                <span className="rounded-full bg-[#eee5e2] px-2.5 py-1 font-medium text-[#281a1c]">
                  {selectedTemplate.department}
                </span>
                <span className="rounded-full bg-[#f8f2f0] border border-[#c5a09b]/30 px-2.5 py-1">
                  {selectedTemplate.location}
                </span>
                <span className="rounded-full bg-[#f8f2f0] border border-[#c5a09b]/30 px-2.5 py-1 font-mono text-[11px] tabular-nums">
                  {selectedTemplate.questions.length} Structured Prompts ·{' '}
                  {selectedTemplate.followUpDepth} Follow-Ups
                </span>
              </div>
            )}
          </div>

          {/* Audio & TTS Studio Check */}
          <div className="rounded-2xl border border-[#c5a09b]/35 bg-[#f8f2f0] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-[#aa2630]" aria-hidden="true" />
                <h2 className="font-display text-sm sm:text-base font-bold text-[#281a1c]">
                  Audio &amp; TTS Studio Check
                </h2>
              </div>
              <WaveformVisualizer
                active={testingTarget !== null}
                variant={testingTarget === 'candidate' ? 'candidate' : 'ai'}
                barCount={10}
                className="h-6"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 min-w-0">
                <label
                  htmlFor="ai-voice-select"
                  className="block font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#514042]"
                >
                  AI Interviewer Voice
                </label>
                <SelectDropdown id="ai-voice-select" value={voiceSettings.aiVoiceName} options={voices.map(v=>({value:v.label,label:v.label+' — '+v.tone}))} onChange={v=>onUpdateVoiceSettings({aiVoiceName:v})}/>
              </div>

              <div className="space-y-1.5 min-w-0">
                <label
                  htmlFor="candidate-voice-select"
                  className="block font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#514042]"
                >
                  Candidate TTS Voice
                </label>
                <SelectDropdown id="candidate-voice-select" value={voiceSettings.candidateVoiceName} options={voices.map(v=>({value:v.label,label:v.label+' — '+v.tone}))} onChange={v=>onUpdateVoiceSettings({candidateVoiceName:v})}/>
              </div>
            </div>

            {/* Speech Rate + Fast Preview */}
            <div className="grid gap-4 sm:grid-cols-2 items-center pt-1">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                  <label
                    htmlFor="tts-rate-slider"
                    className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#514042]"
                  >
                    Speech Rate
                  </label>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-md border border-[#c5a09b]/35 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#705b5d]">
                      0.85x–1.25x
                    </span>
                    <span className="rounded-md bg-[#281a1c] px-2 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                      {voiceSettings.rate.toFixed(2)}x
                    </span>
                  </div>
                </div>
                <input
                  id="tts-rate-slider"
                  type="range"
                  min={0.85}
                  max={1.25}
                  step={0.05}
                  value={voiceSettings.rate}
                  onChange={(e) =>
                    onUpdateVoiceSettings({ rate: parseFloat(e.target.value) })
                  }
                  className="w-full accent-[#aa2630] cursor-pointer"
                />
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-[#c5a09b]/35 bg-white px-3.5 py-2.5 cursor-pointer hover:border-[#d1876d]/70 transition-colors">
                <span className="flex items-center gap-2 text-xs font-semibold text-[#281a1c]">
                  <Zap className="h-3.5 w-3.5 shrink-0 text-[#ca4148]" aria-hidden="true" />
                  Fast Preview (Headless-Friendly)
                </span>
                <input
                  type="checkbox"
                  checked={fastPreview}
                  onChange={(e) => onToggleFastPreview(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-[#aa2630] cursor-pointer"
                />
              </label>
            </div>

            {/* Test Buttons + Progress */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <AudioPreviewButton
                active={testingTarget === 'ai'}
                label="Test AI Voice"
                activeLabel="Stop AI Voice Test"
                onClick={() => handleTestVoice('ai')}
              />
              <AudioPreviewButton
                active={testingTarget === 'candidate'}
                label="Test Candidate TTS"
                activeLabel="Stop Candidate TTS"
                onClick={() => handleTestVoice('candidate')}
              />

              <button
                type="button"
                onClick={handleToggleCamera}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#c5a09b]/45 bg-white px-3.5 py-2 text-xs font-semibold text-[#281a1c] hover:bg-[#eee5e2]/60 transition-colors cursor-pointer"
              >
                {cameraEnabled ? (
                  <>
                    <CameraOff className="h-3.5 w-3.5 text-[#514042]" aria-hidden="true" />
                    Hide Optional Camera
                  </>
                ) : (
                  <>
                    <Camera className="h-3.5 w-3.5 text-[#514042]" aria-hidden="true" />
                    Optional Camera Check
                  </>
                )}
              </button>
            </div>

            {testingTarget && (
              <div className="space-y-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#eee5e2]">
                  <div
                    className="h-full brand-ribbon transition-all duration-100"
                    style={{ width: `${Math.round(testProgress * 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-[#514042]">
                    Playing {testingTarget === 'ai' ? 'AI Interviewer' : 'Candidate TTS'} preview...
                  </p>
                  <span className="font-mono text-[11px] font-semibold text-[#281a1c] tabular-nums">
                    {Math.round(testProgress * 100)}%
                  </span>
                </div>
              </div>
            )}

            {cameraEnabled && (
              <div className="rounded-2xl border border-[#c5a09b]/35 bg-white p-3.5 flex flex-col sm:flex-row items-center gap-4">
                {cameraStatus === 'active' ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className="h-24 w-36 rounded-xl object-cover border border-[#c5a09b]/40 bg-[#eee5e2]"
                  />
                ) : (
                  <img
                    src={editorialAssets.interviewFallbackEditorial}
                    alt="Illustrated candidate preparing for a remote interview"
                    className="editorial-art h-24 w-32 rounded-xl border border-[#c5a09b]/40"
                  />
                )}
                <div className="text-xs text-[#514042] space-y-1">
                  <div className="font-semibold text-[#281a1c]">
                    {cameraStatus === 'active'
                      ? 'Camera Preview Ready (Optional)'
                      : 'Voice & TTS Studio Mode Active'}
                  </div>
                  <p>{cameraMessage}</p>
                </div>
              </div>
            )}
          </div>

          {validationError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-2xl border border-[#aa2630]/40 bg-[#aa2630]/8 px-4 py-3 text-xs font-semibold text-[#aa2630]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {validationError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-2 text-xs text-[#705b5d]">
              <Mic className="h-4 w-4 shrink-0 text-[#ca4148]" aria-hidden="true" />
              <span>Estimated 4–6 min · Saved automatically to Recruiter Hub</span>
            </div>
            <GradientButton type="submit" variant="primary" size="lg">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Start AI Interview
            </GradientButton>
          </div>
        </form>

        {/* Right: AI Interviewer Visual & Transparent Disclosure */}
        <aside className="lg:col-span-5 min-w-0 space-y-5">
          <div className="surface-card relative overflow-hidden rounded-3xl p-6 space-y-5">
            <div className="studio-plinth relative overflow-hidden rounded-2xl p-5 flex items-center gap-4">
              <div className="relative shrink-0 p-2">
                <div
                  className="pointer-events-none absolute inset-0 rounded-full border border-[#d1876d]/40"
                  aria-hidden="true"
                />
                <div
                  className="pointer-events-none absolute inset-1.5 rounded-full border border-[#c5a09b]/40"
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-1 rounded-full bg-gradient-to-tr from-[#d1876d]/35 to-[#c5a09b]/35 blur-md animate-orb-breathe"
                  aria-hidden="true"
                />
                <img
                  src={editorialAssets.lobbyVoicePortrait}
                  alt="Illustrated voice assistant ready to interview"
                  className="editorial-art editorial-avatar relative h-20 w-20 rounded-full border-2 border-white shadow-md"
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#281a1c] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-white">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#ca4148]" />
                  AI Interviewer Ready
                </span>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#281a1c] truncate">
                  {voiceSettings.aiVoiceName}
                </h2>
                <p className="text-xs text-[#514042] leading-relaxed">
                  Structured questions with real-time adaptive follow-ups tied
                  to {selectedTemplate?.roleTitle ?? 'your role rubric'}.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#c5a09b]/30 bg-[#f8f2f0] p-5 space-y-3">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-[#281a1c]">
                <ShieldCheck className="h-4 w-4 text-[#aa2630]" aria-hidden="true" />
                Transparent AI &amp; Equity Disclosure
              </div>
              <ul className="space-y-2.5 text-xs text-[#514042] leading-relaxed">
                <li className="flex items-start gap-2">
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#aa2630]"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-[#281a1c]">Zero facial or vocal-tone scoring:</strong>{' '}
                    Define.ai evaluates semantic content, reasoning structure,
                    and rubric coverage only—never webcam expressions or pitch.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#aa2630]"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-[#281a1c]">TTS-first parity:</strong>{' '}
                    Answers submitted via Type-to-Speech and microphone
                    dictation are normalized identically for fair evaluation.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#aa2630]"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-[#281a1c]">NYC LL 144 &amp; EU AI Act aligned:</strong>{' '}
                    Every score links to an explicit transcript turn and
                    pre-defined competency signal.
                  </span>
                </li>
              </ul>
            </div>

            {selectedTemplate && (
              <div className="space-y-2.5">
                <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#705b5d]">
                  Competencies Covered in This Session
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedTemplate.questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="flex items-center gap-2 rounded-xl border border-[#c5a09b]/30 bg-white px-3 py-2 text-xs"
                    >
                      <span className="rounded-md bg-[#f8f2f0] border border-[#c5a09b]/35 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#aa2630] tabular-nums shrink-0">
                        Q{idx + 1}
                      </span>
                      <span className="capitalize font-medium text-[#281a1c] truncate">
                        {q.competency.replace(/([A-Z])/g, ' $1').trim()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
