import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Clock,
  Search,
  Users,
} from 'lucide-react';
import { SectionContainer, StatusPill, type StatusLabel } from '../layout/BrandPrimitives';

type WorkspaceTab = 'Applicants' | 'Jobs' | 'Interviews';

const WORKSPACE_ROWS: Record<
  WorkspaceTab,
  {
    heading: string;
    subtitle: string;
    columnLabel: string;
    rows: { initials: string; primary: string; secondary: string; status: StatusLabel }[];
  }
> = {
  Applicants: {
    heading: 'Applicants',
    subtitle: 'Review skills and experience, and create a shortlist.',
    columnLabel: 'CANDIDATE',
    rows: [
      {
        initials: 'AM',
        primary: 'Ananya Mehta',
        secondary: 'Frontend engineer',
        status: 'Shortlisted',
      },
      {
        initials: 'AS',
        primary: 'Aarav Shah',
        secondary: 'Frontend engineer',
        status: 'In review',
      },
      {
        initials: 'NR',
        primary: 'Neha Rao',
        secondary: 'Product designer',
        status: 'Interview',
      },
    ],
  },
  Jobs: {
    heading: 'Open jobs',
    subtitle: 'Create and manage every position your team is hiring for.',
    columnLabel: 'POSITION',
    rows: [
      {
        initials: 'FE',
        primary: 'Frontend engineer',
        secondary: 'Engineering',
        status: 'Open',
      },
      {
        initials: 'PD',
        primary: 'Product designer',
        secondary: 'Design',
        status: 'Open',
      },
      {
        initials: 'BE',
        primary: 'Backend developer',
        secondary: 'Engineering',
        status: 'Draft',
      },
    ],
  },
  Interviews: {
    heading: 'Upcoming interviews',
    subtitle: 'Plan interviews and follow up on completed assessments.',
    columnLabel: 'CANDIDATE',
    rows: [
      {
        initials: 'AM',
        primary: 'Ananya Mehta',
        secondary: 'Frontend engineer',
        status: 'Scheduled',
      },
      {
        initials: 'NR',
        primary: 'Neha Rao',
        secondary: 'Product designer',
        status: 'Scheduled',
      },
      {
        initials: 'AS',
        primary: 'Aarav Shah',
        secondary: 'Frontend engineer',
        status: 'Pending',
      },
    ],
  },
};

