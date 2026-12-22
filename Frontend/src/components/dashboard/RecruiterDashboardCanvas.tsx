import { RecordAvatar } from '../recruiter/RecordAvatar';
import { SelectDropdown } from '../ui/SelectDropdown';
import { StatusPill } from '../layout/BrandPrimitives';
import { useMemo, useState } from 'react';
import type { CandidateRecord, CandidateStatus, RequisitionSummary } from '../../types/domain';
import { DashboardGrid, DataTableCard, MetricCard, StatusListCard, TrendCard, type MetricDelta, type StatusItem, type TableColumn, type Tone, type TrendPoint } from './DashboardCards';

const DAY = 86_400_000;
const utcDay = (value: string | number) => Math.floor(new Date(value).getTime() / DAY);
const number = new Intl.NumberFormat('en-IN');
const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const series = [{ label: 'Applications', style: 'solid' }, { label: 'Interviews completed', style: 'dashed' }] as const;
const stages: { status: CandidateStatus; title: string; description: string; tone: Tone }[] = [
  { status: 'New', title: 'Pending review', description: 'New applications', tone: 'warning' },
  { status: 'Screening passed', title: 'Screening passed', description:'Reviewed by hiring team',tone:'positive' },
  { status: 'Hired', title: 'Hired', description:'Final hiring decision',tone:'positive' },
  { status: 'AI Interviewed', title: 'AI interviewed', description: 'Awaiting a decision', tone: 'neutral' },
  { status: 'Shortlisted', title: 'Shortlisted', description: 'Qualified for review', tone: 'positive' },
  { status: 'Advanced', title: 'Advanced', description: 'Moved to next stage', tone: 'positive' },
  { status: 'Rejected', title: 'Rejected', description: 'Not progressing', tone: 'negative' },
];

function countInRange(candidates: readonly CandidateRecord[], field: 'appliedAt' | 'interviewedAt', start: number, end: number) {
  return candidates.reduce((sum, c) => {
    const value = c[field];
    const date = value ? utcDay(value) : NaN;
    return sum + Number(date >= start && date < end);
  }, 0);
}
function delta(current: number, previous: number, days: number): MetricDelta {
  const diff = current - previous;
  return { value: diff === 0 ? 'No change' : (diff > 0 ? '+' : '−') + number.format(Math.abs(diff)), tone: diff > 0 ? 'positive' : diff < 0 ? 'negative' : 'neutral', comparison: 'vs. previous ' + days + ' days' };
}
export function makeTrend(candidates: readonly CandidateRecord[], days: 7 | 30 | 90, now: number): TrendPoint[] {
  const end = utcDay(now) + 1;
  const start = end - days;
  const interval = days === 7 ? 1 : days === 30 ? 5 : 15;
  return Array.from({ length: days / interval }, (_, i) => {
    const first = start + i * interval, last = first + interval;
    const label = interval === 1 ? shortDate.format(first * DAY) : shortDate.format(first * DAY) + '–' + shortDate.format((last - 1) * DAY);
    return { label, values: [countInRange(candidates, 'appliedAt', first, last), countInRange(candidates, 'interviewedAt', first, last)] };
  });
}

