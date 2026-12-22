import { MobileTabSelect } from '../ui/MobileTabSelect';
import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { SelectDropdown } from '../ui/SelectDropdown';
import { RecordAvatar } from './RecordAvatar';
import { screeningLabel } from '../../utils/screening';
import { jobPostingState } from '../../utils/jobPosting';
import type { CandidateRecord, CandidateStatus, InterviewTemplate } from '../../types/domain';
import './candidate-review.css';

interface CandidateTableProps {
  candidates: CandidateRecord[];
  templates: InterviewTemplate[];
  roleFilter: string;
  onRoleFilterChange: (roleId: string) => void;
  onViewProfile: (candidate: CandidateRecord, trigger: HTMLElement) => void;
  onReview: (candidate: CandidateRecord, trigger: HTMLElement) => void;
}
type StatusFilter = 'All' | 'Past' | CandidateStatus;
const statuses: StatusFilter[] = ['All', 'New', 'Screening passed', 'AI Interviewed', 'Shortlisted', 'Advanced', 'Hired', 'Rejected', 'Past'];
function readableDate(value?: string, time = false) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-IN', time ? { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' } : { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}
export function CandidateTable({ candidates, templates, roleFilter, onRoleFilterChange, onViewProfile, onReview }: CandidateTableProps) {
  const [status, setStatus] = useState<StatusFilter>('All');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('date-desc');
  const roles = useMemo(() => {
    const map = new Map<string, string>();
    templates.forEach(t => map.set(t.id, t.roleTitle));
    candidates.forEach(c => { if (!map.has(c.roleId)) map.set(c.roleId, c.roleTitle); });
    return [{ value: 'all', label: 'All roles' }, ...Array.from(map, ([value, label]) => ({ value, label }))];
  }, [candidates, templates]);
  const past = (c: CandidateRecord) => {
    const posting = templates.find(t => t.id === c.roleId);
    return c.status === 'Hired' || c.status === 'Rejected' || !posting || ['closed', 'expired'].includes(jobPostingState(posting));
  };
  const matchesStatus = (c: CandidateRecord, s: StatusFilter) => s === 'All' || (s === 'Past' ? past(c) : c.status === s);
  const pool = candidates.filter(c => roleFilter === 'all' || c.roleId === roleFilter);
  const query = search.trim().toLowerCase();
  const visible = pool.filter(c => matchesStatus(c, status) && (!query || [c.name, c.email, c.roleTitle, c.status].some(v => v.toLowerCase().includes(query))))
    .sort((a, b) => sort === 'score-desc' ? Number(Boolean(b.interviewedAt)) - Number(Boolean(a.interviewedAt)) || b.overallScore - a.overallScore
      : sort === 'score-asc' ? Number(Boolean(b.interviewedAt)) - Number(Boolean(a.interviewedAt)) || a.overallScore - b.overallScore
      : sort === 'name' ? a.name.localeCompare(b.name)
      : sort === 'activity' ? Date.parse(b.interviewedAt || b.appliedAt) - Date.parse(a.interviewedAt || a.appliedAt)
      : sort === 'date-asc' ? Date.parse(a.appliedAt) - Date.parse(b.appliedAt) : Date.parse(b.appliedAt) - Date.parse(a.appliedAt));
  return <div className="candidate-directory-list">
    <MobileTabSelect label="Filter candidates by pipeline status" value={status} options={statuses.map(value=>({value,label:(value==='All'?'All applicants':value==='New'?'New applications':value==='Past'?'Past applicants':value)+' ('+pool.filter(c=>matchesStatus(c,value)).length+')'}))} onChange={setStatus}/>
    <nav className="candidate-directory-tabs responsive-desktop-tabs" aria-label="Filter candidates by pipeline status">
      {statuses.map(s => <button key={s} type="button" data-stage={s!=='All'&&s!=='Past'?s:undefined} aria-pressed={status === s} onClick={() => setStatus(s)}>{s === 'All' ? 'All applicants' : s === 'New' ? 'New applications' : s === 'Past' ? 'Past applicants' : s}<small>{pool.filter(c => matchesStatus(c, s)).length}</small></button>)}
    </nav>
    <div className="candidate-directory-filters">
      <label>Role<SelectDropdown ariaLabel="Role" value={roleFilter} onChange={onRoleFilterChange} options={roles}/></label>
      <label className="candidate-directory-search"><span>Search applicants</span><span><Search size={17}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, email or role" aria-label="Search applicants by name"/></span></label>
      <label>Sort<SelectDropdown ariaLabel="Sort applicants" value={sort} onChange={setSort} options={[{ value: 'date-desc', label: 'Newest first' }, { value: 'date-asc', label: 'Oldest first' }, { value: 'activity', label: 'Most recent activity' }, { value: 'score-desc', label: 'Highest score' }, { value: 'score-asc', label: 'Lowest score' }, { value: 'name', label: 'Name A–Z' }]}/></label>
    </div>
    <div className="candidate-directory-count"><strong>{visible.length} {visible.length === 1 ? 'applicant' : 'applicants'}</strong>{(status !== 'All' || search || roleFilter !== 'all') && <button type="button" className="profile-text-button" onClick={() => { setSearch(''); setStatus('All'); onRoleFilterChange('all'); }}>Clear filters</button>}</div>
    {visible.length === 0 ? <div className="workspace-job-empty" role="status"><h2>{status === 'Past' && !query ? 'No past applicants' : 'No matching applicants'}</h2><p>{status === 'Past' && !query ? 'Applicants from closed roles and completed hiring decisions will appear here.' : 'Try a different search, role or application stage.'}</p></div>
      : visible.map(c => <article key={c.id} className="candidate-directory-card candidate-directory-unified">
        <div className="candidate-directory-identity">
          <RecordAvatar name={c.name} applicationId={c.id}/>
          <div className="candidate-directory-name">
            <h2>{c.name}</h2>
            <p>{c.email}</p>
            <p className="candidate-directory-role">{c.roleTitle}</p>
            <div className="candidate-directory-meta">
              <span className="candidate-plain-status" data-status={c.status}>{screeningLabel(c) || (c.status === 'Screening passed' ? 'Passed screening' : c.status)}</span>
              {typeof c.atsScore === 'number' && <span>ATS {c.atsScore}%</span>}
              {c.interviewedAt && <span>Interview score {c.overallScore}%</span>}
              {c.interviewSchedule && !c.interviewedAt && <span>{readableDate(c.interviewSchedule.startsAt, true)} IST</span>}
              <span>Applied {readableDate(c.appliedAt)}</span>
            </div>
          </div>
        </div>
        <div className="candidate-directory-actions">
          <button type="button" className="candidate-directory-view" aria-label={'View profile for ' + c.name} onClick={e => onViewProfile(c, e.currentTarget)}>View profile</button>
          <button type="button" className="profile-outline-button" aria-label={'Review ' + c.name} onClick={e => onReview(c, e.currentTarget)}>Review</button>
        </div>
      </article>)}
  </div>;
}
