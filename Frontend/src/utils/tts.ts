export interface VirtualVoiceOption {
  id: string;
  label: string;
  tone: string;
  lang: string;
  pitch: number;
  systemVoiceName?: string;
}

export interface SpeakOptions {
  voiceName?: string;
  rate?: number;
  muted?: boolean;
  fastPreview?: boolean;
}

export interface SpeakCallbacks {
  onStart?: () => void;
  onProgress?: (progress: number) => void;
  onComplete?: () => void;
  onCancel?: () => void;
}

export interface SpeakResult {
  completed: boolean;
  cancelled: boolean;
}

export interface SpeakHandle {
  cancel: () => void;
  promise: Promise<SpeakResult>;
}

const CURATED_VOICES: VirtualVoiceOption[] = [
  {
    id: 'aria-studio',
    label: 'Aria (Warm Studio)',
    tone: 'Editorial · Empathetic Alto',
    lang: 'en-US',
    pitch: 0.98,
  },
  {
    id: 'marcus-baritone',
    label: 'Marcus (Clear Baritone)',
    tone: 'Grounded · Measured Tenor-Baritone',
    lang: 'en-US',
    pitch: 0.94,
  },
  {
    id: 'sora-editorial',
    label: 'Sora (Neutral Editorial)',
    tone: 'Balanced · Crisp Mid-Range',
    lang: 'en-GB',
    pitch: 1.0,
  },
  {
    id: 'devon-tenor',
    label: 'Devon (Crisp Tenor)',
    tone: 'Articulate · Bright Cadence',
    lang: 'en-US',
    pitch: 1.08,
  },
];

let activeCancelFn: (() => void) | null = null;

function hasSpeechSynthesis(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

const WARM_VOICE_PREFERENCES = [
  'ava',
  'aria',
  'jenny',
  'sonia',
  'libby',
  'emma',
  'michelle',
  'samantha',
  'google uk english female',
  'google us english',
  'karen',
  'hazel',
  'zira',
];

/** Pick the smoothest, warmest English browser voice available (preferring Natural/Neural voices). */
export function selectWarmBrowserVoice(voices?: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  let list = voices;
  if (!list && hasSpeechSynthesis()) {
    try {
      list = window.speechSynthesis.getVoices() || [];
    } catch {
      list = [];
    }
  }
  if (!list || list.length === 0) return undefined;
  const english = list.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = english.length > 0 ? english : list;
  const score = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    let pts = 0;
    if (name.includes('natural') || name.includes('neural') || name.includes('online')) pts += 50;
    const prefIdx = WARM_VOICE_PREFERENCES.findIndex((p) => name.includes(p));
    if (prefIdx !== -1) pts += 40 - prefIdx;
    if (v.lang.toLowerCase().startsWith('en-us') || v.lang.toLowerCase().startsWith('en-gb')) pts += 5;
    return pts;
  };
  return [...pool].sort((a, b) => score(b) - score(a))[0];
}

export function getAvailableVoices(): VirtualVoiceOption[] {
  let systemVoices: SpeechSynthesisVoice[] = [];
  if (hasSpeechSynthesis()) {
    try {
      systemVoices = window.speechSynthesis.getVoices() || [];
    } catch {
      systemVoices = [];
    }
  }

  const englishVoices = systemVoices.filter((v) =>
    v.lang.toLowerCase().startsWith('en')
  );
  const warmVoice = selectWarmBrowserVoice(systemVoices);

  return CURATED_VOICES.map((preset, index) => {
    const matchedSystem =
      index === 0 && warmVoice ? warmVoice : englishVoices[index] ?? systemVoices[index];
    return {
      ...preset,
      systemVoiceName: matchedSystem?.name,
    };
  });
}

export function stopAllSpeech(): void {
  if (activeCancelFn) {
    const cancel = activeCancelFn;
    activeCancelFn = null;
    cancel();
    return;
  }
  if (hasSpeechSynthesis()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser speech synthesis cancel errors in sandboxed contexts
    }
  }
}

