import { MobileTabSelect } from '../ui/MobileTabSelect';
import { passedScreening } from '../../utils/screening';
import { WorkspacePageHeading } from './WorkspacePageHeading';
import { useEffect, useRef, useState } from 'react';
import { CalendarClock, CalendarDays, Clock, History, Search, X } from 'lucide-react';
import type { CandidateRecord, CompetencyScores, InterviewTemplate, TranscriptTurn } from '../../types/domain';
import { JobCompanyLogo, useJobCompany } from './JobCompanyDetails';
import './candidate-interviews.css';
import './application-journey.css';

export function canStartInterview(record?: CandidateRecord) {
  if (!record || record.interviewedAt || record.interviewTerminatedAt || record.status === 'Rejected' || record.status === 'Hired') return false;
  return passedScreening(record) && (!!record.interviewSchedule || (record.interviewRound || 1) === 1);
}

type Filter = 'all' | 'upcoming' | 'history';
type Completed = {
  id: string;
  roleId: string;
  roleTitle: string;
  round: number;
  overallScore: number;
  completedAt: string;
  summary: string;
  duration?: number;
  scores?: CompetencyScores;
  transcript?: TranscriptTurn[];
};
type Row = {
  id: string;
  roleId: string;
  roleTitle: string;
  department?: string;
  round: number;
  at: string;
  duration?: number;
  status: string;
  summary?: string;
  score?: number;
  scores?: CompetencyScores;
  transcript?: TranscriptTurn[];
  job?: InterviewTemplate;
};

const COMPETENCIES: Array<{ key: keyof CompetencyScores; label: string }> = [
  { key: 'technical', label: 'Technical depth' },
  { key: 'communication', label: 'Communication' },
  { key: 'problemSolving', label: 'Problem solving' },
  { key: 'roleAlignment', label: 'Role alignment' },
];

const dateParts = (value: string) => {
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return { day: '—', month: '', label: 'Date unavailable', time: '' };
  return {
    day: d.toLocaleDateString('en-IN', { day: '2-digit', timeZone: 'Asia/Kolkata' }),
    month: d.toLocaleDateString('en-IN', { month: 'short', timeZone: 'Asia/Kolkata' }),
    label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }),
    time: d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) + ' IST',
  };
};

