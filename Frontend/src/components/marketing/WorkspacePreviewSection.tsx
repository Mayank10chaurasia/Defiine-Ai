import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, CalendarClock, FileText, LayoutDashboard, Users } from 'lucide-react';
import { SectionContainer } from '../layout/BrandPrimitives';
import './workspace-preview-section.css';

type PreviewRole = 'recruiter' | 'candidate';

const SAMPLE_OVERVIEWS = {
  recruiter: {
    name: 'Define.ai Talent',
    initials: 'D',
    profile: 'Company profile',
    description: 'Your hiring activity at a glance.',
    metrics: [
      ['Open roles', 4],
      ['New applications', 2],
      ['Shortlisted or advanced', 3],
      ['Scheduled interviews', 1],
    ],
    pipeline: [2, 1, 2, 3, 1, 1],
    interview: { title: 'Ananya Mehta', subtitle: 'Frontend engineer' },
    recent: [
      { title: 'Ananya Mehta', status: 'Shortlisted', detail: 'Frontend engineer' },
      { title: 'Aarav Shah', status: 'New application', detail: 'Frontend engineer' },
    ],
  },
  candidate: {
    name: 'Maya Lin',
    initials: 'ML',
    profile: 'Candidate profile',
    description: 'Your applications and upcoming interviews.',
    metrics: [
      ['Available jobs', 7],
      ['Submitted applications', 3],
      ['Applications progressed', 2],
      ['Upcoming interviews', 1],
    ],
    pipeline: [1, 0, 0, 2, 0, 0],
    interview: { title: 'Junior Software Developer', subtitle: 'Define.ai Talent' },
    recent: [
      { title: 'Junior Software Developer', status: 'Shortlisted', detail: 'Applied 20 Dec' },
      { title: 'AI Engineer', status: 'Advanced', detail: 'Applied 12 Dec' },
    ],
  },
} as const;

const PIPELINE_LABELS = [
  'New applications', 'Screening passed', 'Interviewed',
  'Shortlisted / advanced', 'Hired', 'Rejected',
];

const NAVIGATION = {
  recruiter: [
    { label: 'Overview', icon: LayoutDashboard },
    { label: 'Applicants', icon: Users },
    { label: 'Jobs', icon: Briefcase },
    { label: 'Interviews', icon: CalendarClock },
  ],
  candidate: [
    { label: 'Overview', icon: LayoutDashboard },
    { label: 'Jobs', icon: Briefcase },
    { label: 'Applications', icon: FileText },
    { label: 'Interviews', icon: CalendarClock },
  ],
};

export function WorkspacePreviewSection() {
  const [role, setRole] = useState<PreviewRole>('recruiter');
  const candidate = role === 'candidate';
  const overview = SAMPLE_OVERVIEWS[role];
  const pipeline: readonly number[] = overview.pipeline;
  const totalApplications = pipeline.reduce((total, count) => total + count, 0);
  const workspaceLabel = candidate ? 'Career' : 'Recruitment';
  const demoFile = import.meta.env.VITE_APPROVED_PREVIEW === 'true' &&
    new URLSearchParams(window.location.search).get('role') === 'public';

  function openDashboardPreview() {
    const url = new URL(window.location.href);
    url.searchParams.set('role', role);
    url.searchParams.delete('tab');
    window.location.assign(url.href);
  }

  return (
    <SectionContainer id="workspace-preview" className="py-16 sm:py-24">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7 space-y-2.5">
          <p className="text-sm font-medium text-[#705b5d]">Intelligence in practice</p>
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.75rem]">One connected workspace.</h2>
        </div>
        <div className="lg:col-span-5">
          <p className="text-base leading-relaxed">Explore how hiring teams and job seekers keep track of their applications and interviews.</p>
        </div>
      </div>

      <div className="public-workspace-switcher" role="group" aria-label="Product preview role">
        <button type="button" aria-pressed={!candidate} onClick={() => setRole('recruiter')}>Recruiter overview</button>
        <button type="button" aria-pressed={candidate} onClick={() => setRole('candidate')}>Candidate overview</button>
      </div>
      <div className="public-workspace-caption">
        <span>Inside the hiring workspace</span>
        <span>Product preview · Sample data</span>
      </div>

      <div className="public-workspace-frame" data-preview-role={role}>
        <header className="public-workspace-topbar">
          <div className="public-workspace-chrome">
            <span className="public-workspace-dots" aria-hidden="true"><i /><i /><i /></span>
            <span>Define.ai workspace &gt; Overview</span>
          </div>
          <span className="public-workspace-window-label">{candidate ? 'Candidate' : 'Recruitment'}</span>
        </header>

        <div className="public-workspace-body">
          <div className="public-workspace-nav" aria-hidden="true">
            <p>{workspaceLabel}</p>
            {NAVIGATION[role].map(({ label, icon: Icon }) => (
              <span className={label === 'Overview' ? 'is-active' : undefined} key={label}>
                <Icon size={19} aria-hidden="true" />
                {label}
              </span>
            ))}
          </div>

          <section className="public-workspace-content" aria-label={candidate ? 'Candidate overview' : 'Recruiter overview'}>
            <h3>Overview</h3>
            <p className="public-workspace-subtitle">{overview.description}</p>
            <div className="public-workspace-profile">
              <span className="public-workspace-avatar" aria-hidden="true">{overview.initials}</span>
              <div className="public-workspace-profile-name">
                <strong>{overview.name}</strong>
                <p>{overview.profile}</p>
              </div>
              {candidate && (
                <div className="public-workspace-completion">
                  <div><span>Profile completion</span><strong>83%</strong></div>
                  <progress aria-label="Sample profile completion" max={100} value={83} />
                </div>
              )}
            </div>

            <dl className="public-workspace-metrics">
              {overview.metrics.map(([label, count]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{count}</dd>
                </div>
              ))}
            </dl>

            <div className="public-workspace-pipeline-heading">
              <h4>{candidate ? 'Application progress' : 'Application pipeline'}</h4>
              <span>{totalApplications} applications</span>
            </div>
            <div className="public-workspace-pipeline">
              {PIPELINE_LABELS.map((label, index) => (
                <div key={label}>
                  <span>{label}</span>
                  <progress aria-label={label} max={totalApplications || 1} value={pipeline[index] ?? 0} />
                  <strong>{pipeline[index] ?? 0}</strong>
                </div>
              ))}
            </div>
          </section>

          <aside className="public-workspace-aside" aria-label="Sample interviews and applications">
            <h4>Upcoming interviews</h4>
            <p className="public-workspace-subtitle">1 scheduled</p>
            <div className="public-workspace-interview">
              <strong>{overview.interview.title}</strong>
              <p>{overview.interview.subtitle}</p>
              <p className="public-workspace-interview-round"><CalendarClock size={15} aria-hidden="true" /> Round 1 · Video interview</p>
              <p>Date to be confirmed</p>
            </div>

            <h4>Recent applications</h4>
            <ul className="public-workspace-recent">
              {overview.recent.map(application => (
                <li key={application.title}>
                  <strong>{application.title}</strong>
                  <span data-status={application.status}>{application.status}</span>
                  <p>{application.detail}</p>
                </li>
              ))}
            </ul>

            {demoFile ? (
              <button type="button" className="public-workspace-explore" onClick={openDashboardPreview}>Open dashboard preview</button>
            ) : (
              <Link to="/how-it-works" className="public-workspace-explore">Explore your workspace</Link>
            )}
          </aside>
        </div>
      </div>
    </SectionContainer>
  );
}
