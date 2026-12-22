import {canStartInterview} from '../components/dashboard/CandidateInterviews';
import { WorkspacePageHeading } from '../components/dashboard/WorkspacePageHeading';
import { GoogleConnectedAccount } from "../components/profile/GoogleConnectedAccount";
import { CandidateInterviews } from '../components/dashboard/CandidateInterviews';
import { WorkspaceOverview } from '../components/dashboard/WorkspaceOverview';
import {
  CandidateDataOverview,
  DashboardViewToggle,
  useDashboardView,
} from '../components/dashboard/DashboardDataOverview';
import overviewIllustration from '../assets/editorial/cta-seeker.webp';
import './workspace-layout-options.css';
import { WorkspaceNotifications } from '../components/dashboard/WorkspaceNotifications';
import {CandidateAvatar} from '../components/profile/ImageFraming';
import { WorkspaceSupport } from '../components/dashboard/WorkspaceSupport';
import { AccountMenu, WorkspaceMenuToggle, WorkspaceSidebarControls, WorkspaceThemeToggle, useWorkspaceAppearance } from '../components/dashboard/WorkspaceNavigation';
import { ProfileSettings, ProfileSummary, type SettingsSection } from '../components/profile/AccountProfileEditor';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Compass,
  LayoutDashboard,
  History,
  MapPin,
  Search,
  Settings as SettingsIcon,
  User as UserIcon,
  Volume2,
  X,
} from 'lucide-react';
import { DefineLogo, GradientButton } from '../components/layout/BrandPrimitives';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import type { InterviewTemplate, TranscriptTurn } from '../types/domain';
import {jobPostingState,safeJobLink} from '../utils/jobPosting';
import { BrowseJobs } from '../components/dashboard/BrowseJobs';
import { AppliedJobs } from '../components/dashboard/AppliedJobs';
import { GitHubConnectedAccount } from '../components/profile/GitHubConnectedAccount';
import { LockKeyhole } from 'lucide-react';
import { ApplicationReview } from '../components/dashboard/ApplicationReview';
import {AgentAnimationPreference} from '../components/interview/AgentAnimationPreference';
import {ApplicationJourney} from '../components/dashboard/ApplicationJourney';

type CandidateTab =
  | 'dashboard'
  | 'browse'
  | 'applied'
  | 'interviews'
  | 'upcoming'
  | 'history'
  | 'profile'
  | 'settings'
  | 'support'
  | 'notifications';

const NAV_ITEMS: {
  id: CandidateTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'browse', label: 'Browse Jobs', icon: Compass },
  { id: 'applied', label: 'Applied Jobs', icon: Briefcase },
  { id: 'interviews', label: 'Interviews', icon: CalendarClock },
  { id: 'profile', label: 'My Profile', icon: UserIcon },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

function formatSalaryRange(job: InterviewTemplate): string | null {
  if (!job.salaryMin && !job.salaryMax) return null;
  const currency = job.salaryCurrency || 'USD';
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  const fmt = (val: number) => {
    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
      }).format(val);
    } catch {
      return `${currency} ${val.toLocaleString()}`;
    }
  };
  if (job.salaryMin && job.salaryMax) {
    return `${fmt(job.salaryMin)} – ${fmt(job.salaryMax)}`;
  }
  return job.salaryMin ? `From ${fmt(job.salaryMin)}` : `Up to ${fmt(job.salaryMax!)}`;
}