function CompletedInterviewModal({
  row,
  token,
  preview,
  onClose,
}: {
  row: Row;
  token: string;
  preview: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const company = useJobCompany(row.roleId, token, preview);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  const dates = dateParts(row.at);
  const transcript = row.transcript ?? [];
  return (
    <dialog
      ref={ref}
      className="applied-status-modal revised-application-status candidate-interview-detail-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-label="Interview details"
    >
      <header>
        <h2>Interview details</h2>
        <button type="button" onClick={onClose} aria-label="Close interview details">
          <X size={21} />
        </button>
      </header>
      <div className="applied-modal-body">
        <div className="applied-top">
          <JobCompanyLogo logo={company.logo} name={company.data?.name} />
          <div className="applied-identity">
            <h3>{row.roleTitle}</h3>
            <p>{company.data?.name || 'Hiring organization'}</p>
          </div>
        </div>
        <section className="application-status-summary">
          <div className="application-status-summary-head">
            <div>
              <span>Round {row.round} · Video interview</span>
              <h3>{row.status}</h3>
            </div>
            <time>
              {dates.label}
              {dates.time ? ' · ' + dates.time : ''}
            </time>
          </div>
          {row.duration != null && <p>Duration: {row.duration} min</p>}
        </section>
        {row.score != null && (
          <section className="application-screening-summary" data-decision="accepted">
            <header>
              <div>
                <h3>Interview scorecard</h3>
                <p>{row.summary || 'Completed interview evaluation'}</p>
              </div>
              <strong>
                {Math.round(row.score)}
                <small>%</small>
              </strong>
            </header>
            <div
              className="application-screening-track"
              role="meter"
              aria-label="Interview score"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(row.score)}
            >
              <i style={{ width: Math.min(100, Math.max(0, row.score)) + '%' }} />
            </div>
            {row.scores && (
              <div className="grid gap-2 mt-3">
                {COMPETENCIES.map(({ key, label }) => {
                  const val = Math.round(row.scores![key]);
                  return (
                    <div key={key} className="grid grid-cols-[120px_minmax(0,1fr)_44px] items-center gap-3 text-[13px]">
                      <span className="text-[var(--ws-muted)]">{label}</span>
                      <span className="application-screening-track m-0!">
                        <i style={{ width: Math.min(100, Math.max(0, val)) + '%' }} />
                      </span>
                      <strong className="text-right tabular-nums">{val}%</strong>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
        {transcript.length > 0 && (
          <section className="grid gap-2.5">
            <h3 className="text-[16px] font-bold">Interview transcript</h3>
            {transcript.map((turn, idx) => (
              <article key={turn.id} className="candidate-interview-detail-turn">
                <header>
                  <strong>Turn {idx + 1}</strong>
                  <span className="text-[12px] text-[var(--ws-muted)]">{turn.durationSeconds}s response</span>
                </header>
                <div className="grid gap-1">
                  <span className="candidate-interview-detail-speaker">AI interviewer</span>
                  <p>{turn.question}</p>
                </div>
                <div className="grid gap-1">
                  <span className="candidate-interview-detail-speaker">Your response</span>
                  <p>{turn.candidateAnswer}</p>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
      <footer>
        <button type="button" className="profile-outline-button" onClick={onClose}>
          Close
        </button>
      </footer>
    </dialog>
  );
}

function InterviewRow({
  row,
  token,
  preview,
  onJoin,
  onViewDetails,
  query,
}: {
  row: Row;
  token: string;
  preview: boolean;
  onJoin: (job: InterviewTemplate) => void;
  onViewDetails: (row: Row) => void;
  query: string;
}) {
  const company = useJobCompany(row.roleId, token, preview);
  const dates = dateParts(row.at);
  if (
    query &&
    !company.loading &&
    ![row.roleTitle, row.department, company.data?.name, row.status, String(row.round), dates.label]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(query)
  )
    return null;
  return (
    <article className="candidate-interview-row">
      <div className="candidate-interview-main">
        <div className="candidate-interview-identity">
          <JobCompanyLogo logo={company.logo} name={company.data?.name} />
          <div>
            <h3>{row.roleTitle}</h3>
            <p>{[company.data?.name || 'Hiring organization', row.department].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        <p className="candidate-interview-round">Round {row.round} · Video interview</p>
        <p className="candidate-interview-round candidate-interview-status">
          {row.status}
          {row.duration != null && (
            <>
              {' '}
              · <Clock size={14} aria-hidden="true" /> {row.duration} min
            </>
          )}
        </p>
        {row.summary && <p className="candidate-interview-summary">{row.summary}</p>}
      </div>
      <div className="candidate-interview-timing">
        <CalendarDays size={15} aria-hidden="true" />
        {row.at ? dates.label : 'Available now'} {dates.time && '· ' + dates.time}
      </div>
      <div className="candidate-interview-actions">
        {row.job ? (
          <button type="button" className="browse-apply-button" onClick={() => onJoin(row.job!)}>
            {row.at ? 'Join interview' : 'Start Interview'}
          </button>
        ) : row.score != null ? (
          <>
            <strong className="candidate-interview-score">{row.score}%</strong>
            <button type="button" className="profile-outline-button" onClick={() => onViewDetails(row)}>
              View details
            </button>
          </>
        ) : null}
      </div>
    </article>
  );
}

export function CandidateInterviews({
  filter,
  onFilter,
  jobs,
  records,
  completed,
  token,
  onJoin,
}: {
  filter: Filter;
  onFilter: (filter: Filter) => void;
  jobs: InterviewTemplate[];
  records: CandidateRecord[];
  completed: Completed[];
  token: string;
  onJoin: (job: InterviewTemplate) => void;
}) {
  const [search, setSearch] = useState('');
  const [selectedRow, setSelectedRow] = useState<Row | null>(null);
  const preview = import.meta.env.VITE_APPROVED_PREVIEW === 'true' && token.startsWith('preview-');
  const upcoming: Row[] = jobs
    .flatMap((job) => {
      const rec = records.find((r) => r.roleId === job.id);
      if (!rec || !canStartInterview(rec)) return [];
      return [
        {
          id: 'upcoming:' + rec.id,
          roleId: job.id,
          roleTitle: job.roleTitle,
          department: job.department,
          round: rec.interviewRound || 1,
          at: rec.interviewSchedule?.startsAt || '',
          duration: rec.interviewSchedule?.durationMinutes,
          status: rec.interviewSchedule ? 'Interview scheduled' : 'ATS passed',
          job,
        },
      ];
    })
    .sort((a, b) => (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0));
  const history: Row[] = completed.map((rec) => ({
    id: 'history:' + rec.id,
    roleId: rec.roleId,
    roleTitle: rec.roleTitle,
    round: rec.round,
    at: rec.completedAt,
    status: 'Interview completed',
    duration: rec.duration,
    summary: rec.summary,
    score: rec.overallScore,
    scores: rec.scores,
    transcript: rec.transcript,
  }));
  const rows = filter === 'all' ? [...upcoming, ...history] : filter === 'upcoming' ? upcoming : history;
  const query = search.trim().toLowerCase();
  return (
    <section className="candidate-interviews-page">
      <WorkspacePageHeading
        section="interviews"
        title="Interviews"
        description="Manage upcoming interviews and view your completed interview history."
      />
      <div className="applied-stats candidate-interviews-stats">
        {[
          { label: 'All interviews', count: upcoming.length + history.length, Icon: CalendarDays },
          { label: 'Upcoming', count: upcoming.length, Icon: CalendarClock },
          { label: 'History', count: history.length, Icon: History },
        ].map(({ label, count, Icon }) => (
          <div key={label}>
            <p>
              <Icon size={18} aria-hidden="true" />
              {label}
            </p>
            <strong>{count}</strong>
          </div>
        ))}
      </div>
      <MobileTabSelect label="Interview filters" value={filter} options={([['all','All',upcoming.length+history.length],['upcoming','Upcoming',upcoming.length],['history','History',history.length]] as const).map(([value,label,count])=>({value,label:label+' ('+count+')'}))} onChange={onFilter}/>
      <nav className="browse-collection-tabs responsive-desktop-tabs" aria-label="Interview filters">
        {(
          [
            ['all', 'All', upcoming.length + history.length],
            ['upcoming', 'Upcoming', upcoming.length],
            ['history', 'History', history.length],
          ] as const
        ).map(([value, label, count]) => (
          <button type="button" key={value} aria-pressed={filter === value} onClick={() => onFilter(value)}>
            {label}
            <small>{count}</small>
          </button>
        ))}
      </nav>
      <label className="browse-search">
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          aria-label="Search interviews"
          placeholder="Search interviews"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <div className="candidate-interview-list">
        {rows.length ? (
          rows.map((row) => (
            <InterviewRow
              key={row.id}
              row={row}
              token={token}
              preview={preview}
              onJoin={onJoin}
              onViewDetails={setSelectedRow}
              query={query}
            />
          ))
        ) : (
          <p className="candidate-interviews-empty">No interviews in this view.</p>
        )}
      </div>
      {selectedRow && (
        <CompletedInterviewModal
          row={selectedRow}
          token={token}
          preview={preview}
          onClose={() => setSelectedRow(null)}
        />
      )}
    </section>
  );
}