export function WorkspacePreviewSection() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('Applicants');
  const current = WORKSPACE_ROWS[activeTab];

  return (
    <SectionContainer id="workspace-preview" className="py-16 sm:py-24">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7 space-y-2.5">
          <p className="text-sm font-medium text-[#705b5d]">
            Intelligence in practice
          </p>
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#281a1c] sm:text-4xl lg:text-[2.75rem]">
            One connected workspace.
          </h2>
        </div>
        <div className="lg:col-span-5">
          <p className="text-base leading-relaxed text-[#514042]">
            Explore this interactive sample of your recruitment workflow. Switch
            between applicants, jobs and interviews.
          </p>
        </div>
      </div>

      {/* Preview Window */}
      <div className="mt-10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-medium text-[#514042]">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#ca4148]" aria-hidden="true" />
            Inside the hiring workspace
          </span>
          <span className="font-sans text-xs font-semibold uppercase tracking-[0.08em] text-[#705b5d]">
            Product Preview · Sample Data
          </span>
        </div>

        <div className="overflow-hidden rounded-[28px] border border-[#c5a09b]/45 bg-black shadow-[0_28px_64px_-28px_rgba(0,0,0,0.4)]">
          {/* Window Chrome */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black px-5 py-3.5 text-xs text-white/75">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-[#ca4148]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#d1876d]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#c5a09b]" />
              </div>
              <span className="font-medium text-white/90">
                Define.ai workspace &gt; {activeTab}
              </span>
            </div>
            <span className="font-sans text-xs font-semibold uppercase tracking-[0.08em] text-white/65">
              Recruitment
            </span>
          </div>

          <div className="grid lg:grid-cols-12">
            {/* Left Sidebar */}
            <div className="border-b border-white/10 bg-black p-4 lg:col-span-3 lg:border-b-0 lg:border-r">
              <p className="px-3 pb-2 font-sans text-xs font-semibold uppercase tracking-[0.08em] text-white/55">
                Recruitment
              </p>
              <div className="flex flex-row gap-2 overflow-x-auto lg:flex-col">
                {(
                  [
                    { id: 'Applicants', icon: Users },
                    { id: 'Jobs', icon: Briefcase },
                    { id: 'Interviews', icon: CalendarClock },
                  ] as const
                ).map(({ id, icon: Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={`inline-flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-white text-[#281a1c]'
                          : 'text-white/75 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {id}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Center Main Panel */}
            <div className="bg-white p-5 sm:p-6 lg:col-span-6">
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#eee5e2]">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#281a1c]">
                    {current.heading}
                  </h3>
                  <p className="mt-1 text-xs text-[#514042]">{current.subtitle}</p>
                </div>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#f8f2f0] text-[#514042] border border-[#c5a09b]/35">
                  <Search className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>

              <div className="mt-4">
                <div className="grid grid-cols-12 px-3 pb-2 font-sans text-xs font-semibold uppercase tracking-[0.06em] text-[#705b5d]">
                  <span className="col-span-8">{current.columnLabel}</span>
                  <span className="col-span-4 text-right">STATUS</span>
                </div>
                <div className="divide-y divide-[#eee5e2]">
                  {current.rows.map((row) => (
                    <div
                      key={`${activeTab}-${row.primary}`}
                      className="grid grid-cols-12 items-center gap-2 rounded-xl px-3 py-3 hover:bg-[#f8f2f0] transition-colors"
                    >
                      <div className="col-span-8 flex items-center gap-3 min-w-0">
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eee5e2] font-display text-xs font-bold text-[#281a1c] border border-[#c5a09b]/40">
                          {row.initials}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#281a1c]">
                            {row.primary}
                          </p>
                          <p className="truncate text-xs text-[#514042]">
                            {row.secondary}
                          </p>
                        </div>
                      </div>
                      <div className="col-span-4 text-right">
                        <StatusPill status={row.status} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Complementary Panel */}
            <aside className="border-t border-white/10 bg-[#f8f2f0] p-5 sm:p-6 lg:col-span-3 lg:border-t-0 lg:border-l lg:border-[#eee5e2] flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <p className="font-sans text-xs font-semibold uppercase tracking-[0.08em] text-[#705b5d]">
                  Interview preparation
                </p>
                <div>
                  <h4 className="font-display text-lg font-bold text-[#281a1c]">
                    Frontend engineer
                  </h4>
                  <p className="text-xs text-[#514042]">
                    Sample interview workflow
                  </p>
                </div>

                <div className="rounded-2xl border border-[#c5a09b]/35 bg-white p-3.5 space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#281a1c]">
                    <CheckCircle2 className="h-4 w-4 text-[#aa2630]" aria-hidden="true" />
                    Resume reviewed
                  </div>
                  <p className="text-xs leading-relaxed text-[#514042]">
                    Candidate skills and experience are ready for review.
                  </p>
                </div>

                <div className="flex items-center gap-2 px-1 text-xs font-medium text-[#514042]">
                  <Clock className="h-4 w-4 text-[#c5a09b]" aria-hidden="true" />
                  Interview scheduling
                </div>
              </div>

              <Link
                to="/how-it-works"
                className="inline-flex items-center justify-between rounded-2xl bg-black px-4 py-3 text-xs font-semibold text-white hover:bg-[#aa2630] transition-colors"
              >
                Explore your workspace
              </Link>
            </aside>
          </div>
        </div>
      </div>
    </SectionContainer>
  );
}
