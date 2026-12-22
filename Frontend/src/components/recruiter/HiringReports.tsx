import { SelectDropdown } from '../ui/SelectDropdown';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import type {
  CandidateRecord,
  CandidateStatus,
  InterviewTemplate,
  CompetencyScores,
} from '../../types/domain';
import { RecordAvatar } from './RecordAvatar';
import { StatusPill } from '../layout/BrandPrimitives';
import {
  atsScoreDistribution,
  completedInterviewRounds,
  computeRecruitmentInsights,
  interviewOutcomeDistribution,
  meanScore,
  recruitmentActivitySeries,
  roundPerformanceSeries,
} from '../../utils/recruitmentReports';

const filterLabelClass =
  'grid gap-[6px] flex-[0_1_220px] min-w-[min(100%,180px)] text-[13px] text-[var(--ws-muted,#555)] max-[540px]:flex-[1_1_100%] max-[540px]:min-w-0';
const reportTableClass =
  'w-full border-collapse text-left text-[13px] whitespace-nowrap [&_th]:text-[12px] [&_th]:font-semibold [&_th]:text-[var(--ws-muted,#555)] [&_th]:px-[12px] [&_th]:py-[13px] [&_th]:border-b [&_th]:border-[var(--ws-border,#ddd)] [&_td]:px-[12px] [&_td]:py-[13px] [&_td]:border-b [&_td]:border-[var(--ws-border,#ddd)] [&_tbody_tr:hover]:bg-[var(--ws-subtle,#f4f4f4)] [&_td:last-child]:tabular-nums';
const stages: CandidateStatus[] = [
  'New',
  'Screening passed',
  'AI Interviewed',
  'Shortlisted',
  'Advanced',
  'Hired',
  'Rejected',
];
const competencies: { key: keyof CompetencyScores; label: string }[] = [
  { key: 'technical', label: 'Technical depth' },
  { key: 'communication', label: 'Communication' },
  { key: 'problemSolving', label: 'Problem solving' },
  { key: 'roleAlignment', label: 'Role alignment' },
];
const DATE_RANGE_OPTIONS = [
  { value: 'all', label: 'All time' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last 12 months' },
];
const percent = (n: number | null) => (n === null ? '—' : n + '%');
const formatDays = (d: number | null) =>
  d === null ? '—' : d < 1 ? `${Math.round(d * 24)}h` : `${d}d`;

function useWorkspaceDark(ref: React.RefObject<HTMLElement | null>): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const shell = ref.current?.closest('.workspace-shell') as HTMLElement | null;
    if (!shell) return;
    const read = () => setDark(shell.getAttribute('data-theme') === 'dark');
    read();
    const obs = new MutationObserver(read);
    obs.observe(shell, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, [ref]);
  return dark;
}

function csvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function HiringReports({
  candidates,
  templates,
  onReview,
}: {
  candidates: CandidateRecord[];
  templates: InterviewTemplate[];
  onReview: (id: string, trigger: HTMLElement | null) => void;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const dark = useWorkspaceDark(sectionRef);
  const [role, setRole] = useState('all');
  const [round, setRound] = useState('all');
  const [dateRange, setDateRange] = useState('all');

  const chartTheme = useMemo(
    () => ({
      primary: dark ? '#c93842' : '#aa2630',
      secondary: dark ? '#f5f5f5' : '#191919',
      muted: dark ? '#bdbdbd' : '#5e5e5e',
      positive: dark ? '#81dfb2' : '#087047',
      grid: dark ? '#383838' : '#e5e5e5',
      surface: dark ? '#222222' : '#ffffff',
      border: dark ? '#414141' : '#dcdcdc',
      text: dark ? '#f5f5f5' : '#191919',
    }),
    [dark]
  );

  const tooltipStyle = useMemo(
    () => ({
      backgroundColor: chartTheme.surface,
      border: `1px solid ${chartTheme.border}`,
      borderRadius: 8,
      color: chartTheme.text,
      fontSize: 12,
      boxShadow: 'none',
    }),
    [chartTheme]
  );

  const cutoffMs = useMemo(() => {
    if (dateRange === 'all') return null;
    const days = Number(dateRange);
    return Number.isFinite(days) ? Date.now() - days * 86400000 : null;
  }, [dateRange]);

  const roles = useMemo(
    () =>
      new Map([
        ...templates.filter((t) => !t.draft).map((t) => [t.id, t.roleTitle] as const),
        ...candidates.map((c) => [c.roleId, c.roleTitle] as const),
      ]),
    [templates, candidates]
  );

  const records = useMemo(
    () =>
      candidates.filter((c) => {
        if (role !== 'all' && c.roleId !== role) return false;
        if (cutoffMs !== null) {
          const applied = Date.parse(c.appliedAt);
          if (!Number.isFinite(applied) || applied < cutoffMs) return false;
        }
        return true;
      }),
    [candidates, role, cutoffMs]
  );

  const allRounds = useMemo(
    () =>
      completedInterviewRounds(
        candidates.filter((c) => role === 'all' || c.roleId === role)
      ).filter((r) => {
        if (cutoffMs === null) return true;
        const done = Date.parse(r.completedAt);
        return Number.isFinite(done) && done >= cutoffMs;
      }),
    [candidates, role, cutoffMs]
  );

  const roundOptions = useMemo(
    () => [...new Set(allRounds.map((r) => r.round))].sort((a, b) => a - b),
    [allRounds]
  );
  const rounds = allRounds.filter((r) => round === 'all' || String(r.round) === round);
  const hired = records.filter((c) => c.status === 'Hired').length;
  const reviewed = new Set(allRounds.map((r) => r.applicationId)).size;

  const activity = useMemo(
    () => recruitmentActivitySeries(records, rounds),
    [records, rounds]
  );
  const atsDist = useMemo(() => atsScoreDistribution(records), [records]);
  const roundPerf = useMemo(() => roundPerformanceSeries(allRounds), [allRounds]);
  const outcomes = useMemo(
    () => interviewOutcomeDistribution(records, rounds),
    [records, rounds]
  );
  const insights = useMemo(
    () => computeRecruitmentInsights(records, allRounds),
    [records, allRounds]
  );

  const outcomeColor = (kind: string) => {
    if (kind === 'completed') return chartTheme.positive;
    if (kind === 'scheduled') return chartTheme.secondary;
    if (kind === 'rescheduled') return chartTheme.muted;
    return chartTheme.primary;
  };

  const handleExportCsv = () => {
    const header = [
      'Candidate',
      'Email',
      'Role',
      'Status',
      'Applied At',
      'ATS Score',
      'Interview Score',
      'Interview Completed At',
    ];
    const rows = records.map((c) => [
      c.name,
      c.email,
      c.roleTitle,
      c.status,
      c.appliedAt,
      typeof c.atsScore === 'number' ? Math.round(c.atsScore) : '',
      c.interviewedAt ? Math.round(c.overallScore) : '',
      c.interviewedAt || '',
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map(csvCell).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `define-ai-reports-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasFilters = role !== 'all' || round !== 'all' || dateRange !== 'all';

  return (
    <section ref={sectionRef} className="hiring-reports grid gap-5 min-w-0">
      {/* 1. Filters (existing role & round + new date range + CSV export) */}
      <div className="hiring-report-filters flex items-end flex-wrap gap-[14px] [&_.define-select]:w-full [&_.define-select]:min-w-0 [&_.define-select-trigger]:w-full [&_.define-select-trigger]:min-h-[44px]! [&_.define-select-trigger]:px-[14px]! [&_.define-select-trigger]:py-[10px]! [&_.define-select-trigger]:text-[14px]!">
        <label className={filterLabelClass}>
          Job role
          <SelectDropdown
            ariaLabel="Job role"
            value={role}
            onChange={(v) => {
              setRole(v);
              setRound('all');
            }}
            options={[
              { value: 'all', label: 'All roles' },
              ...Array.from(roles, ([value, label]) => ({ value, label })),
            ]}
          />
        </label>
        <label className={filterLabelClass}>
          Interview results
          <SelectDropdown
            ariaLabel="Interview results"
            value={round}
            onChange={setRound}
            options={[
              { value: 'all', label: 'All rounds' },
              ...roundOptions.map((n) => ({ value: String(n), label: 'Round ' + n })),
            ]}
          />
        </label>
        <label className={filterLabelClass}>
          Date range
          <SelectDropdown
            ariaLabel="Date range"
            value={dateRange}
            onChange={setDateRange}
            options={DATE_RANGE_OPTIONS}
          />
        </label>
        <div className="flex items-center gap-2 ml-auto max-[540px]:ml-0 max-[540px]:w-full">
          {hasFilters && (
            <button
              type="button"
              className="profile-outline-button"
              onClick={() => {
                setRole('all');
                setRound('all');
                setDateRange('all');
              }}
            >
              Clear filters
            </button>
          )}
          <button
            type="button"
            className="profile-outline-button inline-flex items-center gap-2"
            onClick={handleExportCsv}
            disabled={!records.length}
          >
            <Download size={15} aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      {/* 2. Original five summary cards */}
      <div className="workspace-metrics grid-cols-[repeat(auto-fit,minmax(140px,1fr))]!">
        {[
          ['Applications', records.length],
          ['Interviewed applicants', reviewed],
          ['Completed rounds', rounds.length],
          ['Hired', hired],
          ['Average recorded score', percent(meanScore(rounds.map((r) => r.overallScore)))],
        ].map(([label, value]) => (
          <div className="workspace-metric" key={label}>
            <p className="workspace-metric-label">{label}</p>
            <p className="workspace-metric-value">{value}</p>
          </div>
        ))}
      </div>

      {/* 3. Original Application stages & Competency results */}
      <div className="workspace-report-grid">
        <section className="workspace-report-card min-w-0">
          <h2>Application stages</h2>
          <p>Current status of applications for the selected role.</p>
          {stages.map((stage) => {
            const count = records.filter((c) => c.status === stage).length;
            return (
              <div
                className="workspace-report-row grid-cols-[minmax(100px,1fr)_minmax(50px,1fr)_46px]!"
                key={stage}
              >
                <StatusPill status={stage} />
                <span className="workspace-report-track">
                  <i style={{ width: (records.length ? (count / records.length) * 100 : 0) + '%' }} />
                </span>
                <strong>{count}</strong>
              </div>
            );
          })}
        </section>
        <section className="workspace-report-card min-w-0">
          <h2>Competency results</h2>
          <p>Average of saved results for selected interview rounds.</p>
          {competencies.map(({ key, label }) => (
            <div
              className="workspace-report-row grid-cols-[minmax(100px,1fr)_minmax(50px,1fr)_46px]!"
              key={key}
            >
              <span>{label}</span>
              <span className="workspace-report-track">
                <i style={{ width: (meanScore(rounds.map((r) => r.scores[key])) ?? 0) + '%' }} />
              </span>
              <strong>{percent(meanScore(rounds.map((r) => r.scores[key])))}</strong>
            </div>
          ))}
        </section>
      </div>

      {/* 4. Recruitment activity line graph (full width) */}
      <section className="workspace-report-card min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2>Recruitment activity</h2>
            <p className="text-[13px] text-[var(--ws-muted)] mt-1">
              Applications received and interviews completed over time.
            </p>
          </div>
          <div className="flex items-center gap-4 text-[12px] text-[var(--ws-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <i
                className="inline-block w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: chartTheme.primary }}
              />
              Applications
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i
                className="inline-block w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: chartTheme.secondary }}
              />
              Interviews
            </span>
          </div>
        </div>
        {activity.length ? (
          <div className="h-[250px] w-full mt-4 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={activity} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid stroke={chartTheme.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: chartTheme.muted, fontSize: 12 }}
                  axisLine={{ stroke: chartTheme.grid }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: chartTheme.muted, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Line
                  type="monotone"
                  dataKey="applications"
                  name="Applications"
                  stroke={chartTheme.primary}
                  strokeWidth={2}
                  dot={{ r: 3, fill: chartTheme.primary }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="interviews"
                  name="Interviews"
                  stroke={chartTheme.secondary}
                  strokeWidth={2}
                  dot={{ r: 3, fill: chartTheme.secondary }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="text-[13px] text-[var(--ws-muted)] mt-4">
            No dated application or interview activity matches these filters.
          </p>
        )}
      </section>

      {/* 5. ATS score distribution & Interview round performance (2-column row) */}
      <div className="workspace-report-grid">
        <section className="workspace-report-card min-w-0">
          <h2>ATS score distribution</h2>
          <p>
            {atsDist.totalScored > 0
              ? `Based on ${atsDist.totalScored} ${atsDist.totalScored === 1 ? 'candidate' : 'candidates'} with recorded ATS scores.`
              : 'Only candidates with recorded ATS screening scores are included.'}
          </p>
          {atsDist.totalScored > 0 ? (
            <div className="h-[230px] w-full mt-4 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={atsDist.buckets}
                  margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid stroke={chartTheme.grid} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="range"
                    tick={{ fill: chartTheme.muted, fontSize: 12 }}
                    axisLine={{ stroke: chartTheme.grid }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: chartTheme.muted, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: dark ? '#ffffff0a' : '#00000008' }} />
                  <Bar dataKey="count" name="Candidates" radius={[4, 4, 0, 0]} maxBarSize={42}>
                    {atsDist.buckets.map((b) => (
                      <Cell
                        key={b.range}
                        fill={b.positive ? chartTheme.positive : chartTheme.primary}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-[13px] text-[var(--ws-muted)] mt-4">
              No ATS screening scores are recorded for the selected filters.
            </p>
          )}
        </section>

        <section className="workspace-report-card min-w-0">
          <h2>Interview round performance</h2>
          <p>Average recorded score out of 100 for completed rounds.</p>
          {roundPerf.length ? (
            <div className="mt-2">
              {roundPerf.map((item) => (
                <div
                  className="workspace-report-row grid-cols-[minmax(90px,120px)_minmax(50px,1fr)_64px]!"
                  key={item.round}
                >
                  <span>
                    {item.label}{' '}
                    <small className="text-[var(--ws-muted)]">({item.count})</small>
                  </span>
                  <span className="workspace-report-track">
                    <i
                      style={{
                        width: Math.min(100, Math.max(0, item.avgScore)) + '%',
                        backgroundColor: chartTheme.positive,
                      }}
                    />
                  </span>
                  <strong
                    className="text-right tabular-nums"
                    style={{ color: chartTheme.positive }}
                  >
                    {item.avgScore}
                    <small className="font-normal text-[11px]">/100</small>
                  </strong>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-[var(--ws-muted)] mt-4">
              No completed interview round scores match these filters.
            </p>
          )}
        </section>
      </div>

      {/* 6. Interview outcomes doughnut chart */}
      <section className="workspace-report-card min-w-0">
        <h2>Interview outcomes</h2>
        <p>Distribution of recorded interview statuses supported by current application data.</p>
        {outcomes.total > 0 ? (
          <div className="mt-4 flex flex-wrap items-center gap-8 max-[540px]:gap-4">
            <div className="relative h-[200px] w-[200px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={outcomes.slices}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={88}
                    paddingAngle={outcomes.slices.length > 1 ? 2 : 0}
                    stroke={chartTheme.surface}
                    strokeWidth={2}
                  >
                    {outcomes.slices.map((s) => (
                      <Cell key={s.name} fill={outcomeColor(s.kind)} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <strong className="text-[28px] font-bold leading-none text-[var(--ws-text)] tabular-nums">
                  {outcomes.total}
                </strong>
                <span className="mt-1 text-[11px] text-[var(--ws-muted)]">
                  {outcomes.total === 1 ? 'Interview' : 'Interviews'}
                </span>
              </div>
            </div>
            <ul className="grid gap-2.5 min-w-[180px] flex-1 max-w-[360px]">
              {outcomes.slices.map((s) => {
                const share = outcomes.total ? Math.round((s.value / outcomes.total) * 100) : 0;
                return (
                  <li
                    key={s.name}
                    className="flex items-center justify-between gap-3 text-[13px]"
                  >
                    <span className="inline-flex items-center gap-2 text-[var(--ws-text)]">
                      <i
                        className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: outcomeColor(s.kind) }}
                      />
                      {s.name}
                    </span>
                    <span className="tabular-nums text-[var(--ws-muted)]">
                      <strong className="text-[var(--ws-text)] font-semibold">{s.value}</strong> ({share}%)
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <p className="text-[13px] text-[var(--ws-muted)] mt-4">
            No interview outcomes recorded for the selected filters.
          </p>
        )}
      </section>

      {/* 7. Original Activity by role table */}
      <section className="workspace-report-card min-w-0">
        <h2>Activity by role</h2>
        {Array.from(roles).filter(([id]) => role === 'all' || role === id).length ? (
          <div
            className="hiring-report-table overflow-auto min-w-0"
            role="region"
            aria-label="Activity by role"
            tabIndex={0}
          >
            <table className={reportTableClass}>
              <thead>
                <tr>
                  <th>Role</th>
                  <th>Applications</th>
                  <th>Interviewed applicants</th>
                  <th>Completed rounds</th>
                  <th>Hired</th>
                </tr>
              </thead>
              <tbody>
                {Array.from(roles)
                  .filter(([id]) => role === 'all' || role === id)
                  .map(([id, title]) => {
                    const list = records.filter((c) => c.roleId === id);
                    const results = allRounds.filter((r) => r.roleId === id);
                    return (
                      <tr key={id}>
                        <td>{title}</td>
                        <td>{list.length}</td>
                        <td>{new Set(results.map((r) => r.applicationId)).size}</td>
                        <td>{results.length}</td>
                        <td>{list.filter((c) => c.status === 'Hired').length}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No role activity matches these filters.</p>
        )}
      </section>

      {/* 8. Original Completed interview rounds table */}
      <section className="workspace-report-card min-w-0">
        <h2>Completed interview rounds</h2>
        <p>Includes archived rounds. No score is calculated for an incomplete interview.</p>
        {rounds.length ? (
          <div
            className="hiring-report-table overflow-auto min-w-0"
            role="region"
            aria-label="Completed interview rounds"
            tabIndex={0}
          >
            <table className={reportTableClass}>
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Role</th>
                  <th>Round</th>
                  <th>Completed</th>
                  <th>Recorded score</th>
                </tr>
              </thead>
              <tbody>
                {rounds.map((r) => (
                  <tr key={r.applicationId + ':' + r.round}>
                    <td>
                      <button
                        type="button"
                        className="profile-text-button report-candidate-identity"
                        onClick={(e) => onReview(r.applicationId, e.currentTarget)}
                      >
                        <RecordAvatar name={r.name} applicationId={r.applicationId} />
                        <span>{r.name}</span>
                      </button>
                    </td>
                    <td>{r.roleTitle}</td>
                    <td>{r.round}</td>
                    <td>{new Date(r.completedAt).toLocaleString()}</td>
                    <td>{percent(r.overallScore)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No completed rounds match these filters.</p>
        )}
      </section>

      {/* 9. Recruitment insights (statistical only, zero fabricated data) */}
      <section className="workspace-report-card min-w-0">
        <h2>Recruitment insights</h2>
        <p>Calculated directly from recorded application and interview timestamps.</p>
        <dl className="mt-4 grid grid-cols-3 gap-x-6 gap-y-4 max-[760px]:grid-cols-2 max-[480px]:grid-cols-1">
          <div className="min-w-0">
            <dt className="text-[12px] text-[var(--ws-muted)]">Avg. time to shortlist</dt>
            <dd className="mt-1 text-[20px] font-bold text-[var(--ws-text)] tabular-nums">
              {formatDays(insights.avgDaysToShortlist)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[12px] text-[var(--ws-muted)]">Avg. time to interview</dt>
            <dd className="mt-1 text-[20px] font-bold text-[var(--ws-text)] tabular-nums">
              {formatDays(insights.avgDaysToInterview)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[12px] text-[var(--ws-muted)]">Avg. time to hire</dt>
            <dd className="mt-1 text-[20px] font-bold text-[var(--ws-text)] tabular-nums">
              {formatDays(insights.avgDaysToHire)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[12px] text-[var(--ws-muted)]">Application-to-hire rate</dt>
            <dd className="mt-1 text-[20px] font-bold text-[var(--ws-text)] tabular-nums">
              {percent(insights.conversionRate)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[12px] text-[var(--ws-muted)]">Interview completion rate</dt>
            <dd className="mt-1 text-[20px] font-bold text-[var(--ws-text)] tabular-nums">
              {percent(insights.interviewCompletionRate)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[12px] text-[var(--ws-muted)]">Largest active stage</dt>
            <dd className="mt-1 text-[16px] font-semibold text-[var(--ws-text)]">
              {insights.bottleneckStage
                ? `${insights.bottleneckStage.stage} (${insights.bottleneckStage.count})`
                : '—'}
            </dd>
          </div>
        </dl>
      </section>
    </section>
  );
}