export function CandidateDashboardPage() {
  const { user, token, isAuthenticated, isAuthLoading, logout } = useAuth();
  const { templates, candidates, voiceSettings, updateVoiceSettings, completeInterview, applyForJob } = usePlatform();
  const navigate = useNavigate();
  const appearance = useWorkspaceAppearance();
  const [dashboardView, setDashboardView] = useDashboardView('defineai_dashboard_view_candidate');
  const [settingsSection, setSettingsSection] = useState<SettingsSection|undefined>(()=>new URLSearchParams(window.location.search).get('section')==='security'?'security':undefined);

  const [activeTab, setActiveTab] = useState<CandidateTab>(() => {
    {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab === 'upcoming' || tab === 'history') return tab;
      if (tab === 'interviews') {
        const filter = new URLSearchParams(window.location.search).get('filter');
        return filter === 'upcoming' || filter === 'history' ? filter : 'interviews';
      }
      const match = NAV_ITEMS.find(item => item.id === tab);
      if (match) return match.id;
      if (tab === 'support') return 'support';
    }
    return 'dashboard';
  });
  useEffect(() => {
    const url=new URL(window.location.href);
    if(url.pathname.replace(/\/$/,'') === '/candidate') {const interviews=activeTab==='interviews'||activeTab==='upcoming'||activeTab==='history';url.searchParams.set('tab',interviews?'interviews':activeTab);if(interviews)url.searchParams.set('filter',activeTab==='interviews'?'all':activeTab);else url.searchParams.delete('filter');window.history.replaceState(window.history.state,'',url);}
  },[activeTab]);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [reviewJob,setReviewJob]=useState<InterviewTemplate|null>(null);
  const [applyBusy,setApplyBusy]=useState(false);
  const [applyError,setApplyError]=useState('');
  const [selectedJob, setSelectedJob] = useState<InterviewTemplate | null>(null);
  const [appliedRoleIds, setAppliedRoleIds] = useState<string[]>([]);
  const [appliedDates, setAppliedDates] = useState<Record<string, string>>({});
  const [applyToast, setApplyToast] = useState<string | null>(null);
  const [activeInterviewJob, setActiveInterviewJob] = useState<InterviewTemplate | null>(null);
  const [interviewStep, setInterviewStep] = useState(0);
  const [interviewAnswer, setInterviewAnswer] = useState('');
  const [interviewTurns, setInterviewTurns] = useState<TranscriptTurn[]>([]);

  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      navigate('/login?role=candidate', { replace: true });
    }
  }, [isAuthLoading, isAuthenticated, navigate]);

  const query = searchQuery.trim().toLowerCase();

  const filteredJobs = useMemo(() => {
    if (!query) return templates.filter(job=>jobPostingState(job)==='active');
    return templates.filter((job) => {
      if(jobPostingState(job)!=='active')return false;
      const skills = [
        ...(job.requiredSkills ?? []),
        ...(job.preferredSkills ?? []),
      ];
      return (
        job.roleTitle.toLowerCase().includes(query) ||
        job.department.toLowerCase().includes(query) ||
        job.location.toLowerCase().includes(query) ||
        skills.some((s) => s.toLowerCase().includes(query))
      );
    });
  }, [templates, query]);

  // Match candidate's own records (or fallback to showcase sample if newly registered)
  const myRecords = useMemo(() => {
    const email = user?.email?.toLowerCase();
    if (!email) return [];
    return candidates.filter((c) => c.email.toLowerCase() === email);
  }, [candidates, user?.email]);

  const appliedJobs = useMemo(() => {
    const recordRoleIds = new Set(myRecords.map((r) => r.roleId));
    const combined = new Set([...appliedRoleIds, ...recordRoleIds]);
    return templates.filter((t) => combined.has(t.id));
  }, [templates, appliedRoleIds, myRecords]);

  const hasApplied = (id: string) => appliedJobs.some(job => job.id === id);
  const upcomingJobs = appliedJobs.filter(job => canStartInterview(myRecords.find(r => r.roleId === job.id)));
  const completedRecords = myRecords.flatMap(r=>[...(r.previousRounds||[]).map(round=>({id:r.id+':'+round.round,roleId:r.roleId,roleTitle:r.roleTitle,round:round.round,overallScore:round.overallScore,completedAt:round.completedAt,duration:round.schedule?.durationMinutes,summary:round.summary||'Interview completed.',scores:round.scores,transcript:round.transcript||[]})),...(r.interviewedAt?[{id:r.id+':'+(r.interviewRound||1),roleId:r.roleId,roleTitle:r.roleTitle,round:r.interviewRound||1,overallScore:r.overallScore,completedAt:r.interviewedAt,duration:r.interviewSchedule?.durationMinutes,summary:r.summary,scores:r.scores,transcript:r.transcript||[]}]:[])]).sort((a,b)=>b.completedAt.localeCompare(a.completedAt));
  const kpis = useMemo(() => {
    const completed = completedRecords;
    const avgScore =
      completed.length > 0
        ? Math.round(
            completed.reduce((sum, c) => sum + c.overallScore, 0) / completed.length
          )
        : 0;
    return {
      applications: appliedJobs.length,
      invites: upcomingJobs.length,
      completed: completed.length,
      avgScore,
    };
  }, [appliedJobs.length, upcomingJobs.length, completedRecords]);

  const handleApplyJob = async (job: InterviewTemplate) => {
    if (hasApplied(job.id) || !user || applyBusy) return;
    setApplyError('');
    if(jobPostingState(job)!=='active'){setApplyError('This posting is not accepting applications.');return;}
    setApplyBusy(true);
    let applied: Awaited<ReturnType<typeof applyForJob>>;
    try { applied=await applyForJob(job, user); } catch (error) { setApplyError(error instanceof Error ? error.message : "Could not submit the application."); return; } finally{setApplyBusy(false);}
    const delivery = applied.emailDelivery;
    if (!appliedRoleIds.includes(job.id)) {
      setAppliedRoleIds((prev) => [...prev, job.id]);
      const now = new Date();
      const formatted = `${String(now.getDate()).padStart(2, '0')}/${String(
        now.getMonth() + 1
      ).padStart(2, '0')}/${now.getFullYear()}`;
      setAppliedDates((prev) => ({ ...prev, [job.id]: formatted }));
    }
    setSelectedJob(null);setReviewJob(null);setActiveTab('applied');
    const atsNotice = typeof applied.atsScore === 'number'
      ? ` ATS score: ${Math.round(applied.atsScore)}/100 (${applied.status === 'Shortlisted' ? 'Accepted for interview' : 'Not shortlisted — minimum 75 required'}).`
      : applied.atsDecision === 'pending' ? ' ATS processing.' : '';
    setApplyToast(`Application submitted for "${job.roleTitle}".${atsNotice}`+(delivery==="failed"?" Confirmation email failed; your application is saved.":delivery==="unavailable"?" Email confirmation unavailable.":""));
    setTimeout(() => setApplyToast(null), 3500);
  };

  const handleStartInterview = (job: InterviewTemplate) => {
    const url = `/candidate/interview/${encodeURIComponent(job.id)}`;
    navigate(url);
  };

  const handleSubmitInterviewTurn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInterviewJob) return;
    const answer = interviewAnswer.trim();
    if (!answer) return;

    const questions = activeInterviewJob.questions;
    const currentQ = questions[interviewStep];
    const wordScore = Math.min(95, Math.max(68, 65 + Math.floor(answer.split(/\s+/).length / 2)));

    const newTurn: TranscriptTurn = {
      id: `turn-${Date.now()}-${interviewStep}`,
      questionIndex: interviewStep,
      question: currentQ?.prompt ?? 'Tell us about your relevant experience.',
      isFollowUp: false,
      candidateAnswer: answer,
      responseMode: 'tts',
      durationSeconds: Math.max(15, answer.split(/\s+/).length * 2),
      turnScore: wordScore,
      rubricSignal:
        currentQ?.expectedSignals.slice(0, 2).join(', ') || 'Structured response',
      timestamp: new Date().toISOString(),
    };

    const nextTurns = [...interviewTurns, newTurn];
    setInterviewTurns(nextTurns);
    setInterviewAnswer('');

    if (interviewStep + 1 < questions.length) {
      setInterviewStep((prev) => prev + 1);
      return;
    }

    const avg = Math.round(
      nextTurns.reduce((sum, t) => sum + t.turnScore, 0) / nextTurns.length
    );
    completeInterview({
      name: user?.name || 'Candidate',
      email: user?.email || 'candidate@define.ai',
      roleId: activeInterviewJob.id,
      roleTitle: activeInterviewJob.roleTitle,
      overallScore: avg,
      scores: {
        technical: avg,
        communication: Math.min(98, avg + 3),
        problemSolving: avg,
        roleAlignment: Math.max(70, avg - 2),
      },
      summary: `Completed ${nextTurns.length} structured AI interview questions for ${activeInterviewJob.roleTitle}.`,
      strengths: ['Clear structured communication', 'Relevant role experience'],
      improvements: ['Include concrete latency or scale metrics'],
      integrityNote: 'Verified candidate session',
      transcript: nextTurns,
    });

    setActiveInterviewJob(null);
    setActiveTab('history');
    setApplyToast(`Interview completed for "${activeInterviewJob.roleTitle}" — Score: ${avg}%.`);
    setTimeout(() => setApplyToast(null), 4000);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  if (isAuthLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fcf9f7] text-sm font-medium text-[#514042]">
        Loading candidate workspace...
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  const displayName = user?.name?.trim() || 'Candidate';
  const avatarInitial = displayName.charAt(0).toUpperCase();
  const candidateInitials = displayName.split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || 'C';


  const renderSidebarContent = () => (
    <div className="workspace-sidebar flex h-full flex-col justify-between px-4 py-6">
      <div className="space-y-6">
        <div className="workspace-drawer-title lg:hidden">
          <span>Navigation</span>
          <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close sidebar"><X size={20} aria-hidden="true" /></button>
        </div>
        <nav aria-label="Candidate dashboard navigation" className="workspace-nav space-y-1">
          <div className="workspace-company-identity workspace-candidate-identity" title={displayName}><CandidateAvatar fallback={candidateInitials} className="profile-logo-preview" /><div><strong>{displayName}</strong><small>Candidate workspace</small></div></div>
          <p className="workspace-nav-label">Candidate workspace</p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id || (item.id === 'interviews' && (activeTab === 'upcoming' || activeTab === 'history'));
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                aria-label={item.label} title={item.label}
                onClick={() => {
                  setActiveTab(item.id);
                  setSelectedJob(null);
                  setActiveInterviewJob(null);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#eee5e2] text-[#281a1c] font-semibold'
                    : 'text-[#514042] hover:bg-[#f8f2f0] hover:text-[#281a1c]'
                }`}
              >
                <span className="workspace-nav-icon" aria-hidden="true"><Icon className="h-[18px] w-[18px] shrink-0" /></span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
      <WorkspaceSidebarControls {...appearance} supportActive={activeTab==='support'} onSupport={()=>{setActiveTab('support');setMobileMenuOpen(false);setSelectedJob(null);setActiveInterviewJob(null);}}/>
    </div>
  );

  return (
    <div className="workspace-shell min-h-screen flex flex-col text-[#281a1c]" data-theme={appearance.dark ? "dark" : "light"} data-sidebar={appearance.collapsed ? "collapsed" : "expanded"}>
        <header className="workspace-topbar workspace-global-header sticky top-0 z-40">
          <div className="workspace-header-brand">
            <WorkspaceMenuToggle {...appearance} mobileOpen={mobileMenuOpen} onOpenMobile={() => setMobileMenuOpen(true)} />
            <button type="button" className="workspace-brand" onClick={()=>setActiveTab('dashboard')} aria-label="Define.ai Dashboard"><DefineLogo size="sm" /></button>
          </div>
          <div className="workspace-header-search">
            <div className="relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#705b5d]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); if (activeTab === 'dashboard' && e.target.value.trim()) setActiveTab('browse'); }}
                placeholder="Search jobs, skills, locations..."
                aria-label="Search jobs"
                className="w-full rounded-full border border-[#eee5e2] bg-[#fcf9f7] py-2 pl-10 pr-4 text-sm text-[#281a1c] placeholder:text-[#705b5d]/80 focus:border-[#aa2630] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="workspace-header-actions">
            <WorkspaceThemeToggle {...appearance} />
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              aria-label="Notifications"
              aria-current={activeTab === 'notifications' ? 'page' : undefined}
              className="workspace-notification relative rounded-full border border-[#eee5e2] bg-white p-2 text-[#514042] hover:bg-[#f8f2f0] cursor-pointer"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {kpis.invites > 0 && (
                <span className="workspace-notification-dot absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#aa2630]" />
              )}
            </button>

            <AccountMenu name={displayName} previewToken={token} onDashboard={()=>setActiveTab("dashboard")} onProfile={()=>setActiveTab("profile")} onSettings={()=>setActiveTab("settings")} onLogout={()=>void handleLogout()}>
              <CandidateAvatar fallback={avatarInitial}/>
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-semibold text-[#281a1c]">{displayName}</p>
                <p className="text-[10px] text-[#705b5d]">Candidate</p>
              </div>
            </AccountMenu>
          </div>
        </header>
      <div className="workspace-body flex flex-1 min-w-0">
      {/* Desktop Sidebar */}
      <aside id="workspace-desktop-sidebar" className="workspace-sidebar-frame hidden lg:block w-60 shrink-0">
        <div className="workspace-sidebar-sticky">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="workspace-mobile-drawer fixed z-50 flex lg:hidden">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="workspace-sidebar-frame relative z-10 w-64 max-w-[85vw]">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">


        {/* Main Content */}
        <main className="workspace-content flex-1 px-4 py-7 sm:px-8 lg:px-10 max-w-[1440px] w-full mx-auto space-y-6" data-workspace-section={activeTab}>
          {activeTab === 'dashboard' && user && ((user.authProvider==='google'&&!user.hasPassword) || !user.githubConnected || !user.googleConnected) && <div className="grid gap-2">
            {user.authProvider==='google'&&!user.hasPassword && <section className="rounded-lg border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 py-3 text-[var(--ws-text)] flex items-center flex-wrap gap-3 account-password-card"><span className="w-10 h-10 shrink-0 grid place-items-center rounded-md bg-[var(--ws-subtle)]"><LockKeyhole size={21} className="account-password-lock-icon"/></span><div className="flex-1 min-w-[180px]"><h2 className="text-sm font-semibold">Add a password to your account</h2><p className="text-xs mt-1 text-[var(--ws-muted)]">Sign in with email and password alongside your connected account.</p></div><button type="button" className="browse-apply-button" onClick={()=>{setSettingsSection('security');setActiveTab('settings');}}>Create password</button></section>}
            <GitHubConnectedAccount compact/><GoogleConnectedAccount compact/>
          </div>}
          {applyToast && (
            <div className="flex items-center gap-2 rounded-2xl border border-[#c5a09b]/40 bg-white px-4 py-3 text-sm font-medium text-[#281a1c] shadow-xs">
              <CheckCircle2 className="h-4 w-4 text-[#aa2630]" aria-hidden="true" />
              <span>{applyToast}</span>
            </div>
          )}

          {activeTab==='settings'&&reviewJob&&<div className="application-resume-banner"><span>Application in progress · {reviewJob.roleTitle}</span><button type="button" className="hero-cta hero-cta-primary" onClick={()=>setActiveTab('browse')}>Continue application</button></div>}
          {
          activeInterviewJob ? (
            <div className="space-y-6 max-w-3xl">
              <button
                type="button"
                onClick={() => setActiveInterviewJob(null)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#514042] hover:text-[#281a1c] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to interviews
              </button>

              <div className="border-b border-[#eee5e2] pb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#281a1c]">
                    {activeInterviewJob.roleTitle}
                  </h1>
                  <p className="mt-0.5 text-xs text-[#705b5d]">
                    Question {interviewStep + 1} of{' '}
                    {Math.max(1, activeInterviewJob.questions.length)} · Structured AI Interview
                  </p>
                </div>
                {typeof window !== 'undefined' && 'speechSynthesis' in window && (
                  <button
                    type="button"
                    onClick={() => {
                      const prompt =
                        activeInterviewJob.questions[interviewStep]?.prompt ??
                        'Tell us about your relevant experience.';
                      window.speechSynthesis.cancel();
                      window.speechSynthesis.speak(new SpeechSynthesisUtterance(prompt));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#eee5e2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#281a1c] hover:border-[#c5a09b] cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[#aa2630]" aria-hidden="true" />
                    Listen to Question
                  </button>
                )}
              </div>

              <form
                onSubmit={handleSubmitInterviewTurn}
                className="rounded-2xl border border-[#eee5e2] bg-white p-6 space-y-4"
              >
                <div className="rounded-xl bg-[#fcf9f7] border border-[#eee5e2] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#aa2630] mb-1">
                    AI Interviewer Prompt
                  </p>
                  <p className="text-base font-medium text-[#281a1c] leading-relaxed">
                    {activeInterviewJob.questions[interviewStep]?.prompt ??
                      'Walk through a challenging project you led and the impact you delivered.'}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="candidate-interview-answer"
                    className="block text-xs font-semibold text-[#281a1c] mb-1.5"
                  >
                    Your Response
                  </label>
                  <textarea
                    id="candidate-interview-answer"
                    rows={5}
                    required
                    value={interviewAnswer}
                    onChange={(e) => setInterviewAnswer(e.target.value)}
                    placeholder="Type your structured answer here..."
                    className="w-full rounded-xl border border-[#e5d9d4] bg-white p-3.5 text-sm text-[#281a1c] placeholder:text-[#705b5d]/60 focus:border-[#aa2630] focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveInterviewJob(null)}
                    className="rounded-lg border border-[#e5d9d4] bg-white px-4 py-2 text-xs font-semibold text-[#514042] hover:bg-[#fcf9f7] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <GradientButton type="submit" variant="primary" size="sm">
                    {interviewStep + 1 < activeInterviewJob.questions.length
                      ? 'Submit & Next Question →'
                      : 'Finish & Submit Interview'}
                  </GradientButton>
                </div>
              </form>
            </div>
          ) : selectedJob && activeTab==='applied' && !hasApplied(selectedJob.id) ? (
            <div className="space-y-6">
              <button
                type="button"
                onClick={() => setSelectedJob(null)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#514042] hover:text-[#281a1c] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to jobs
              </button>

              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#eee5e2] pb-5">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#281a1c]">
                    {selectedJob.roleTitle}
                  </h1>
                  <p className="mt-1 text-sm text-[#705b5d]">
                    {selectedJob.department} · {selectedJob.seniority}
                  </p>
                </div>
                <GradientButton
                  type="button"
                  variant={hasApplied(selectedJob.id) ? 'secondary' : 'primary'}
                  size="sm"
                  disabled={hasApplied(selectedJob.id)||jobPostingState(selectedJob)!=='active'}
                  onClick={() => {setReviewJob(selectedJob);setApplyError('');setActiveTab('browse');}}
                >
                  {hasApplied(selectedJob.id) ? 'Applied ✓' : jobPostingState(selectedJob)==='active'?'Apply Now':'Applications closed'}
                </GradientButton>
              </div>

              {myRecords.filter(r=>r.roleId===selectedJob.id).map(record=><ApplicationJourney key={record.id} record={record}/>)}
              {/* 2-Column Full Job Detail View (Questions hidden from candidates) */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 items-start">
                {/* Left Main Details Card */}
                <div className="lg:col-span-2 rounded-2xl border border-[#eee5e2] bg-white p-6 sm:p-7 space-y-6 text-sm text-[#514042]">
                  {/* Meta Pills */}
                  <div className="flex flex-wrap gap-2">
                    {selectedJob.employmentType && (
                      <span className="rounded-full border border-[#eee5e2] bg-[#fcf9f7] px-3 py-1 text-xs font-semibold text-[#281a1c]">
                        {selectedJob.employmentType}
                      </span>
                    )}
                    {selectedJob.workMode && (
                      <span className="rounded-full border border-[#eee5e2] bg-[#fcf9f7] px-3 py-1 text-xs font-semibold text-[#281a1c]">
                        {selectedJob.workMode}
                      </span>
                    )}
                    <span className="rounded-full border border-[#eee5e2] bg-[#fcf9f7] px-3 py-1 text-xs font-semibold text-[#281a1c]">
                      {selectedJob.experienceRequired || selectedJob.seniority}
                    </span>
                  </div>

                  {/* About the role */}
                  <div className="space-y-1.5">
                    <h2 className="font-display text-sm font-bold text-[#281a1c]">
                      About the role
                    </h2>
                    <p className="leading-relaxed">
                      {selectedJob.description ||
                        `Join our ${selectedJob.department} team as a ${selectedJob.roleTitle} based in ${selectedJob.location}.`}
                    </p>
                  </div>

                  {/* Responsibilities */}
                  <div className="space-y-2">
                    <h2 className="font-display text-sm font-bold text-[#281a1c]">
                      Responsibilities
                    </h2>
                    {selectedJob.responsibilities &&
                    selectedJob.responsibilities.length > 0 ? (
                      <ul className="list-disc pl-5 space-y-1.5">
                        {selectedJob.responsibilities.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-[#705b5d]">
                        Collaborate across engineering, product, and hiring teams to deliver high-impact outcomes.
                      </p>
                    )}
                  </div>

                  {/* Requirements */}
                  <div className="space-y-2">
                    <h2 className="font-display text-sm font-bold text-[#281a1c]">
                      Requirements
                    </h2>
                    {selectedJob.requirements && selectedJob.requirements.length > 0 ? (
                      <ul className="list-disc pl-5 space-y-1.5">
                        {selectedJob.requirements.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-[#705b5d]">
                        {selectedJob.experienceRequired || selectedJob.seniority} experience in {selectedJob.department}.
                      </p>
                    )}
                  </div>

                  {/* Skills */}
                  <div className="space-y-2">
                    <h2 className="font-display text-sm font-bold text-[#281a1c]">
                      Skills
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      {(selectedJob.requiredSkills ?? []).map((skill) => (
                        <span
                          key={skill}
                          className="rounded-lg border border-[#eee5e2] bg-[#fcf9f7] px-2.5 py-1 text-xs font-medium text-[#281a1c]"
                        >
                          {skill}
                        </span>
                      ))}
                      {selectedJob.preferredSkills?.map((skill) => (
                        <span
                          key={`pref-${skill}`}
                          className="rounded-lg border border-[#c5a09b]/35 bg-[#f8f2f0] px-2.5 py-1 text-xs font-medium text-[#514042]"
                        >
                          {skill} (Preferred)
                        </span>
                      ))}
                    </div>
                  </div>

                  {safeJobLink(selectedJob.jobLink)&&<a className="profile-outline-button" href={safeJobLink(selectedJob.jobLink)} target="_blank" rel="noopener noreferrer">Job information</a>}
                  {selectedJob.internshipStartDate&&<p>Internship starts: {selectedJob.internshipStartDate}{selectedJob.internshipDurationWeeks?' · '+selectedJob.internshipDurationWeeks+' weeks':''}</p>}
                  {/* Education */}
                  {selectedJob.education && (
                    <div className="space-y-1">
                      <h2 className="font-display text-sm font-bold text-[#281a1c]">
                        Education
                      </h2>
                      <p className="text-sm text-[#514042]">{selectedJob.education}</p>
                    </div>
                  )}
                </div>

                {/* Right Overview Card */}
                <div className="rounded-2xl border border-[#eee5e2] bg-white p-6 space-y-5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f8f2f0] text-[#aa2630] shrink-0">
                      <Building2 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-display text-sm font-bold text-[#281a1c]">
                        {selectedJob.department}
                      </p>
                      <p className="text-xs text-[#705b5d]">Role Overview</p>
                    </div>
                  </div>

                  <div className="space-y-3.5 text-xs">
                    <div className="flex items-start gap-2.5">
                      <MapPin
                        className="h-4 w-4 text-[#705b5d] mt-0.5 shrink-0"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-[#705b5d]">Location</p>
                        <p className="font-semibold text-[#281a1c] mt-0.5">
                          {selectedJob.location}
                          {selectedJob.workMode ? ` · ${selectedJob.workMode}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Briefcase
                        className="h-4 w-4 text-[#705b5d] mt-0.5 shrink-0"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-[#705b5d]">Experience</p>
                        <p className="font-semibold text-[#281a1c] mt-0.5">
                          {selectedJob.experienceRequired || selectedJob.seniority}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Calendar
                        className="h-4 w-4 text-[#705b5d] mt-0.5 shrink-0"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-[#705b5d]">Deadline</p>
                        <p className="font-semibold text-[#281a1c] mt-0.5">
                          {selectedJob.applicationDeadline || 'Open until filled'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-[#eee5e2] pt-4 space-y-4">
                    <div>
                      <p className="text-xs text-[#705b5d]">Salary</p>
                      <p className="font-display text-xl font-bold text-[#281a1c] mt-0.5">
                        {formatSalaryRange(selectedJob) || 'Competitive'}
                      </p>
                    </div>

                    <GradientButton
                      type="button"
                      variant={
                        hasApplied(selectedJob.id) ? 'secondary' : 'primary'
                      }
                      size="sm"
                      className="w-full"
                      disabled={hasApplied(selectedJob.id)||jobPostingState(selectedJob)!=='active'}
                  onClick={() => {setReviewJob(selectedJob);setApplyError('');setActiveTab('browse');}}
                    >
                      {hasApplied(selectedJob.id)
                        ? 'Applied ✓'
                        : jobPostingState(selectedJob)==='active'?'Apply Now':'Applications closed'}
                    </GradientButton>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && <section className="space-y-5">
                <WorkspacePageHeading section="dashboard" title="Dashboard" description="Explore opportunities, track your applications, and prepare for upcoming interviews."/>
                <div className="flex items-center justify-start">
                  <DashboardViewToggle value={dashboardView} onChange={setDashboardView} />
                </div>
                {dashboardView === 'workspace' ? (
                  <WorkspaceOverview
                    featured={[
                      { id:'browse', title:'Browse jobs', metric:templates.filter(job => jobPostingState(job)==='active').length, detail:'Open roles you can explore.', overview: appliedJobs.length ? `${appliedJobs.length} roles applied to` : 'Start with an open role that fits your skills.', action:'Find jobs', image:overviewIllustration, onOpen:() => setActiveTab('browse') },
                      { id:'applied', title:'Applications', metric:kpis.applications, detail:myRecords[0] ? 'Latest: ' + myRecords[0].roleTitle : 'Track your submitted applications here.', overview: `${myRecords.filter(record => record.status === 'Shortlisted' || record.status === 'Advanced').length} progressed to the next stage`, action:'View applications', onOpen:() => setActiveTab('applied') },
                      { id:'upcoming', title:'Upcoming interviews', metric:kpis.invites, detail:kpis.invites ? `${kpis.invites} upcoming interview${kpis.invites === 1 ? '' : 's'} to prepare for.` : 'No upcoming interviews scheduled.', overview: upcomingJobs[0] ? `Upcoming: ${upcomingJobs[0].roleTitle}` : 'New invitations appear here.', action:'View interviews', onOpen:() => setActiveTab('upcoming') },
                    ]}
                    destinations={[
                      { id:'history', title:'Interview history', detail:kpis.completed + ' completed', action:'View interview history', icon:<History/>, onOpen:() => setActiveTab('history') },
                      { id:'profile', title:'Profile', detail:'Your experience, education, and credentials.', action:'Open profile', icon:<UserIcon/>, onOpen:() => setActiveTab('profile') },
                      { id:'notifications', title:'Notifications', detail:'Updates to applications and interviews.', action:'View notifications', icon:<Bell/>, onOpen:() => setActiveTab('notifications') },
                      { id:'settings', title:'Settings', detail:'Manage your details and account preferences.', action:'Open settings', icon:<SettingsIcon/>, onOpen:() => setActiveTab('settings') },
                      { id:'support', title:'Support', detail:'Get help with the candidate workspace.', action:'Open support', onOpen:() => setActiveTab('support') },
                    ]}
                  />
                ) : (
                  <CandidateDataOverview
                    candidateName={displayName}
                    candidateInitials={candidateInitials}
                    templates={templates}
                    appliedJobs={appliedJobs}
                    myRecords={myRecords}
                    upcomingJobs={upcomingJobs}
                    completedRecords={completedRecords}
                    onOpenProfile={() => setActiveTab('profile')}
                    onEditProfile={(section) => {
                      setSettingsSection(section ?? 'basic');
                      setActiveTab('settings');
                    }}
                    onNavigate={(tab) => setActiveTab(tab)}
                    onOpenApplication={(roleId) => {
                      setSelectedJob(templates.find((t) => t.id === roleId) || null);
                      setActiveTab('applied');
                    }}
                  />
                )}
              </section>}
              {activeTab==='browse'&&<BrowseJobs jobs={filteredJobs} allJobs={templates} token={token||''} userId={user?.id||''} hasApplied={hasApplied} onApply={job=>{setReviewJob(job);setApplyError('');}} onTrack={job=>{setSelectedJob(job);setReviewJob(null);setActiveTab('applied');}} formatSalary={formatSalaryRange} reviewJob={reviewJob} onReviewClose={()=>{setReviewJob(null);setApplyError('');}}/>}
              {activeTab==='browse'&&reviewJob&&<ApplicationReview key={reviewJob.id} job={templates.find(t=>t.id===reviewJob.id)||reviewJob} name={user?.name||''} email={user?.email||''} busy={applyBusy} error={applyError} onBack={()=>{setReviewJob(null);setApplyError('');}} onClose={()=>{setReviewJob(null);setApplyError('');}} onEdit={section=>{setSettingsSection(section);setActiveTab('settings');}} onSubmit={()=>void handleApplyJob(templates.find(t=>t.id===reviewJob.id)||reviewJob)}/>}

          {activeTab === 'applied' && <AppliedJobs jobs={appliedJobs} records={myRecords} dates={appliedDates} selectedJob={selectedJob} onSelect={setSelectedJob} onBrowse={()=>setActiveTab('browse')}/>}

          {(activeTab === 'interviews' || activeTab === 'upcoming' || activeTab === 'history') && (
            <CandidateInterviews
              filter={activeTab === 'interviews' ? 'all' : activeTab}
              onFilter={filter=>setActiveTab(filter === 'all' ? 'interviews' : filter)}
              jobs={upcomingJobs}
              records={myRecords}
              completed={completedRecords}
              token={token||''}
              onJoin={handleStartInterview}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileSummary onEdit={section => { setSettingsSection(section); setActiveTab('settings'); }} activity={kpis} />
          )}

          {activeTab==='notifications'&&<WorkspaceNotifications records={myRecords} recruiter={false} onOpen={record=>{setSelectedJob(templates.find(t=>t.id===record.roleId)||null);setActiveTab('applied');}}/>}
          {activeTab==='support'&&<WorkspaceSupport name={user?.name??''} email={user?.email??''} preview={import.meta.env.VITE_APPROVED_PREVIEW==='true'&&token?.startsWith('preview-')===true}/>}
          {activeTab === 'settings' && (
            <ProfileSettings initialSection={settingsSection} appearance={appearance} notifications={<WorkspaceNotifications records={myRecords} recruiter={false} onOpen={record=>{setSelectedJob(templates.find(t=>t.id===record.roleId)||null);setReviewJob(null);setActiveInterviewJob(null);setActiveTab('applied');}} embedded/>}>
                <AgentAnimationPreference userId={user?.id||''}/>
                <label className="profile-preference-row">
                  <div>
                    <p className="profile-preference-label">
                      Auto-speak AI interview questions
                    </p>
                    <p className="profile-preference-description">
                      Read prompts aloud automatically during voice screening
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={voiceSettings.autoSpeakQuestions}
                    onChange={(e) =>
                      updateVoiceSettings({
                        ...voiceSettings,
                        autoSpeakQuestions: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#aa2630]"
                  />
                </label>
            </ProfileSettings>
          )}
            </>
          )}
        </main>
      </div>
      </div>
    </div>
  );
}

export default CandidateDashboardPage;
