import { CheckCircle2, FileText, GitBranch, ShieldCheck } from 'lucide-react';
import type {
  CompetencyScores,
  InterviewQuestion,
  TranscriptTurn,
} from '../../types/domain';

export interface LiveTranscriptPanelProps {
  turns: TranscriptTurn[];
  currentQuestion: InterviewQuestion;
  questions: InterviewQuestion[];
  isFollowUp: boolean;
}

const COMPETENCY_LABELS: Record<keyof CompetencyScores, string> = {
  technical: 'Technical Depth',
  communication: 'Communication',
  problemSolving: 'Problem Solving',
  roleAlignment: 'Role Alignment',
};

const MODE_LABELS: Record<TranscriptTurn['responseMode'], string> = {
  tts: 'Type-to-Speech',
  voice: 'Mic Dictation',
  'edited-tts': 'Edited TTS',
};

export function LiveTranscriptPanel({
  turns,
  currentQuestion,
  questions,
  isFollowUp,
}: LiveTranscriptPanelProps) {
  const coveredCompetencies = new Set<keyof CompetencyScores>();
  turns.forEach((turn) => {
    const q = questions[turn.questionIndex];
    if (q) {
      coveredCompetencies.add(q.competency);
    }
  });

  return (
    <aside className="space-y-5 min-w-0">
      {/* Rubric Coverage Card */}
      <div className="surface-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#aa2630]" aria-hidden="true" />
            <h3 className="font-display text-sm sm:text-base font-bold text-[#281a1c]">
              Live Rubric Coverage
            </h3>
          </div>
          <span className="rounded-full bg-[#f8f2f0] border border-[#c5a09b]/35 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#514042] tabular-nums">
            {turns.length} Turn{turns.length === 1 ? '' : 's'} Logged
          </span>
        </div>

        <div className="rounded-2xl bg-[#f8f2f0] border border-[#c5a09b]/25 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#281a1c]">
              Active Competency:{' '}
              <span className="font-bold text-[#aa2630]">
                {COMPETENCY_LABELS[currentQuestion.competency]}
              </span>
            </span>
            {isFollowUp && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#d1876d]/35 px-2 py-0.5 font-mono text-[10px] font-bold text-[#281a1c]">
                <GitBranch className="h-3 w-3" aria-hidden="true" />
                Adaptive Probe
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {currentQuestion.expectedSignals.map((sig) => (
              <span
                key={sig}
                className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#c5a09b]/35 px-2.5 py-1 font-mono text-[11px] font-medium text-[#514042]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#c5a09b]" />
                {sig}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(COMPETENCY_LABELS) as Array<keyof CompetencyScores>).map(
            (key) => {
              const isEvaluated = coveredCompetencies.has(key);
              const isCurrent = currentQuestion.competency === key;
              return (
                <div
                  key={key}
                  className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                    isEvaluated
                      ? 'border-[#d1876d]/70 bg-[#d1876d]/20 text-[#281a1c]'
                      : isCurrent
                        ? 'border-[#c5a09b] bg-white text-[#281a1c] shadow-2xs'
                        : 'border-[#eee5e2] bg-[#f8f2f0] text-[#705b5d]'
                  }`}
                >
                  <span className="truncate">{COMPETENCY_LABELS[key]}</span>
                  <span className="ml-1.5 shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider">
                    {isEvaluated ? '✓' : isCurrent ? 'Live' : 'Pending'}
                  </span>
                </div>
              );
            }
          )}
        </div>

        <p className="text-[11px] leading-relaxed text-[#705b5d]">
          Semantic rubric check only · Zero biometric or facial emotion
          inference.
        </p>
      </div>

      {/* Scrollable Transcript Log */}
      <div className="surface-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#aa2630]" aria-hidden="true" />
            <h3 className="font-display text-sm sm:text-base font-bold text-[#281a1c]">
              Live Interview Transcript
            </h3>
          </div>
        </div>

        {turns.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#c5a09b]/45 bg-[#f8f2f0]/70 p-6 text-center space-y-2">
            <p className="text-xs font-semibold text-[#281a1c]">
              No responses recorded yet
            </p>
            <p className="text-xs text-[#705b5d] leading-relaxed">
              Submit your first TTS or voice response on the left to populate
              your live evaluated transcript.
            </p>
          </div>
        ) : (
          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {turns.map((turn, idx) => (
              <div
                key={turn.id}
                className={`rounded-2xl border border-[#c5a09b]/30 border-l-[3px] ${
                  turn.isFollowUp ? 'border-l-[#c5a09b]' : 'border-l-[#d1876d]'
                } bg-[#f8f2f0] p-4 space-y-2.5`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-[#281a1c] px-2.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                      Turn {idx + 1}
                    </span>
                    {turn.isFollowUp && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#d1876d]/35 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#281a1c]">
                        <GitBranch className="h-2.5 w-2.5" aria-hidden="true" />
                        Adaptive Follow-Up
                      </span>
                    )}
                    <span className="rounded-full bg-white border border-[#c5a09b]/35 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#514042]">
                      {MODE_LABELS[turn.responseMode]}
                    </span>
                  </div>
                  <span className="rounded-md bg-white border border-[#c5a09b]/30 px-2 py-0.5 font-mono text-xs font-bold text-[#aa2630] tabular-nums">
                    {turn.turnScore}/100
                  </span>
                </div>

                <p className="text-xs font-semibold text-[#281a1c] leading-snug">
                  {turn.question}
                </p>

                <p className="rounded-xl bg-white p-3 text-xs leading-relaxed text-[#514042] border border-[#eee5e2]">
                  “{turn.candidateAnswer}”
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#705b5d]">
                  <span className="inline-flex items-center gap-1 font-medium text-[#281a1c]">
                    <CheckCircle2
                      className="h-3 w-3 shrink-0 text-[#aa2630]"
                      aria-hidden="true"
                    />
                    {turn.rubricSignal}
                  </span>
                  <span className="font-mono tabular-nums">{turn.durationSeconds}s</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