export function speakText(
  text: string,
  options: SpeakOptions = {},
  callbacks: SpeakCallbacks = {}
): SpeakHandle {
  // Supersede any in-flight utterance cleanly without throwing
  if (activeCancelFn) {
    const prevCancel = activeCancelFn;
    activeCancelFn = null;
    prevCancel();
  }

  const cleanText = text.trim();
  const rate = Math.min(Math.max(options.rate ?? 1, 0.7), 1.5);
  const baseDurationMs = options.fastPreview
    ? 220
    : Math.min(Math.max(cleanText.length * 38, 1200), 6500);
  const durationMs = Math.max(180, Math.round(baseDurationMs / rate));

  let settled = false;
  let progressIntervalId: ReturnType<typeof setInterval> | null = null;
  let watchdogTimerId: ReturnType<typeof setTimeout> | null = null;
  let resolvePromise: (res: SpeakResult) => void = () => {};

  const promise = new Promise<SpeakResult>((resolve) => {
    resolvePromise = resolve;
  });

  const cleanupTimers = () => {
    if (progressIntervalId !== null) {
      clearInterval(progressIntervalId);
      progressIntervalId = null;
    }
    if (watchdogTimerId !== null) {
      clearTimeout(watchdogTimerId);
      watchdogTimerId = null;
    }
  };

  const finish = (result: SpeakResult) => {
    if (settled) return;
    settled = true;
    cleanupTimers();
    if (activeCancelFn === cancel) {
      activeCancelFn = null;
    }

    if (result.cancelled) {
      if (hasSpeechSynthesis()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Safe no-op
        }
      }
      callbacks.onCancel?.();
    } else {
      callbacks.onProgress?.(1);
      callbacks.onComplete?.();
    }

    resolvePromise(result);
  };

  const cancel = () => {
    finish({ completed: false, cancelled: true });
  };

  activeCancelFn = cancel;

  if (!cleanText) {
    // Micro-tick completion for empty text so callers stay deterministic
    watchdogTimerId = setTimeout(() => {
      finish({ completed: true, cancelled: false });
    }, 10);
    return { cancel, promise };
  }

  const startedAt = Date.now();
  callbacks.onStart?.();
  callbacks.onProgress?.(0);

  progressIntervalId = setInterval(() => {
    if (settled) return;
    const elapsed = Date.now() - startedAt;
    const ratio = Math.min(elapsed / durationMs, 0.96);
    callbacks.onProgress?.(ratio);
  }, 60);

  // Trigger real Web Speech when available and unmuted
  let utteranceDispatched = false;
  if (!options.muted && !options.fastPreview && hasSpeechSynthesis()) {
    try {
      const utterance = new window.SpeechSynthesisUtterance(cleanText);
      const curated = getAvailableVoices();
      const selectedPreset = curated.find(
        (v) => v.label === options.voiceName || v.id === options.voiceName
      );
      utterance.rate = rate;
      utterance.pitch = selectedPreset?.pitch ?? 1.0;

      if (selectedPreset?.systemVoiceName) {
        const sysVoice = window.speechSynthesis
          .getVoices()
          .find((v) => v.name === selectedPreset.systemVoiceName);
        if (sysVoice) {
          utterance.voice = sysVoice;
        }
      }

      utterance.onend = () => {
        finish({ completed: true, cancelled: false });
      };
      utterance.onerror = () => {
        // Never reject on speech errors; let deterministic watchdog complete cleanly
      };

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
      utteranceDispatched = true;
    } catch {
      utteranceDispatched = false;
    }
  }

  // Deterministic duration watchdog guarantees completion even when headless Chromium
  // never fires utterance.onend or when muted / fastPreview is active.
  const watchdogMs = utteranceDispatched ? durationMs + 350 : durationMs;
  watchdogTimerId = setTimeout(() => {
    finish({ completed: true, cancelled: false });
  }, watchdogMs);

  return { cancel, promise };
}
