import { SelectDropdown } from '../ui/SelectDropdown';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Layers,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  CompetencyScores,
  FollowUpDepth,
  InterviewQuestion,
  InterviewTemplate,
} from '../../types/domain';
import { GradientButton } from '../layout/BrandPrimitives';

interface TemplateBuilderProps {
  templates: InterviewTemplate[];
  initialTemplateId?: string;
  onSaveTemplate: (template: InterviewTemplate) => boolean;
  onDeleteTemplate: (templateId: string) => boolean;
}

const COMPETENCY_OPTIONS: Array<{
  value: keyof CompetencyScores;
  label: string;
}> = [
  { value: 'technical', label: 'Technical Depth' },
  { value: 'communication', label: 'Communication Clarity' },
  { value: 'problemSolving', label: 'Problem Solving' },
  { value: 'roleAlignment', label: 'Role Alignment' },
];

function createEmptyQuestion(index: number): InterviewQuestion {
  return {
    id: `q-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    prompt: '',
    competency: 'technical',
    expectedSignals: ['structured reasoning', 'measurable impact'],
    timeLimitSec: 90,
  };
}

function cloneTemplate(tpl: InterviewTemplate): InterviewTemplate {
  return {
    ...tpl,
    questions: tpl.questions.map((q) => ({
      ...q,
      expectedSignals: [...q.expectedSignals],
    })),
  };
}

function createNewTemplateDraft(): InterviewTemplate {
  return {
    id: `tpl-custom-${Date.now().toString(36)}`,
    roleTitle: '',
    department: 'Engineering',
    seniority: 'Senior',
    location: 'Remote',
    followUpDepth: 'Standard',
    openPositions: 1,
    questions: [
      {
        id: `q-new-${Date.now().toString(36)}`,
        prompt:
          'Walk me through a high-impact system or workflow you designed end-to-end. What tradeoffs did you navigate?',
        competency: 'technical',
        expectedSignals: [
          'architecture tradeoffs',
          'measurable outcome',
          'edge-case handling',
        ],
        timeLimitSec: 90,
      },
    ],
  };
}

export function TemplateBuilder({
  templates,
  initialTemplateId,
  onSaveTemplate,
  onDeleteTemplate,
}: TemplateBuilderProps) {
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (
      initialTemplateId &&
      templates.some((t) => t.id === initialTemplateId)
    ) {
      return initialTemplateId;
    }
    return templates[0]?.id ?? '';
  });

  const [draft, setDraft] = useState<InterviewTemplate>(() => {
    const found =
      templates.find((t) => t.id === selectedId) ?? templates[0];
    return found ? cloneTemplate(found) : createNewTemplateDraft();
  });

  const [isNewDraft, setIsNewDraft] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // Sync if parent passes an explicit initialTemplateId (e.g. from Requisitions panel)
  useEffect(() => {
    if (
      initialTemplateId &&
      templates.some((t) => t.id === initialTemplateId)
    ) {
      const target = templates.find((t) => t.id === initialTemplateId)!;
      setSelectedId(target.id);
      setDraft(cloneTemplate(target));
      setIsNewDraft(false);
      setErrorMsg(null);
      setSaveSuccessMsg(null);
    }
  }, [initialTemplateId, templates]);

  // Reconcile selection if the active template was removed externally (e.g. Reset Demo Data or delete)
  useEffect(() => {
    if (
      !isNewDraft &&
      templates.length > 0 &&
      !templates.some((t) => t.id === selectedId)
    ) {
      const fallback = templates[0];
      setSelectedId(fallback.id);
      setDraft(cloneTemplate(fallback));
      setErrorMsg(null);
      setSaveSuccessMsg(null);
    }
  }, [isNewDraft, selectedId, templates]);

  const handleSelectExisting = (templateId: string) => {
    const found = templates.find((t) => t.id === templateId);
    if (!found) return;
    setSelectedId(found.id);
    setDraft(cloneTemplate(found));
    setIsNewDraft(false);
    setErrorMsg(null);
    setSaveSuccessMsg(null);
  };

  const handleStartNewTemplate = () => {
    const fresh = createNewTemplateDraft();
    setSelectedId(fresh.id);
    setDraft(fresh);
    setIsNewDraft(true);
    setErrorMsg(null);
    setSaveSuccessMsg(null);
  };

  const handleAddQuestion = () => {
    setDraft((prev) => ({
      ...prev,
      questions: [
        ...prev.questions,
        createEmptyQuestion(prev.questions.length + 1),
      ],
    }));
    setErrorMsg(null);
    setSaveSuccessMsg(null);
  };

  const handleRemoveQuestion = (questionId: string) => {
    if (draft.questions.length <= 1) return;
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== questionId),
    }));
    setErrorMsg(null);
    setSaveSuccessMsg(null);
  };

  const handleUpdateQuestion = (
    questionId: string,
    patch: Partial<InterviewQuestion>
  ) => {
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === questionId ? { ...q, ...patch } : q
      ),
    }));
    setErrorMsg(null);
    setSaveSuccessMsg(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaveSuccessMsg(null);

    if (!draft.roleTitle.trim()) {
      setErrorMsg('Role title is required before saving an interview template.');
      return;
    }

    if (draft.questions.length === 0) {
      setErrorMsg('At least 1 structured interview question is required.');
      return;
    }

    const emptyQuestionIdx = draft.questions.findIndex(
      (q) => !q.prompt.trim()
    );
    if (emptyQuestionIdx !== -1) {
      setErrorMsg(
        `Question ${emptyQuestionIdx + 1} needs a non-empty prompt before saving.`
      );
      return;
    }

    const saved = onSaveTemplate(draft);
    if (!saved) {
      setErrorMsg('Could not save template. Please verify all required fields.');
      return;
    }

    setIsNewDraft(false);
    setSelectedId(draft.id);
    setSaveSuccessMsg(
      'Template saved to Platform Store and immediately live in Candidate Studio.'
    );
  };

  const handleDeleteCurrent = () => {
    if (isNewDraft) {
      if (templates[0]) {
        handleSelectExisting(templates[0].id);
      }
      return;
    }
    if (templates.length <= 1) return;
    const deleted = onDeleteTemplate(selectedId);
    if (deleted) {
      const remaining = templates.filter((t) => t.id !== selectedId);
      if (remaining[0]) {
        handleSelectExisting(remaining[0].id);
      }
    }
  };

  const isSavedInStore =
    !isNewDraft && templates.some((t) => t.id === draft.id);

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-12">
      {/* Left Sidebar: Template Selector */}
      <aside className="min-w-0 lg:col-span-4 space-y-4">
        <div className="surface-card min-w-0 rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#281a1c]">
                Interview Templates
              </h2>
              <p className="text-xs text-[#705b5d]">
                Select a role track or author a new rubric
              </p>
            </div>
            <GradientButton
              size="sm"
              variant="primary"
              onClick={handleStartNewTemplate}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New
            </GradientButton>
          </div>

          <div className="space-y-2">
            {templates.map((tpl) => {
              const active = !isNewDraft && selectedId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleSelectExisting(tpl.id)}
                  className={`w-full min-w-0 rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                    active
                      ? 'border-[#aa2630] bg-[#eee5e2]/75 shadow-xs'
                      : 'border-[#c5a09b]/30 bg-[#f8f2f0]/70 hover:bg-white hover:border-[#c5a09b]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-bold text-[#281a1c] leading-snug">
                      {tpl.roleTitle}
                    </span>
                    <span className="shrink-0 rounded-full bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#514042] border border-[#c5a09b]/35 tabular-nums">
                      {tpl.questions.length} Qs
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#705b5d]">
                    <span>{tpl.department}</span>
                    <span>·</span>
                    <span>{tpl.followUpDepth}</span>
                    <span>·</span>
                    <span className="tabular-nums">
                      {tpl.openPositions} open
                    </span>
                  </div>
                </button>
              );
            })}

            {isNewDraft && (
              <div className="rounded-2xl border border-[#ca4148] bg-[#d1876d]/20 p-3.5">
                <span className="font-mono text-xs font-bold text-[#281a1c]">
                  Unsaved New Template Draft
                </span>
                <p className="mt-0.5 text-[11px] text-[#514042]">
                  {draft.roleTitle.trim() || 'Untitled Role Track'}
                </p>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Right Main Form: Role Metadata & Structured Questions */}
      <form
        onSubmit={handleSave}
        className="min-w-0 lg:col-span-8 space-y-5"
        noValidate
      >
        <div className="surface-card min-w-0 rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eee5e2] pb-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#eee5e2]">
                <Layers className="h-4 w-4 text-[#aa2630]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-lg font-bold text-[#281a1c]">
                  {isNewDraft
                    ? 'Create Interview Template'
                    : 'Edit Interview Template'}
                </h3>
                <p className="text-xs text-[#705b5d]">
                  Questions and adaptive follow-up depth sync immediately to Candidate Studio
                </p>
              </div>
            </div>

            {isSavedInStore && (
              <Link
                to={`/interview?role=${encodeURIComponent(draft.id)}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#c5a09b]/50 bg-white px-4 py-2 text-xs font-semibold text-[#281a1c] hover:bg-[#eee5e2] transition-colors"
              >
                Test in Candidate Studio
                <ExternalLink className="h-3.5 w-3.5 text-[#aa2630]" aria-hidden="true" />
              </Link>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-[#aa2630] bg-[#aa2630]/10 px-4 py-3 text-xs font-semibold text-[#281a1c]"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#aa2630]"
                aria-hidden="true"
              />
              <span>{errorMsg}</span>
            </div>
          )}

          {saveSuccessMsg && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#d1876d] bg-[#d1876d]/25 px-4 py-3 text-xs font-semibold text-[#281a1c]"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-[#aa2630]"
                  aria-hidden="true"
                />
                {saveSuccessMsg}
              </span>
              <Link
                to={`/interview?role=${encodeURIComponent(draft.id)}`}
                className="inline-flex items-center gap-1 font-bold text-[#aa2630] underline"
              >
                Launch in Candidate Studio
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          )}

          {/* Metadata Fields */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="tpl-role-title"
                className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#514042]"
              >
                Role Title *
              </label>
              <input
                id="tpl-role-title"
                type="text"
                required
                value={draft.roleTitle}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, roleTitle: e.target.value }));
                  setErrorMsg(null);
                  setSaveSuccessMsg(null);
                }}
                placeholder="e.g., Principal Distributed Systems Engineer (Go)"
                className="mt-1.5 w-full rounded-2xl border border-[#c5a09b]/45 bg-white px-4 py-2.5 text-sm text-[#281a1c] placeholder:text-[#705b5d] focus:border-[#aa2630] focus:ring-2 focus:ring-[#aa2630]/20 focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="tpl-department"
                className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#514042]"
              >
                Department
              </label>
              <input
                id="tpl-department"
                type="text"
                value={draft.department}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, department: e.target.value }))
                }
                className="mt-1.5 w-full rounded-2xl border border-[#c5a09b]/45 bg-white px-4 py-2.5 text-sm text-[#281a1c] focus:border-[#aa2630] focus:ring-2 focus:ring-[#aa2630]/20 focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="tpl-seniority"
                className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#514042]"
              >
                Seniority Level
              </label>
              <input
                id="tpl-seniority"
                type="text"
                value={draft.seniority}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, seniority: e.target.value }))
                }
                className="mt-1.5 w-full rounded-2xl border border-[#c5a09b]/45 bg-white px-4 py-2.5 text-sm text-[#281a1c] focus:border-[#aa2630] focus:ring-2 focus:ring-[#aa2630]/20 focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="tpl-location"
                className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#514042]"
              >
                Location
              </label>
              <input
                id="tpl-location"
                type="text"
                value={draft.location}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, location: e.target.value }))
                }
                className="mt-1.5 w-full rounded-2xl border border-[#c5a09b]/45 bg-white px-4 py-2.5 text-sm text-[#281a1c] focus:border-[#aa2630] focus:ring-2 focus:ring-[#aa2630]/20 focus:outline-none transition-colors"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="tpl-depth"
                  className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#514042]"
                >
                  Follow-Up Depth
                </label>
                <SelectDropdown id="tpl-depth" value={draft.followUpDepth} options={['Standard','Deep Technical'].map(v=>({value:v,label:v}))} onChange={v=>setDraft(prev=>({...prev,followUpDepth:v as FollowUpDepth}))}/>
              </div>

              <div>
                <label
                  htmlFor="tpl-open-positions"
                  className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#514042]"
                >
                  Open Seats
                </label>
                <input
                  id="tpl-open-positions"
                  type="number"
                  min={0}
                  max={99}
                  value={draft.openPositions}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      openPositions: Math.max(
                        0,
                        Number.parseInt(e.target.value || '0', 10) || 0
                      ),
                    }))
                  }
                  className="mt-1.5 w-full rounded-2xl border border-[#c5a09b]/45 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-[#281a1c] tabular-nums focus:border-[#aa2630] focus:ring-2 focus:ring-[#aa2630]/20 focus:outline-none transition-colors"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Structured Questions Section */}
        <div className="surface-card min-w-0 rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h4 className="font-display text-base font-bold text-[#281a1c]">
                Structured Questions ({draft.questions.length})
              </h4>
              <p className="text-xs text-[#705b5d]">
                Define competency tags, expected rubric signals, and time budgets
              </p>
            </div>
            <GradientButton
              size="sm"
              variant="secondary"
              onClick={handleAddQuestion}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Question
            </GradientButton>
          </div>

          <div className="space-y-4">
            {draft.questions.map((question, idx) => {
              const isOnlyQuestion = draft.questions.length <= 1;
              return (
                <div
                  key={question.id}
                  className="rounded-2xl border border-[#c5a09b]/35 bg-[#f8f2f0] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full bg-[#281a1c] px-3 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                      Question {idx + 1}
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      {isOnlyQuestion && (
                        <span className="font-mono text-[11px] font-medium text-[#705b5d]">
                          At least 1 question required
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={isOnlyQuestion}
                        onClick={() => handleRemoveQuestion(question.id)}
                        aria-label={`Remove Question ${idx + 1}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#c5a09b]/45 bg-white px-2.5 py-1 text-xs font-semibold text-[#514042] hover:border-[#aa2630] hover:text-[#aa2630] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`q-prompt-${question.id}`}
                      className="block font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#514042]"
                    >
                      AI Interviewer Prompt *
                    </label>
                    <textarea
                      id={`q-prompt-${question.id}`}
                      rows={2}
                      value={question.prompt}
                      onChange={(e) =>
                        handleUpdateQuestion(question.id, {
                          prompt: e.target.value,
                        })
                      }
                      placeholder="Enter the spoken question the AI interviewer will ask…"
                      className="mt-1 w-full rounded-xl border border-[#c5a09b]/45 bg-white p-3 text-sm text-[#281a1c] placeholder:text-[#705b5d] focus:border-[#aa2630] focus:ring-2 focus:ring-[#aa2630]/20 focus:outline-none transition-colors"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-4">
                      <label
                        htmlFor={`q-comp-${question.id}`}
                        className="block font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#514042]"
                      >
                        Competency Tag
                      </label>
                      <SelectDropdown id={`q-comp-${question.id}`} value={question.competency} options={COMPETENCY_OPTIONS.map(opt=>({value:opt.value,label:opt.label}))} onChange={v=>handleUpdateQuestion(question.id,{competency:v as keyof CompetencyScores})}/>
                    </div>

                    <div className="sm:col-span-5">
                      <label
                        htmlFor={`q-signals-${question.id}`}
                        className="block font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#514042]"
                      >
                        Expected Signals (comma-separated)
                      </label>
                      <input
                        id={`q-signals-${question.id}`}
                        type="text"
                        value={question.expectedSignals.join(', ')}
                        onChange={(e) =>
                          handleUpdateQuestion(question.id, {
                            expectedSignals: e.target.value
                              .split(',')
                              .map((s) => s.trimStart()),
                          })
                        }
                        placeholder="e.g., p99 latency, backpressure, load test"
                        className="mt-1 w-full rounded-xl border border-[#c5a09b]/45 bg-white px-3 py-2 text-xs text-[#281a1c] placeholder:text-[#705b5d] focus:border-[#aa2630] focus:ring-2 focus:ring-[#aa2630]/20 focus:outline-none transition-colors"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`q-time-${question.id}`}
                        className="block font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#514042]"
                      >
                        Time Limit (sec)
                      </label>
                      <input
                        id={`q-time-${question.id}`}
                        type="number"
                        min={30}
                        max={300}
                        step={15}
                        value={question.timeLimitSec}
                        onChange={(e) =>
                          handleUpdateQuestion(question.id, {
                            timeLimitSec: Math.max(
                              30,
                              Number.parseInt(e.target.value || '90', 10) || 90
                            ),
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-[#c5a09b]/45 bg-white px-3 py-2 font-mono text-xs font-semibold text-[#281a1c] tabular-nums focus:border-[#aa2630] focus:ring-2 focus:ring-[#aa2630]/20 focus:outline-none transition-colors"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eee5e2] pt-4">
            <button
              type="button"
              disabled={!isNewDraft && templates.length <= 1}
              onClick={handleDeleteCurrent}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#c5a09b]/45 bg-white px-4 py-2 text-xs font-semibold text-[#514042] hover:border-[#aa2630] hover:text-[#aa2630] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {isNewDraft ? 'Discard Draft' : 'Delete Template'}
            </button>

            <div className="flex flex-wrap items-center gap-3">
              {isSavedInStore && (
                <Link
                  to={`/interview?role=${encodeURIComponent(draft.id)}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#c5a09b]/50 bg-[#f8f2f0] px-4 py-2.5 text-xs font-semibold text-[#281a1c] hover:bg-[#eee5e2] transition-colors"
                >
                  Test in Candidate Studio
                  <ExternalLink className="h-3.5 w-3.5 text-[#aa2630]" aria-hidden="true" />
                </Link>
              )}
              <GradientButton type="submit" variant="primary" size="md">
                <Save className="h-4 w-4" aria-hidden="true" />
                Save Interview Template
              </GradientButton>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
