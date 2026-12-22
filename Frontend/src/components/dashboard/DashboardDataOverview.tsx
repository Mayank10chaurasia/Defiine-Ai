import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  Pencil,
} from 'lucide-react';
import {
  CompanyLogo,
  ProfileCompletion,
  getProfileCompletion,
  type SettingsSection,
} from '../profile/AccountProfileEditor';
import { CandidateAvatar } from '../profile/ImageFraming';
import { RecordAvatar } from '../recruiter/RecordAvatar';
import { useProfile } from '../../context/ProfileContext';
import type { CandidateRecord, InterviewTemplate, RequisitionSummary } from '../../types/domain';
import { jobPostingState } from '../../utils/jobPosting';

export type DashboardViewMode = 'workspace' | 'overview';

export function useDashboardView(storageKey: string) {
  const [view, setView] = useState<DashboardViewMode>(() => {
    try {
      return localStorage.getItem(storageKey) === 'overview' ? 'overview' : 'workspace';
    } catch {
      return 'workspace';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, view);
    } catch {
      // Ignore storage errors in restricted browsing contexts.
    }
  }, [storageKey, view]);

  return [view, setView] as const;
}

export function DashboardViewToggle({
  value,
  onChange,
}: {
  value: DashboardViewMode;
  onChange: (next: DashboardViewMode) => void;
}) {
  const options: { id: DashboardViewMode; label: string; Icon: typeof LayoutGrid }[] = [
    { id: 'workspace', label: 'Workspace', Icon: LayoutGrid },
    { id: 'overview', label: 'Overview', Icon: BarChart3 },
  ];

  return (
    <div
      className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-1"
      role="group"
      aria-label="Dashboard view"
    >
      {options.map(({ id, label, Icon }) => {
        const active = value === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(id)}
            className={`inline-flex cursor-pointer items-center gap-2 min-h-[46px] rounded-[5px] px-4 py-2.5 text-[14px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#aa2630] ${
              active
                ? 'bg-[#aa2630] text-white'
                : 'text-[var(--ws-muted)] hover:bg-[var(--ws-subtle)] hover:text-[var(--ws-text)]'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

function getInitials(value: string, fallback = 'C') {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  return parts
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

function formatScheduleDate(value?: string) {
  if (!value) return 'Date to be confirmed';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date to be confirmed';
  return `${date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  })} IST`;
}

function formatShortDate(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

function StatCard({
  label,
  value,
  meta,
  actionLabel,
  onClick,
}: {
  label: string;
  value: number | string;
  meta: string;
  actionLabel: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-w-0 cursor-pointer flex-col items-start justify-between gap-4 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5 text-left transition-colors hover:border-[var(--ws-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#aa2630]"
    >
      <div className="w-full space-y-2.5">
        <span className="block text-[14px] font-semibold text-[var(--ws-text)]">{label}</span>
        <strong className="block text-[32px] leading-[1.1] font-bold tracking-[-0.03em] tabular-nums text-[var(--ws-text)]">
          {value}
        </strong>
        <span className="block text-[13px] leading-[1.45] text-[var(--ws-muted)]">{meta}</span>
      </div>
      <span className="text-[13px] font-bold text-[var(--ws-text)] group-hover:underline group-hover:underline-offset-4">
        {actionLabel}
      </span>
    </button>
  );
}

const PIPELINE_BAR_STAGES: {
  key: string;
  label: string;
  match: (c: CandidateRecord) => boolean;
}[] = [
  { key: 'new', label: 'New applications', match: (c) => c.status === 'New' },
  { key: 'screening', label: 'Screening passed', match: (c) => c.status === 'Screening passed' },
  { key: 'interviewed', label: 'Interviewed', match: (c) => c.status === 'AI Interviewed' },
  {
    key: 'shortlisted',
    label: 'Shortlisted / advanced',
    match: (c) => c.status === 'Shortlisted' || c.status === 'Advanced',
  },
  { key: 'hired', label: 'Hired', match: (c) => c.status === 'Hired' },
  { key: 'rejected', label: 'Rejected', match: (c) => c.status === 'Rejected' },
];

const STATUS_TEXT_CLASS: Record<CandidateRecord['status'], string> = {
  New: 'text-amber-700 dark:text-amber-300',
  'Screening passed': 'text-[var(--ws-text)]',
  'AI Interviewed': 'text-[#2359ae] dark:text-[#9dc5ff]',
  Shortlisted: 'text-[#087047] dark:text-[#81dfb2]',
  Advanced: 'text-[#7243a2] dark:text-[#d3afff]',
  Hired: 'text-[var(--ws-text)]',
  Rejected: 'text-[#ae2533] dark:text-[#ff989f]',
};

function PipelineBarList({
  rows,
  total,
}: {
  rows: { key: string; label: string; count: number }[];
  total: number;
}) {
  return (
    <ul className="space-y-4">
      {rows.map((stage) => {
        const pct = total > 0 ? (stage.count / total) * 100 : 0;
        return (
          <li
            key={stage.key}
            className="grid grid-cols-[minmax(120px,170px)_minmax(0,1fr)_28px] items-center gap-3 text-[13px] max-[480px]:grid-cols-[minmax(0,1fr)_28px]"
          >
            <span className="text-[var(--ws-muted)]">{stage.label}</span>
            <div className="h-[7px] w-full overflow-hidden rounded-full bg-[var(--ws-subtle)] max-[480px]:col-span-2 max-[480px]:row-start-2">
              <div
                className="h-full rounded-full bg-[#b4232c] transition-all duration-300"
                style={{ width: `${stage.count > 0 ? Math.max(pct, 3) : 0}%` }}
              />
            </div>
            <span className="text-right font-bold tabular-nums text-[var(--ws-text)] max-[480px]:col-start-2 max-[480px]:row-start-1">
              {stage.count}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function RecruiterDataOverview({
  companyName,
  requisitions,
  candidates,
  onOpenProfile,
  onEditProfile,
  onNavigate,
  onOpenInterview,
}: {
  companyName: string;
  requisitions: RequisitionSummary[];
  candidates: CandidateRecord[];
  onOpenProfile: () => void;
  onEditProfile: () => void;
  onNavigate: (tab: 'jobs' | 'candidates' | 'interviews') => void;
  onOpenInterview: (candidate: CandidateRecord, trigger: HTMLElement | null) => void;
}) {
  const openRoles = requisitions.filter((r) => r.openPositions > 0).length;
  const openPositions = requisitions.reduce((sum, r) => sum + r.openPositions, 0);
  const newCount = candidates.filter((c) => c.status === 'New').length;
  const progressedCount = candidates.filter(
    (c) => c.status === 'Shortlisted' || c.status === 'Advanced'
  ).length;

  const upcomingInterviews = useMemo(
    () =>
      candidates
        .filter((c) => c.interviewSchedule && !c.interviewedAt && c.status !== 'Rejected')
        .sort((a, b) =>
          (a.interviewSchedule?.startsAt || '').localeCompare(b.interviewSchedule?.startsAt || '')
        ),
    [candidates]
  );

  const stageRows = useMemo(
    () =>
      PIPELINE_BAR_STAGES.map((stage) => ({
        key: stage.key,
        label: stage.label,
        count: candidates.filter(stage.match).length,
      })),
    [candidates]
  );

  const companyInitials = getInitials(companyName, 'C');

  return (
    <div className="space-y-4">
      {/* Full-width clickable profile summary row */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4 transition-colors hover:border-[var(--ws-muted)]">
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 rounded-[8px] p-1 text-left transition-colors hover:bg-[var(--ws-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#aa2630]"
        >
          <span className="shrink-0 [&_.profile-logo-preview]:!h-12 [&_.profile-logo-preview]:!w-12 [&_.profile-logo-preview]:!rounded-[10px] [&_.profile-logo-preview]:!border [&_.profile-logo-preview]:!border-[var(--ws-border)] [&_.profile-logo-preview]:!bg-[var(--ws-subtle)] [&_.profile-logo-preview]:!text-[16px] [&_.profile-logo-preview]:!font-bold [&_.profile-logo-preview]:!text-[var(--ws-text)] [&_.profile-logo-preview_img]:!rounded-[9px]">
            <CompanyLogo fallback={companyInitials} />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-[17px] font-bold text-[var(--ws-text)]">{companyName}</h2>
            <p className="text-[13px] text-[var(--ws-muted)]">Company profile</p>
          </div>
        </button>

        <button
          type="button"
          onClick={onEditProfile}
          className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-[7px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 py-2 text-[13px] font-semibold text-[var(--ws-text)] transition-colors hover:bg-[var(--ws-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#aa2630]"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Edit profile</span>
        </button>
      </div>

      {/* Four statistic cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open roles"
          value={openRoles}
          meta={`${openPositions} open position${openPositions === 1 ? '' : 's'} across requisitions`}
          actionLabel="View jobs"
          onClick={() => onNavigate('jobs')}
        />
        <StatCard
          label="New applications"
          value={newCount}
          meta={`${candidates.length} total candidate application${candidates.length === 1 ? '' : 's'}`}
          actionLabel="Review applications"
          onClick={() => onNavigate('candidates')}
        />
        <StatCard
          label="Shortlisted or advanced"
          value={progressedCount}
          meta={
            candidates.length > 0
              ? `${Math.round((progressedCount / candidates.length) * 100)}% of applications`
              : 'No applications yet'
          }
          actionLabel="Open pipeline"
          onClick={() => onNavigate('candidates')}
        />
        <StatCard
          label="Scheduled interviews"
          value={upcomingInterviews.length}
          meta={
            upcomingInterviews.length > 0
              ? 'Upcoming rounds scheduled'
              : 'No interviews scheduled'
          }
          actionLabel="View interviews"
          onClick={() => onNavigate('interviews')}
        />
      </div>

      {/* Two side-by-side panels */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section
          aria-labelledby="recruiter-overview-pipeline-title"
          className="flex min-w-0 flex-col rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5"
        >
          <div className="mb-5 flex items-baseline justify-between gap-3">
            <h2
              id="recruiter-overview-pipeline-title"
              className="text-[17px] font-bold text-[var(--ws-text)]"
            >
              Application pipeline
            </h2>
            <span className="shrink-0 text-[13px] text-[var(--ws-muted)] tabular-nums">
              {candidates.length} {candidates.length === 1 ? 'application' : 'applications'}
            </span>
          </div>

          <PipelineBarList rows={stageRows} total={candidates.length} />
        </section>

        <section
          aria-labelledby="recruiter-overview-interviews-title"
          className="flex min-w-0 flex-col rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5"
        >
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2
              id="recruiter-overview-interviews-title"
              className="text-[17px] font-bold text-[var(--ws-text)]"
            >
              Upcoming interviews
            </h2>
            <span className="shrink-0 text-[13px] text-[var(--ws-muted)] tabular-nums">
              {upcomingInterviews.length} scheduled
            </span>
          </div>

          {upcomingInterviews.length === 0 ? (
            <p className="py-4 text-[14px] text-[var(--ws-muted)]">
              No upcoming interviews are scheduled.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--ws-border)]">
              {upcomingInterviews.slice(0, 6).map((candidate) => (
                <li key={candidate.id} className="py-1.5 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={(e) => onOpenInterview(candidate, e.currentTarget)}
                    className="flex w-full cursor-pointer flex-wrap items-center gap-3 rounded-[8px] px-2.5 py-2.5 text-left transition-colors duration-150 hover:bg-[var(--ws-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#aa2630]"
                  >
                    <RecordAvatar name={candidate.name} applicationId={candidate.id} />
                    <div className="min-w-[160px] flex-1">
                      <p className="text-[14px] font-bold text-[var(--ws-text)]">
                        {candidate.name}
                      </p>
                      <p className="mt-0.5 text-[13px] leading-[1.45] text-[var(--ws-muted)]">
                        {candidate.roleTitle} · Round {candidate.interviewRound || 1}
                      </p>
                    </div>
                    <span className="shrink-0 text-[12px] font-medium whitespace-nowrap tabular-nums text-[var(--ws-muted)]">
                      {formatScheduleDate(candidate.interviewSchedule?.startsAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export function CandidateDataOverview({
  candidateName,
  candidateInitials,
  templates,
  appliedJobs,
  myRecords,
  upcomingJobs,
  completedRecords,
  onOpenProfile,
  onEditProfile,
  onNavigate,
  onOpenApplication,
}: {
  candidateName: string;
  candidateInitials: string;
  templates: InterviewTemplate[];
  appliedJobs: InterviewTemplate[];
  myRecords: CandidateRecord[];
  upcomingJobs: InterviewTemplate[];
  completedRecords: {
    id: string;
    roleId: string;
    roleTitle: string;
    round: number;
    overallScore: number;
    completedAt: string;
    duration?: number;
  }[];
  onOpenProfile: () => void;
  onEditProfile: (section?: SettingsSection) => void;
  onNavigate: (tab: 'browse' | 'applied' | 'upcoming' | 'history') => void;
  onOpenApplication: (roleId: string) => void;
}) {
  const { profile } = useProfile();
  const [completionExpanded, setCompletionExpanded] = useState(false);

  const completion = getProfileCompletion(
    profile?.candidate,
    Boolean(profile?.resume),
    Boolean(profile?.photo)
  );
  const showCompletion = Boolean(profile) && completion.percentage < 100;

  const availableJobsCount = templates.filter((job) => jobPostingState(job) === 'active').length;
  const progressedCount = myRecords.filter(
    (record) => record.status === 'Shortlisted' || record.status === 'Advanced'
  ).length;

  const stageRows = useMemo(
    () =>
      PIPELINE_BAR_STAGES.map((stage) => ({
        key: stage.key,
        label: stage.label,
        count: myRecords.filter(stage.match).length,
      })),
    [myRecords]
  );

  const recentApplications = useMemo(
    () => [...myRecords].sort((a, b) => (b.appliedAt || '').localeCompare(a.appliedAt || '')).slice(0, 5),
    [myRecords]
  );

  return (
    <div className="space-y-4">
      {/* Full-width profile summary row + expandable existing ProfileCompletion checklist */}
      <div className="rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-4 p-4">
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex min-w-[200px] flex-1 cursor-pointer items-center gap-4 rounded-[8px] p-1 text-left transition-colors hover:bg-[var(--ws-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#aa2630]"
          >
            <span className="shrink-0 [&_.profile-logo-preview]:!h-12 [&_.profile-logo-preview]:!w-12 [&_.profile-logo-preview]:!text-[16px]">
              <CandidateAvatar fallback={candidateInitials} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-[17px] font-bold text-[var(--ws-text)]">
                {candidateName}
              </h2>
              <p className="text-[13px] text-[var(--ws-muted)]">Candidate profile</p>
            </div>
          </button>

          {showCompletion && (
            <button
              type="button"
              aria-expanded={completionExpanded}
              aria-controls="overview-profile-completion-panel"
              onClick={() => setCompletionExpanded((prev) => !prev)}
              className="flex w-full min-w-[200px] cursor-pointer flex-col gap-1.5 rounded-[8px] px-3 py-2 text-left transition-colors hover:bg-[var(--ws-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#aa2630] sm:w-[230px]"
            >
              <div className="flex w-full items-center justify-between gap-3 text-[13px]">
                <span className="font-medium text-[var(--ws-text)]">Profile completion</span>
                <span className="inline-flex items-center gap-1 font-bold tabular-nums text-[var(--ws-text)]">
                  <span>{completion.percentage}%</span>
                  {completionExpanded ? (
                    <ChevronUp className="h-3.5 w-3.5 text-[var(--ws-muted)]" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-[var(--ws-muted)]" aria-hidden="true" />
                  )}
                </span>
              </div>
              <progress
                className="profile-progress"
                value={completion.percentage}
                max={100}
                aria-label="Profile completion"
                style={{ '--p-bg': 'var(--ws-border)' } as CSSProperties}
              />
            </button>
          )}

          <button
            type="button"
            onClick={() => onEditProfile('basic')}
            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-[7px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 py-2 text-[13px] font-semibold text-[var(--ws-text)] transition-colors hover:bg-[var(--ws-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#aa2630]"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Edit profile</span>
          </button>
        </div>

        {showCompletion && completionExpanded && profile && (
          <div
            id="overview-profile-completion-panel"
            className="border-t border-[var(--ws-border)] p-4"
          >
            <div className="profile-overview !max-w-none !gap-0">
              <ProfileCompletion
                candidate={profile.candidate}
                hasResume={Boolean(profile.resume)}
                hasPhoto={Boolean(profile.photo)}
                onEdit={(section) => onEditProfile(section)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Four statistic cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Available jobs"
          value={availableJobsCount}
          meta="Open roles accepting applications"
          actionLabel="Find jobs"
          onClick={() => onNavigate('browse')}
        />
        <StatCard
          label="Submitted applications"
          value={appliedJobs.length}
          meta={
            myRecords[0] ? `Latest: ${myRecords[0].roleTitle}` : 'No applications submitted yet'
          }
          actionLabel="View applications"
          onClick={() => onNavigate('applied')}
        />
        <StatCard
          label="Applications progressed"
          value={progressedCount}
          meta="Shortlisted or advanced to next stage"
          actionLabel="View applications"
          onClick={() => onNavigate('applied')}
        />
        <StatCard
          label="Upcoming interviews"
          value={upcomingJobs.length}
          meta={
            completedRecords.length > 0
              ? `${completedRecords.length} completed interview${completedRecords.length === 1 ? '' : 's'}`
              : 'No completed interviews yet'
          }
          actionLabel="View interviews"
          onClick={() => onNavigate('upcoming')}
        />
      </div>

      {/* Two side-by-side panels */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section
          aria-labelledby="candidate-overview-progress-title"
          className="flex min-w-0 flex-col gap-5 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2
              id="candidate-overview-progress-title"
              className="text-[17px] font-bold text-[var(--ws-text)]"
            >
              Application progress
            </h2>
            <span className="shrink-0 text-[13px] text-[var(--ws-muted)] tabular-nums">
              {myRecords.length} {myRecords.length === 1 ? 'application' : 'applications'}
            </span>
          </div>

          {myRecords.length === 0 ? (
            <p className="py-2 text-[14px] text-[var(--ws-muted)]">
              You have not submitted any applications yet.
            </p>
          ) : (
            <>
              <PipelineBarList rows={stageRows} total={myRecords.length} />

              {recentApplications.length > 0 && (
                <div className="border-t border-[var(--ws-border)] pt-4">
                  <div className="mb-2 flex items-baseline justify-between gap-3">
                    <h3 className="text-[13px] font-bold text-[var(--ws-text)]">
                      Recent applications
                    </h3>
                    <button
                      type="button"
                      onClick={() => onNavigate('applied')}
                      className="cursor-pointer text-[12px] font-semibold text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:underline hover:underline-offset-4"
                    >
                      View all
                    </button>
                  </div>
                  <ul className="divide-y divide-[var(--ws-border)]">
                    {recentApplications.map((record) => (
                      <li key={record.id} className="py-1 first:pt-0 last:pb-0">
                        <button
                          type="button"
                          onClick={() => onOpenApplication(record.roleId)}
                          className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[8px] px-2.5 py-2 text-left transition-colors duration-150 hover:bg-[var(--ws-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#aa2630]"
                        >
                          <div className="min-w-0">
                            <p className="text-[14px] font-semibold text-[var(--ws-text)]">
                              {record.roleTitle}
                            </p>
                            <p className="text-[12px] text-[var(--ws-muted)]">
                              <span className={`font-semibold ${STATUS_TEXT_CLASS[record.status]}`}>
                                {record.status}
                              </span>
                              {record.appliedAt ? ` · Applied ${formatShortDate(record.appliedAt)}` : ''}
                            </p>
                          </div>
                          {typeof record.atsScore === 'number' && (
                            <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[#287853] dark:text-[#9ad8af]">
                              ATS {Math.round(record.atsScore)}%
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </section>

        <section
          aria-labelledby="candidate-overview-interviews-title"
          className="flex min-w-0 flex-col gap-5 rounded-[12px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2
              id="candidate-overview-interviews-title"
              className="text-[17px] font-bold text-[var(--ws-text)]"
            >
              Upcoming interviews
            </h2>
            <span className="shrink-0 text-[13px] text-[var(--ws-muted)] tabular-nums">
              {upcomingJobs.length} scheduled
            </span>
          </div>

          {upcomingJobs.length === 0 ? (
            <p className="text-[14px] text-[var(--ws-muted)]">No upcoming interviews scheduled.</p>
          ) : (
            <ul className="divide-y divide-[var(--ws-border)]">
              {upcomingJobs.slice(0, 4).map((job) => {
                const record = myRecords.find((r) => r.roleId === job.id);
                return (
                  <li key={job.id} className="py-1.5 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => onNavigate('upcoming')}
                      className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 rounded-[8px] px-2.5 py-2.5 text-left transition-colors duration-150 hover:bg-[var(--ws-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#aa2630]"
                    >
                      <div className="min-w-[160px] flex-1">
                        <p className="text-[14px] font-bold text-[var(--ws-text)]">
                          {job.roleTitle}
                        </p>
                        <p className="mt-0.5 text-[13px] text-[var(--ws-muted)]">
                          Round {record?.interviewRound || 1}
                          {record?.interviewSchedule?.durationMinutes
                            ? ` · ${record.interviewSchedule.durationMinutes} min`
                            : ''}
                        </p>
                      </div>
                      <span className="shrink-0 text-[12px] font-medium whitespace-nowrap tabular-nums text-[var(--ws-muted)]">
                        {formatScheduleDate(record?.interviewSchedule?.startsAt)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="border-t border-[var(--ws-border)] pt-4">
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <h3 className="text-[13px] font-bold text-[var(--ws-text)]">Interview history</h3>
              {completedRecords.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="cursor-pointer text-[12px] font-semibold text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:underline hover:underline-offset-4"
                >
                  View history
                </button>
              )}
            </div>
            {completedRecords.length === 0 ? (
              <p className="text-[13px] text-[var(--ws-muted)]">No completed interviews yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--ws-border)]">
                {completedRecords.slice(0, 4).map((item) => (
                  <li key={item.id} className="py-1 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => onNavigate('history')}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[8px] px-2.5 py-2 text-left transition-colors duration-150 hover:bg-[var(--ws-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#aa2630]"
                    >
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[var(--ws-text)]">
                          {item.roleTitle}
                        </p>
                        <p className="text-[12px] text-[var(--ws-muted)]">
                          Round {item.round} · {formatShortDate(item.completedAt)}
                        </p>
                      </div>
                      <span className="shrink-0 text-[13px] font-bold tabular-nums text-[#287853] dark:text-[#9ad8af]">
                        {Math.round(item.overallScore)}/100
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