export function RecruiterDashboardCanvas({ candidates, visibleCandidates, requisitions, onReview, onViewAll }: {
  candidates: readonly CandidateRecord[]; visibleCandidates: readonly CandidateRecord[]; requisitions: readonly RequisitionSummary[]; onReview: (id: string) => void; onViewAll: () => void;
}) {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [now] = useState(() => Date.now());
  const end = utcDay(now) + 1, start = end - days;
  const applications = countInRange(candidates, 'appliedAt', start, end);
  const interviews = countInRange(candidates, 'interviewedAt', start, end);
  const openJobs = requisitions.filter(r => r.openPositions > 0);
  const seats = openJobs.reduce((sum, r) => sum + r.openPositions, 0);
  const shortlisted = candidates.filter(c => c.status === 'Shortlisted' || c.status === 'Advanced').length;
  const evaluated = candidates.filter(c => c.interviewedAt && Number.isFinite(c.overallScore));
  const average = evaluated.length ? Math.round(evaluated.reduce((sum, c) => sum + c.overallScore, 0) / evaluated.length) : null;
  const points = useMemo(() => makeTrend(visibleCandidates, days, now), [visibleCandidates, days, now]);
  const totalsTrend = useMemo(() => makeTrend(candidates, days, now), [candidates, days, now]);
  const recent = useMemo(() => [...visibleCandidates].sort((a, b) => new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime()).slice(0, 6), [visibleCandidates]);
  const items: StatusItem[] = stages.map(stage => ({ id: stage.status, title: stage.title, description: stage.description, tone: stage.tone, value: number.format(candidates.filter(c => c.status === stage.status).length) }));
  const columns: TableColumn<CandidateRecord>[] = [
    { key: 'candidate', title: 'Candidate', render: c => <span className="record-identity"><RecordAvatar name={c.name} applicationId={c.id}/><span>{c.name}<span className="dc-table-secondary">{c.email}</span></span></span> },
    { key: 'role', title: 'Role', render: c => c.roleTitle },
    { key: 'date', title: 'Applied', render: c => { const date = new Date(c.appliedAt); return Number.isFinite(date.getTime()) ? <time dateTime={c.appliedAt}>{shortDate.format(date)}</time> : '—'; } },
    { key: 'score', title: 'Score', numeric: true, render: c => c.interviewedAt ? c.overallScore + '%' : '—' },
    { key: 'status', title: 'Status', render: c => <StatusPill status={c.status} /> },
    { key: 'action', title: 'Action', numeric: true, render: c => <button type="button" className="dc-text-button" onClick={() => onReview(c.id)} aria-label={'Review ' + c.name}>Review</button> },
  ];
  return <DashboardGrid>
    <section className="dc-metrics" aria-label="Hiring overview">
    <MetricCard title="Active jobs" metric={number.format(openJobs.length)} delta={{ value: number.format(seats), tone: 'neutral', comparison: seats === 1 ? 'open position' : 'open positions' }} />
    <MetricCard title="Applications" trend={totalsTrend.map(p=>p.values[0])} period={days} metric={number.format(applications)} delta={delta(applications, countInRange(candidates, 'appliedAt', start - days, start), days)} />
    <MetricCard title="Completed interviews" trend={totalsTrend.map(p=>p.values[1])} period={days} metric={number.format(interviews)} delta={delta(interviews, countInRange(candidates, 'interviewedAt', start - days, start), days)} />
    <MetricCard title="AI shortlisted" metric={number.format(shortlisted)} delta={{ value: candidates.length ? Math.round(shortlisted / candidates.length * 100) + '%' : 'No applications', tone: 'neutral', comparison: candidates.length ? 'of all candidates' : '' }} />
    </section>
    <TrendCard title="Hiring activity" description={'Applications and completed interviews · Last ' + days + ' days' + (visibleCandidates.length !== candidates.length ? ' · Filtered results' : '')} series={series} points={points} filter={<SelectDropdown ariaLabel="Reporting period" value={String(days)} options={[7,30,90].map(n=>({value:String(n),label:`Last ${n} days`}))} onChange={v=>setDays(Number(v) as 7|30|90)}/>} />
    <StatusListCard title="Interview status" description="Current pipeline by stage" items={items} footer={<><span>Average interview score</span><strong>{average === null ? '—' : average + '%'}</strong></>} />
    <DataTableCard title="Recent candidates" description="Latest applications" rows={recent} columns={columns} getKey={c => c.id} action={<button className="dc-text-button" type="button" onClick={onViewAll}>View all</button>} emptyMessage="No matching candidate applications." />
  </DashboardGrid>;
}
