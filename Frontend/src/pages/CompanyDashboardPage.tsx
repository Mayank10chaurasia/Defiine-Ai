import { MobileTabSelect } from '../components/ui/MobileTabSelect';
import { WorkspacePageHeading } from '../components/dashboard/WorkspacePageHeading';
import { CalendarField } from '../components/ui/CalendarField';
import { GoogleConnectedAccount } from "../components/profile/GoogleConnectedAccount";
import { GitHubConnectedAccount } from "../components/profile/GitHubConnectedAccount";
import { WorkspaceOverview } from '../components/dashboard/WorkspaceOverview';
import {
  DashboardViewToggle,
  RecruiterDataOverview,
  useDashboardView,
} from '../components/dashboard/DashboardDataOverview';
import overviewIllustration from '../assets/editorial/application-review-editorial.webp';
import './workspace-layout-options.css';
import { WorkspaceNotifications } from '../components/dashboard/WorkspaceNotifications';
import { CandidateTable } from '../components/recruiter/CandidateTable';
import { CandidateScorecardDrawer } from '../components/recruiter/CandidateScorecardDrawer';
import { RecruiterInterviews } from '../components/recruiter/RecruiterInterviews';
import { WorkspaceSupport } from '../components/dashboard/WorkspaceSupport';
import { AccountMenu, WorkspaceMenuToggle, WorkspaceSidebarControls, WorkspaceThemeToggle, useWorkspaceAppearance } from '../components/dashboard/WorkspaceNavigation';
import { ProfileSettings, ProfileSummary, type SettingsSection, CompanyLogo } from '../components/profile/AccountProfileEditor';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users, BarChart3, LockKeyhole,
  Bell,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  LayoutDashboard,
  MessageSquareText,
  Pencil,
  Plus,
  Search,
  Settings as SettingsIcon,
  X,
} from 'lucide-react';
import { DefineLogo, GradientButton } from '../components/layout/BrandPrimitives';
import { RecruiterDashboardCanvas } from '../components/dashboard/RecruiterDashboardCanvas';
import { DeadlineDatePicker } from '../components/ui/DeadlineDatePicker';
import { SelectDropdown } from '../components/ui/SelectDropdown';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { HiringReports } from '../components/recruiter/HiringReports';
import type { InterviewTemplate, JobImage } from '../types/domain';
import { jobPostingState } from '../utils/jobPosting';
import {JobImageEditor,JobImageThumb,type JobImageChanges} from '../components/dashboard/JobImages';
import {uploadJobImage,deleteJobImage} from '../api/client';

type SidebarTab =
  | 'dashboard'
  | 'jobs'
  | 'candidates'
  | 'interviews'
  | 'reports'
  | 'insights'
  | 'profile'
  | 'settings'
  | 'support'
  | 'notifications';

const NAV_ITEMS: { id: SidebarTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'jobs', label: 'Jobs', icon: Briefcase },
  { id: 'candidates', label: 'Candidate Pipelines', icon: Users },
  { id: 'interviews', label: 'Interviews', icon: CalendarClock },
  { id: 'reports', label: 'Reports & Insights', icon: BarChart3 },
  { id: 'profile', label: 'Company Profile', icon: Building2 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

interface CurrencyOption {
  code: string;
  symbol: string;
  label: string;
}

const WORLD_CURRENCIES: CurrencyOption[] = (() => {
  const fallbackCodes = [
    'USD', 'INR', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'CHF', 'CNY', 'HKD',
    'IDR', 'ILS', 'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP', 'PLN',
    'QAR', 'SAR', 'SEK', 'SGD', 'THB', 'TRY', 'TWD', 'ZAR',
  ];
  const intlAny = Intl as typeof Intl & {
    supportedValuesOf?: (key: 'currency') => string[];
  };
  const codes =
    typeof intlAny.supportedValuesOf === 'function'
      ? intlAny.supportedValuesOf('currency')
      : fallbackCodes;
  const displayNames =
    typeof Intl.DisplayNames === 'function'
      ? new Intl.DisplayNames(['en'], { type: 'currency' })
      : null;

  return codes.map((code) => {
    let symbol = code;
    try {
      const parts = new Intl.NumberFormat('en', {
        style: 'currency',
        currency: code,
        currencyDisplay: 'narrowSymbol',
      }).formatToParts(0);
      symbol = parts.find((p) => p.type === 'currency')?.value ?? code;
    } catch {
      symbol = code;
    }
    const name = displayNames?.of(code) ?? code;
    return {
      code,
      symbol,
      label: `${code} (${symbol}) — ${name}`,
    };
  });
})();

export function CompanyDashboardPage() {
  const { user, token, isAuthenticated, isAuthLoading, logout } = useAuth();
  const {
    templates,
    candidates,
    requisitions,
    voiceSettings,
    savePosting,removePosting,refreshFromBackend,
    scheduleInterview,
    updateCandidateStatus, updateCandidateNotes,
    updateVoiceSettings,
  } = usePlatform();
  const navigate = useNavigate();
  const appearance = useWorkspaceAppearance();
  const [dashboardView, setDashboardView] = useDashboardView('defineai_dashboard_view_recruiter');
  const [settingsSection, setSettingsSection] = useState<SettingsSection|undefined>(()=>new URLSearchParams(window.location.search).get('section')==='security'?'security':undefined);
  const [profileId,setProfileId]=useState<string|null>(null);
  const [reviewMode,setReviewMode]=useState<'profile'|'review'>('review');
  const [reviewTab,setReviewTab]=useState<'applications'|'history'>('applications');
  const [directoryRole,setDirectoryRole]=useState('all');
  const [roleApplicants,setRoleApplicants]=useState(false);

  const profileTrigger=React.useRef<HTMLElement|null>(null);
  const closeProfile=React.useCallback(()=>setProfileId(null),[]);
  function openProfile(id:string, trigger:HTMLElement|null) {
    profileTrigger.current=trigger;
    setReviewMode('profile');
    setReviewTab('applications');
    setProfileId(id);
  }
  function openReview(id:string, trigger:HTMLElement|null, tab:'applications'|'history'='applications') {
    profileTrigger.current=trigger;
    setReviewMode('review');
    setReviewTab(tab);
    setProfileId(id);
  }

  const [activeTab, setActiveTab] = useState<SidebarTab>(() => {
    {
      const tab = new URLSearchParams(window.location.search).get('tab');
      const match = NAV_ITEMS.find(item => item.id === tab);
      if (match) return match.id;
      if (tab === 'support') return 'support';
      if (tab === 'insights') return 'insights';
    }
    return 'dashboard';
  });
  useEffect(() => {
    const url=new URL(window.location.href);
    if(url.pathname.replace(/\/$/,'') === '/company') {url.searchParams.set('tab',activeTab);window.history.replaceState(window.history.state,'',url);}
  },[activeTab]);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);


  // New Job modal state (empty by default, no pre-filled dummy data)
  const [showNewJobForm, setShowNewJobForm] = useState(false);
  const [jobTitle, setJobTitle] = useState('');
  const [jobDept, setJobDept] = useState('');
  const [jobEmploymentType, setJobEmploymentType] = useState('');
  const [jobWorkMode, setJobWorkMode] = useState('');
  const [jobLocation, setJobLocation] = useState('');
  const [jobExperience, setJobExperience] = useState('');
  const [jobSalaryCurrency, setJobSalaryCurrency] = useState('USD');
  const [jobSalaryMin, setJobSalaryMin] = useState('');
  const [jobSalaryMax, setJobSalaryMax] = useState('');
  const [requiredSkillInput, setRequiredSkillInput] = useState('');
  const [requiredSkills, setRequiredSkills] = useState<string[]>([]);
  const [preferredSkillInput, setPreferredSkillInput] = useState('');
  const [preferredSkills, setPreferredSkills] = useState<string[]>([]);
  const [jobEducation, setJobEducation] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [jobResponsibilities, setJobResponsibilities] = useState('');
  const [jobRequirements, setJobRequirements] = useState('');
  const [jobDeadline, setJobDeadline] = useState('');
  const [jobStart,setJobStart]=useState('');
  const [internshipStart,setInternshipStart]=useState('');
  const [internshipWeeks,setInternshipWeeks]=useState('');
  const [jobLink,setJobLink]=useState('');
  const [editingJob,setEditingJob]=useState<InterviewTemplate|null>(null);
  const [imageChanges,setImageChanges]=useState<JobImageChanges>({});
  const [reportView,setReportView]=useState<'reports'|'insights'>('reports');
  const [jobListView,setJobListView]=useState<'active'|'scheduled'|'history'|'hidden'|'draft'>('active');
  const [jobBusy,setJobBusy]=useState(false);
  const [jobError,setJobError]=useState('');
  const [customQuestionInput, setCustomQuestionInput] = useState('');
  const [customQuestions, setCustomQuestions] = useState<string[]>([]);
  const [jobModalStep, setJobModalStep] = useState<1 | 2 | 3>(1);
  const [jobSavedBanner, setJobSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      navigate('/login?role=recruiter', { replace: true });
    }
  }, [isAuthLoading, isAuthenticated, navigate]);

  const query = searchQuery.trim().toLowerCase();

  const filteredRequisitions = useMemo(() => {
    if (!query) return requisitions;
    return requisitions.filter(
      (r) =>
        r.roleTitle.toLowerCase().includes(query) ||
        r.department.toLowerCase().includes(query) ||
        r.location.toLowerCase().includes(query)
    );
  }, [requisitions, query]);

  const filteredCandidates = useMemo(() => {
    if (!query) return candidates;
    return candidates.filter(
      (c) =>
        c.name.toLowerCase().includes(query) ||
        c.email.toLowerCase().includes(query) ||
        c.roleTitle.toLowerCase().includes(query) ||
        c.status.toLowerCase().includes(query)
    );
  }, [candidates, query]);

  const aiShortlistedCount = useMemo(() => candidates.filter(
    c => c.status === 'Shortlisted' || c.status === 'Advanced'
  ).length, [candidates]);

  const handleAddSkill = (
    e: React.KeyboardEvent<HTMLInputElement>,
    value: string,
    setValue: (v: string) => void,
    list: string[],
    setList: (items: string[]) => void
  ) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    if (!list.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      setList([...list, trimmed]);
    }
    setValue('');
  };

  const handleAddQuestion = () => {
    const trimmed = customQuestionInput.trim();
    if (!trimmed) return;
    setCustomQuestions((prev) => [...prev, trimmed]);
    setCustomQuestionInput('');
  };

  const openJobForm=(job:InterviewTemplate|null=null,relaunch=false)=>{
    setImageChanges({});
    setEditingJob(job?{...job, ...(relaunch?{closed:false,historyHidden:false,openPositions:Math.max(1,job.openPositions)}:{})}:null);
    setJobTitle(job?.roleTitle||'');setJobDept(job?.department||'');setJobEmploymentType(job?.employmentType||'');
    setJobWorkMode(job?.workMode||'');setJobLocation(job?.location||'');setJobExperience(job?.experienceRequired||job?.seniority||'');
    setJobSalaryCurrency(job?.salaryCurrency||'USD');setJobSalaryMin(job?.salaryMin?String(job.salaryMin):'');setJobSalaryMax(job?.salaryMax?String(job.salaryMax):'');
    setRequiredSkills(job?.requiredSkills||[]);setPreferredSkills(job?.preferredSkills||[]);
    setRequiredSkillInput('');setPreferredSkillInput('');setCustomQuestionInput('');
    setJobEducation(job?.education||'');setJobDescription(job?.description||'');
    setJobResponsibilities(job?.responsibilities?.join('\n')||'');setJobRequirements(job?.requirements?.join('\n')||'');
    setJobDeadline(relaunch?'':job?.applicationDeadline||'');setJobStart(relaunch?'':job?.postingStartDate||'');
    setInternshipStart(relaunch?'':job?.internshipStartDate||'');setInternshipWeeks(job?.internshipDurationWeeks?String(job.internshipDurationWeeks):'');
    setJobLink(job?.jobLink||'');setCustomQuestions(job?.questions.map(q=>q.prompt)||[]);setJobError('');setJobModalStep(1);setShowNewJobForm(true);
  };
  const deleteEditingPosting=async()=>{
    if(!editingJob||jobBusy||!window.confirm('Delete this posting? This is permanent. Postings with applications or retained interviews cannot be deleted.'))return;
    setJobBusy(true);setJobError('');try{await removePosting(editingJob.id);setShowNewJobForm(false);setEditingJob(null);setJobSavedBanner('Posting deleted.');}catch(err){setJobError(err instanceof Error?err.message:'Unable to delete posting.');}finally{setJobBusy(false);}
  };
  const handleCreateJob = async (e: React.SyntheticEvent,draftOnly=false) => {
    e.preventDefault();
    const cleanTitle = jobTitle.trim();
    if(jobBusy)return;
    setJobError('');
    if (!cleanTitle) {setJobError('Enter a job title.');setJobModalStep(1);return;}
    if(jobStart&&jobDeadline&&jobStart>jobDeadline){setJobError('Closing date must be on or after the posting start date.');setJobModalStep(1);return;}
    const baseTemplate = editingJob;
    const parsedQuestions =
      customQuestions.length > 0
        ? customQuestions.map((prompt, idx) => editingJob?.questions[idx]?.prompt===prompt?editingJob.questions[idx]:({
            id: `q-${Date.now().toString(36)}-${idx}`,
            prompt,
            competency: 'roleAlignment' as const,
            expectedSignals: requiredSkills.slice(0, 3),
            timeLimitSec: 120,
          }))
        : [];
    if(!draftOnly&&!parsedQuestions.length){setJobError('Add at least one interview question.');setJobModalStep(3);return;}

    const newTpl: InterviewTemplate = {
      ...editingJob,
      draft:draftOnly,
      id: editingJob?.id||`role-${crypto.randomUUID()}`,
      roleTitle: cleanTitle,
      department: jobDept.trim() || 'General',
      seniority: jobExperience.trim() || 'Mid-Senior',
      location: jobLocation.trim() || jobWorkMode || 'Remote',
      employmentType: jobEmploymentType || undefined,
      workMode: jobWorkMode || undefined,
      experienceRequired: jobExperience.trim() || undefined,
      salaryCurrency: jobSalaryMin || jobSalaryMax ? jobSalaryCurrency : undefined,
      salaryMin: jobSalaryMin ? Number(jobSalaryMin) : undefined,
      salaryMax: jobSalaryMax ? Number(jobSalaryMax) : undefined,
      requiredSkills: requiredSkills.length > 0 ? requiredSkills : undefined,
      preferredSkills: preferredSkills.length > 0 ? preferredSkills : undefined,
      education: jobEducation.trim() || undefined,
      description: jobDescription.trim() || undefined,
      responsibilities: jobResponsibilities
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      requirements: jobRequirements
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      applicationDeadline: jobDeadline || undefined,
      postingStartDate:jobStart||undefined,
      internshipStartDate:jobEmploymentType==='Internship'?internshipStart||undefined:undefined,
      internshipDurationWeeks:jobEmploymentType==='Internship'&&internshipWeeks?Number(internshipWeeks):undefined,
      jobLink:jobLink.trim()||undefined,
      followUpDepth: baseTemplate?.followUpDepth ?? 'Standard',
      openPositions: editingJob?.openPositions??1,
      questions: parsedQuestions,
    };
    setJobBusy(true);
    let persisted:InterviewTemplate|undefined;
    let remaining={...imageChanges};
    try{
      // New postings with image changes remain private until every upload succeeds.
      const stageImages=(!editingJob||editingJob.draft)&&Object.keys(remaining).length>0;
      persisted=await savePosting({...newTpl,draft:draftOnly||stageImages});
      setEditingJob(persisted);
      if(Object.keys(remaining).length){
        if(!token||import.meta.env.VITE_APPROVED_PREVIEW==='true')throw new Error('Image uploads require the connected backend.');
        for(const [slot,file] of Object.entries(remaining)){
          const result:{images:JobImage[]}=file?await uploadJobImage(token,persisted.id,Number(slot),file):await deleteJobImage(token,persisted.id,Number(slot));
          persisted={...persisted,images:result.images};setEditingJob(persisted);
          delete remaining[Number(slot)];setImageChanges({...remaining});
        }
        await refreshFromBackend();
      }
      if(!draftOnly&&persisted.draft){persisted=await savePosting({...persisted,draft:false});setEditingJob(persisted);}
    }catch(err){
      if(persisted){setEditingJob(persisted);setImageChanges(remaining);setJobModalStep(Object.keys(remaining).length?2:3);await refreshFromBackend();}
      setJobError((persisted?(persisted.draft?'Draft saved; not published. ':'Job details saved. ')+'Retry the remaining changes. ':'')+(err instanceof Error?err.message:'Unable to save job.'));
      return;
    }finally{setJobBusy(false);}
    setImageChanges({});
    setJobListView(draftOnly?'draft':jobPostingState(newTpl)==='active'?'active':jobPostingState(newTpl)==='scheduled'?'scheduled':newTpl.historyHidden?'hidden':'history');
    setJobTitle('');
    setJobDept('');
    setJobEmploymentType('');
    setJobWorkMode('');
    setJobLocation('');
    setJobExperience('');
    setJobSalaryCurrency('USD');
    setJobSalaryMin('');
    setJobSalaryMax('');
    setRequiredSkillInput('');
    setRequiredSkills([]);
    setPreferredSkillInput('');
    setPreferredSkills([]);
    setJobEducation('');
    setJobDescription('');
    setJobResponsibilities('');
    setJobRequirements('');
    setJobDeadline('');
    setCustomQuestionInput('');
    setCustomQuestions([]);
    setJobModalStep(1);
    setShowNewJobForm(false);
    setActiveTab('jobs');
    setJobSavedBanner(draftOnly?`Draft saved: "${newTpl.roleTitle}".`:`Saved "${newTpl.roleTitle}".`);
    setTimeout(() => setJobSavedBanner(null), 3500);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  if (isAuthLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-tint text-sm font-medium text-ink-secondary">
        Loading company workspace...
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  const displayName = user?.name || 'Hiring Team';
  const companyLabel = user?.company?.trim() || 'Your organization';
  const avatarInitial = displayName.charAt(0).toUpperCase();

  const renderSidebarContent = () => (
    <div className="workspace-sidebar flex h-full flex-col justify-between px-4 py-6">
      <div className="space-y-6">
        <div className="workspace-drawer-title lg:hidden">
          <span>Navigation</span>
          <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close sidebar"><X size={20} aria-hidden="true" /></button>
        </div>
        <nav aria-label="Company dashboard navigation" className="workspace-nav space-y-1">
          <div className="workspace-company-identity" title={companyLabel}><CompanyLogo fallback={companyLabel.charAt(0).toUpperCase()}/><div><strong>{companyLabel}</strong><small>Hiring team</small></div></div>
          <p className="workspace-nav-label">Recruitment workspace</p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id || (item.id==='reports'&&activeTab==='insights');
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                aria-label={item.label} title={item.label}
                onClick={() => {
                  setProfileId(null);
                  if(item.id==='candidates'){setRoleApplicants(false);setDirectoryRole('all');}
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-bg-canvas text-ink-primary font-semibold'
                    : 'text-ink-secondary hover:bg-surface-tint hover:text-ink-primary'
                }`}
              >
                <span className="workspace-nav-icon" aria-hidden="true"><Icon className="h-4.5 w-4.5 shrink-0" /></span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
      <WorkspaceSidebarControls {...appearance} supportActive={activeTab==='support'} onSupport={()=>{setActiveTab('support');setMobileMenuOpen(false);}}/>
    </div>
  );

  return (
    <div className="workspace-shell min-h-screen flex flex-col text-ink-primary" data-theme={appearance.dark ? "dark" : "light"} data-sidebar={appearance.collapsed ? "collapsed" : "expanded"}>
        <header className="workspace-topbar workspace-global-header sticky top-0 z-40">
          <div className="workspace-header-brand">
            <WorkspaceMenuToggle {...appearance} mobileOpen={mobileMenuOpen} onOpenMobile={() => setMobileMenuOpen(true)} />
            <button type="button" className="workspace-brand" onClick={()=>setActiveTab('dashboard')} aria-label="Define.ai Dashboard"><DefineLogo size="sm" /></button>
          </div>
          <div className="workspace-header-search" hidden={activeTab==='candidates'}>
            <div className="relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search jobs, candidates..."
                aria-label="Search jobs and candidates"
                className="w-full rounded-full border border-grad-orchid/35 bg-surface-tint py-2 pl-10 pr-4 text-sm text-ink-primary placeholder:text-ink-muted/80 focus:border-accent-crimson-cta focus:bg-white focus:outline-none"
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
              className="workspace-notification relative rounded-full border border-grad-orchid/30 bg-white p-2 text-ink-secondary hover:bg-surface-tint cursor-pointer"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {aiShortlistedCount > 0 && (
                <span className="workspace-notification-dot absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent-crimson-cta" />
              )}
            </button>

            <AccountMenu name={displayName} previewToken={token} onDashboard={()=>setActiveTab("dashboard")} onProfile={()=>setActiveTab("profile")} onSettings={()=>setActiveTab("settings")} onLogout={()=>void handleLogout()}>
              <CompanyLogo fallback={avatarInitial} />
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-semibold text-ink-primary">{displayName}</p>
                <p className="text-[10px] text-ink-muted">{companyLabel}</p>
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


        {/* Workspace Content */}
        <main className="workspace-content flex-1 px-4 py-7 sm:px-8 lg:px-10 max-w-360 w-full mx-auto space-y-6" data-workspace-section={activeTab}>
          {activeTab==='dashboard'&&user&&(!user.googleConnected||!user.githubConnected||(user.authProvider==='google'&&!user.hasPassword))&&<div className="grid gap-2">{user.authProvider==='google'&&!user.hasPassword&&<section className="rounded-lg border border-(--ws-border) bg-(--ws-surface) px-4 py-3 text-(--ws-text) flex items-center flex-wrap gap-3 account-password-card"><span className="w-10 h-10 shrink-0 grid place-items-center rounded-md bg-(--ws-subtle)"><LockKeyhole size={21} className="account-password-lock-icon"/></span><div className="flex-1 min-w-45"><h2 className="text-sm font-semibold">Add a password to your account</h2><p className="text-xs mt-1 text-(--ws-muted)">Keep Google sign-in and optionally use your email and password.</p></div><button type="button" className="browse-apply-button" onClick={()=>{setSettingsSection('security');setActiveTab('settings');}}>Create password</button></section>}<GitHubConnectedAccount compact/><GoogleConnectedAccount compact/></div>}
          {jobSavedBanner && (
            <div className="flex items-center gap-2 rounded-2xl border border-grad-orchid/40 bg-white px-4 py-3 text-sm font-medium text-ink-primary shadow-xs">
              <CheckCircle2 className="h-4 w-4 text-accent-crimson-cta" aria-hidden="true" />
              <span>{jobSavedBanner}</span>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Page Header */}
              <WorkspacePageHeading section="dashboard" title="Dashboard" description="Overview of your hiring pipeline">
                <GradientButton
                  variant="primary"
                  size="sm"
                  onClick={() => openJobForm()}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Post a Job
                </GradientButton>
              </WorkspacePageHeading>

              <div className="flex items-center justify-start">
                <DashboardViewToggle value={dashboardView} onChange={setDashboardView} />
              </div>

              {dashboardView === 'workspace' ? (
                <WorkspaceOverview
                  featured={[
                    { id:'jobs', title:'Open roles', metric:requisitions.filter(role => role.openPositions > 0).length, detail:'Review active requisitions and their applications.', overview: `${requisitions.reduce((total, role) => total + role.openPositions, 0)} open positions across requisitions`, action:'View jobs', image:overviewIllustration, onOpen:() => setActiveTab('jobs') },
                    { id:'candidates', title:'New applications', metric:candidates.filter(candidate => candidate.status === 'New').length, detail:'Applications awaiting a first review.', overview: `${candidates.length} total candidate applications`, action:'Review applications', onOpen:() => setActiveTab('candidates') },
                    { id:'shortlisted', title:'Shortlisted or advanced', metric:aiShortlistedCount, detail:'Candidates who have moved forward.', overview: candidates.length ? `${Math.round(aiShortlistedCount / candidates.length * 100)}% of applications` : 'No applications yet', action:'View candidates', onOpen:() => { setRoleApplicants(false); setDirectoryRole('all'); setActiveTab('candidates'); } },
                  ]}
                  destinations={[
                    { id:'interviews', title:'Interviews', detail:candidates.filter(candidate => candidate.interviewSchedule && !candidate.interviewedAt && candidate.status !== 'Rejected').length + ' scheduled', action:'View interviews', icon:<CalendarClock/>, onOpen:() => setActiveTab('interviews') },
                    { id:'reports', title:'Reports', detail:'Competency averages and application stages.', action:'View reports', icon:<BarChart3/>, onOpen:() => setActiveTab('reports') },
                    { id:'insights', title:'Hiring insights', detail:'Application trends and recent activity.', action:'View insights', icon:<BarChart3/>, onOpen:() => {setReportView('insights');setActiveTab('reports')} },
                    { id:'profile', title:'Company profile', detail:user?.company || 'Review company information.', action:'Open company profile', icon:<Building2/>, onOpen:() => setActiveTab('profile') },
                    { id:'notifications', title:'Notifications', detail:'Application and interview updates.', action:'View notifications', icon:<Bell/>, onOpen:() => setActiveTab('notifications') },
                    { id:'settings', title:'Settings', detail:'Company, interview, and account preferences.', action:'Open settings', icon:<SettingsIcon/>, onOpen:() => setActiveTab('settings') },
                    { id:'support', title:'Support', detail:'Get help with the hiring workspace.', action:'Open support', icon:<MessageSquareText/>, onOpen:() => setActiveTab('support') },
                  ]}
                />
              ) : (
                <RecruiterDataOverview
                  companyName={companyLabel}
                  requisitions={requisitions}
                  candidates={candidates}
                  onOpenProfile={() => setActiveTab('profile')}
                  onEditProfile={() => {
                    setSettingsSection('company');
                    setActiveTab('settings');
                  }}
                  onNavigate={(tab) => {
                    if (tab === 'candidates') {
                      setRoleApplicants(false);
                      setDirectoryRole('all');
                    }
                    setActiveTab(tab);
                  }}
                  onOpenInterview={(candidate, trigger) => openReview(candidate.id, trigger, 'history')}
                />
              )}
            </div>
          )}

          {activeTab === 'jobs' && (
            <div className="space-y-6">
              <WorkspacePageHeading section="jobs" title="Jobs &amp; Requisitions" description="Manage open roles and review application activity">
                <GradientButton
                  variant="primary"
                  size="sm"
                  onClick={() => openJobForm()}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Post a Job
                </GradientButton>
              </WorkspacePageHeading>

              <MobileTabSelect label="Job status" value={jobListView} options={([['active','Active jobs'],['scheduled','Scheduled'],['draft','Drafts'],['history','History'],['hidden','Hidden history']] as const).map(([value,label])=>({value,label}))} onChange={setJobListView}/>
              <div className="workspace-pipeline-tabs responsive-desktop-tabs" aria-label="Job status">
                {([['active','Active jobs'],['scheduled','Scheduled'],['draft','Drafts'],['history','History'],['hidden','Hidden history']] as const).map(([id,label])=><button key={id} type="button" aria-pressed={jobListView===id} onClick={()=>setJobListView(id)}>{label}</button>)}
              </div>
              {!showNewJobForm&&jobError&&<p role="alert" className="profile-error">{jobError}</p>}
              <div className="workspace-role-list">
                {(()=>{const list=filteredRequisitions.filter(req=>{const job=templates.find(t=>t.id===req.templateId);if(!job)return false;const state=jobPostingState(job);return jobListView==='hidden'?job.historyHidden:!job.historyHidden&&(jobListView==='history'?state==='expired'||state==='closed':state===jobListView);});if(!list.length){const emptyCopy={active:{title:'No active jobs',body:'Published roles accepting applications will appear here. Post a job to get started.'},scheduled:{title:'No scheduled jobs',body:'Jobs set to open on a future start date will appear here until they go live.'},draft:{title:'No draft jobs',body:'Unpublished job postings you save while editing will appear here.'},history:{title:'No past jobs',body:'Closed and expired job postings will appear here for reference.'},hidden:{title:'No hidden history',body:'Past job postings you choose to hide from History will appear here.'}}[jobListView];return <div className="workspace-job-empty" role="status"><h2>{emptyCopy.title}</h2><p>{emptyCopy.body}</p>{jobListView==='active'&&<button type="button" className="profile-outline-button" onClick={()=>openJobForm()}><Plus className="h-4 w-4" aria-hidden="true"/>Post a Job</button>}</div>;}return list.map((req) => (
                  <div
                    key={req.templateId}
                    className="workspace-requisition-row workspace-record-row"
                  >
                    <div className="requisition-identity">
                      {(()=>{const image=templates.find(t=>t.id===req.templateId)?.images?.[0];return image?<JobImageThumb token={token||''} jobId={req.templateId} image={image} className="job-list-thumbnail"/>:null;})()}
                      <div className="requisition-copy">
                        <h3 className="font-display text-lg font-bold">{req.roleTitle}</h3>
                        <p className="requisition-meta">{req.department} · {req.seniority} · {req.location}</p>
                        <div className="requisition-posting-meta">
                          <span className="requisition-state" data-state={jobPostingState(templates.find(t=>t.id===req.templateId)!)}>{jobPostingState(templates.find(t=>t.id===req.templateId)!)} · {req.openPositions} {req.openPositions===1?'position':'positions'}</span>
                          <span className="requisition-deadline">{(()=>{const job=templates.find(t=>t.id===req.templateId)!;return (job.postingStartDate?'From '+job.postingStartDate+' · ':'')+(job.applicationDeadline?'Closes '+job.applicationDeadline:'No closing date')})()}</span>
                        </div>
                      </div>
                    </div>
                    <dl className="requisition-stats" aria-label="Application statistics">
                      <div><dt>Applicants</dt><dd>{req.totalCandidates}</dd></div>
                      <div><dt>Shortlisted</dt><dd>{req.shortlistedCount + req.advancedCount}</dd></div>
                      <div><dt>Avg. score</dt><dd>{req.avgScore > 0 ? `${req.avgScore}%` : '—'}</dd></div>
                    </dl>
                    <div className="requisition-actions">
                      <button type="button" className="profile-outline-button requisition-icon-btn" data-tooltip="Edit posting" disabled={jobBusy} onClick={()=>openJobForm(templates.find(t=>t.id===req.templateId)!)} aria-label={'Edit posting for '+req.roleTitle}>
                        <Pencil size={18} strokeWidth={1.9} aria-hidden="true"/>
                      </button>
                      <button type="button" className="profile-outline-button requisition-icon-btn" data-tooltip="View applicants" onClick={()=>{setRoleApplicants(true);setProfileId(null);setDirectoryRole(req.templateId);setActiveTab('candidates')}} aria-label={'View applicants for '+req.roleTitle}>
                        <Users size={18} strokeWidth={1.9} aria-hidden="true"/>
                      </button>
                    </div>
                  </div>
                ));})()}
              </div>
            </div>
          )}

          {activeTab === 'candidates' && (
            <section className="candidate-directory space-y-5">
              <WorkspacePageHeading section="candidates" title="Candidate Pipelines" description="Select a candidate to review their application, interview and notes."/>
              {roleApplicants&&<button type="button" className="profile-text-button" onClick={()=>{setProfileId(null);setRoleApplicants(false);setActiveTab('jobs');}}>← Back to jobs</button>}
              <div className="candidate-review-layout" data-open={false} data-full={roleApplicants}>
                <div className="candidate-review-list"><CandidateTable candidates={candidates} templates={templates} roleFilter={directoryRole}
                  onRoleFilterChange={setDirectoryRole} onViewProfile={(c,trigger)=>openProfile(c.id,trigger)} onReview={(c,trigger)=>openReview(c.id,trigger)} /></div>
              </div>
            </section>
          )}
          {activeTab === 'interviews' && <RecruiterInterviews templates={templates} candidates={candidates} onSchedule={scheduleInterview} onReview={(id,trigger)=>openReview(id,trigger,'history')} preview={import.meta.env.VITE_APPROVED_PREVIEW==='true'&&token==='preview-recruiter'}/>}

          {(activeTab==='reports'||activeTab==='insights')&&<section className="space-y-5"><WorkspacePageHeading section="reports" title="Reports &amp; insights" description="Application activity and hiring performance in one place."/><MobileTabSelect<'reports'|'insights'> label="Reports and insights" value={activeTab==='insights'||reportView==='insights'?'insights':'reports'} options={[{value:'reports',label:'Reports'},{value:'insights',label:'Hiring insights'}]} onChange={value=>{setActiveTab('reports');setReportView(value)}}/><nav className="candidate-directory-tabs responsive-desktop-tabs" aria-label="Reports and insights"><button type="button" aria-pressed={activeTab==='reports'&&reportView==='reports'} onClick={()=>{setActiveTab('reports');setReportView('reports')}}>Reports</button><button type="button" aria-pressed={activeTab==='insights'||reportView==='insights'} onClick={()=>{setActiveTab('reports');setReportView('insights')}}>Hiring insights</button></nav>{activeTab==='insights'||reportView==='insights'?<RecruiterDashboardCanvas candidates={candidates} visibleCandidates={filteredCandidates} requisitions={requisitions} onReview={id=>openReview(id,document.activeElement as HTMLElement)} onViewAll={()=>setActiveTab('candidates')}/>:<HiringReports candidates={candidates} templates={templates} onReview={openReview}/>}</section>}

          {activeTab === 'profile' && (
            <ProfileSummary onEdit={section => { setSettingsSection(section); setActiveTab('settings'); }} />
          )}

          {activeTab==='notifications'&&<WorkspaceNotifications records={candidates} recruiter={true} onOpen={r=>openReview(r.id,null)}/>}
          {activeTab==='support'&&<WorkspaceSupport name={user?.name??''} email={user?.email??''} preview={import.meta.env.VITE_APPROVED_PREVIEW==='true'&&token?.startsWith('preview-')===true}/>}
          {activeTab === 'settings' && (
            <ProfileSettings initialSection={settingsSection} appearance={appearance} notifications={<WorkspaceNotifications records={candidates} recruiter={true} onOpen={r=>openReview(r.id,null)} embedded/>}>
                <label className="profile-preference-row">
                  <div>
                    <p className="profile-preference-label">
                      Auto-speak interview questions
                    </p>
                    <p className="profile-preference-description">
                      Play AI voice prompts automatically when a question loads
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
                    className="h-4 w-4 accent-accent-crimson-cta"
                  />
                </label>

                <label className="profile-preference-row">
                  <div>
                    <p className="profile-preference-label">
                      Speak candidate answers on submit
                    </p>
                    <p className="profile-preference-description">
                      Read back candidate TTS submissions during review
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={voiceSettings.speakCandidateOnSubmit}
                    onChange={(e) =>
                      updateVoiceSettings({
                        ...voiceSettings,
                        speakCandidateOnSubmit: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-accent-crimson-cta"
                  />
                </label>
            </ProfileSettings>
          )}
        </main>
      </div>
      </div>

      <CandidateScorecardDrawer mode={reviewMode} initialTab={reviewTab} onViewProfile={()=>setReviewMode('profile')} candidate={candidates.find(c=>c.id===profileId)??null}
        voiceSettings={voiceSettings} onClose={closeProfile} onUpdateStatus={updateCandidateStatus}
        onUpdateNotes={updateCandidateNotes} applications={candidates} onSelectApplication={setProfileId} returnFocusRef={profileTrigger} />
      {showNewJobForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="post-job-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
        >
          <div
            className="fixed inset-0 bg-black/65"
            onClick={() => {if(!jobBusy)setShowNewJobForm(false);}}
          />
          <div className="job-form-modal relative z-10 flex max-h-[calc(100dvh-24px)] w-full max-w-2xl min-h-0 min-w-0 flex-col rounded-xl border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-text)] shadow-2xl sm:max-h-[calc(100dvh-32px)]">
            {/* Clean Modal Header */}
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--ws-modal-divider,var(--ws-border))] px-4 py-3 sm:px-6 sm:pt-5 sm:pb-4">
              <div>
                <h2
                  id="post-job-modal-title"
                  className="font-display text-lg font-bold text-ink-primary"
                >
                  {editingJob?.draft?'Edit draft':editingJob?'Edit job posting':'Post a New Job'}
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Add role details, required skills, and screening questions
                </p>
              </div>
              <button
                type="button"
                onClick={() => {if(!jobBusy)setShowNewJobForm(false);}}
                aria-label="Close modal"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[var(--ws-muted)] hover:bg-[var(--ws-subtle)] hover:text-[var(--ws-text)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Clean Underline Tabs */}
            <MobileTabSelect className="mobile-dialog-tabs" label="Job posting section" value={String(jobModalStep)} options={[{value:'1',label:'Role & Compensation'},{value:'2',label:'Skills & Description'},{value:'3',label:'AI Questions'}]} onChange={value=>setJobModalStep(Number(value) as 1|2|3)}/>
            <div className="job-form-tabs responsive-desktop-tabs flex shrink-0 flex-wrap gap-2 px-6">
              {[
                { step: 1 as const, label: 'Role & Compensation' },
                { step: 2 as const, label: 'Skills & Description' },
                { step: 3 as const, label: 'AI Questions' },
              ].map((item) => {
                const active = jobModalStep === item.step;
                return (
                  <button
                    key={item.step}
                    type="button"
                    aria-pressed={active} onClick={() => setJobModalStep(item.step)}
                    className={`border-b-2 pb-3 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-accent-crimson-cta text-ink-primary'
                        : 'border-transparent text-ink-muted hover:text-ink-primary'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleCreateJob}
              className="flex min-h-0 min-w-0 flex-[0_1_auto] flex-col"
            >
              <div
                className="job-form-body min-h-0 min-w-0 flex-[0_1_auto] overflow-y-auto overscroll-contain space-y-4 px-4 py-4 sm:px-6 sm:py-5"
              >
                {jobModalStep === 1 && (
                  <div className="space-y-4">
                    {editingJob&&<section className="posting-management"><header><h3>Posting management</h3><p>Extend or reschedule using the dates below. Changes take effect when saved.</p></header><div className="posting-management-grid"><label>Posting status<SelectDropdown ariaLabel="Posting status" value={editingJob.closed?'closed':'open'} options={[{value:'open',label:'Open / scheduled'},{value:'closed',label:'Closed'}]} onChange={value=>{if(value==='closed'&&!window.confirm('Close this posting when you save? Existing applications are retained.'))return;setEditingJob(prev=>prev?{...prev,closed:value==='closed',openPositions:value==='open'?Math.max(1,prev.openPositions):prev.openPositions}:prev)}}/></label><label>History visibility<SelectDropdown ariaLabel="History visibility" value={editingJob.historyHidden?'hidden':'visible'} options={[{value:'visible',label:'Visible in history'},{value:'hidden',label:'Hidden history'}]} onChange={value=>setEditingJob(prev=>prev?{...prev,historyHidden:value==='hidden'}:prev)}/></label><label>Posting start date<CalendarField value={jobStart} onChange={setJobStart}/></label><label>Closing date<CalendarField value={jobDeadline} onChange={setJobDeadline} min={jobStart||undefined}/></label></div><div className="posting-management-footer"><span>Deleting is permanent and subject to existing application, interview and image restrictions.</span><button type="button" className="profile-outline-button posting-delete" disabled={jobBusy} onClick={()=>void deleteEditingPosting()}>Delete posting</button></div></section>}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="modal-job-title"
                          className="block text-xs font-medium text-ink-primary mb-1.5"
                        >
                          Job Title
                        </label>
                        <input
                          id="modal-job-title"
                          type="text"
                          required
                          value={jobTitle}
                          onChange={(e) => setJobTitle(e.target.value)}
                          placeholder="e.g. Staff Backend Engineer"
                          className="w-full rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted/55 focus:border-accent-crimson-cta focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="modal-job-dept"
                          className="block text-xs font-medium text-ink-primary mb-1.5"
                        >
                          Department
                        </label>
                        <input
                          id="modal-job-dept"
                          type="text"
                          required
                          value={jobDept}
                          onChange={(e) => setJobDept(e.target.value)}
                          placeholder="e.g. Engineering"
                          className="w-full rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted/55 focus:border-accent-crimson-cta focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="modal-job-emp-type"
                          className="block text-xs font-medium text-ink-primary mb-1.5"
                        >
                          Employment Type
                        </label>
                        <SelectDropdown
                          id="modal-job-emp-type"
                          value={jobEmploymentType}
                          onChange={setJobEmploymentType}
                          placeholder="Select…"
                          options={[
                            { value: 'Full-time', label: 'Full-time' },
                            { value: 'Part-time', label: 'Part-time' },
                            { value: 'Contract', label: 'Contract' },
                            { value: 'Internship', label: 'Internship' },
                          ]}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="modal-job-work-mode"
                          className="block text-xs font-medium text-ink-primary mb-1.5"
                        >
                          Work Mode
                        </label>
                        <SelectDropdown
                          id="modal-job-work-mode"
                          value={jobWorkMode}
                          onChange={setJobWorkMode}
                          placeholder="Select…"
                          options={[
                            { value: 'Remote', label: 'Remote' },
                            { value: 'Hybrid', label: 'Hybrid' },
                            { value: 'On-site', label: 'On-site' },
                          ]}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="modal-job-location"
                          className="block text-xs font-medium text-ink-primary mb-1.5"
                        >
                          Location
                        </label>
                        <input
                          id="modal-job-location"
                          type="text"
                          value={jobLocation}
                          onChange={(e) => setJobLocation(e.target.value)}
                          placeholder="e.g. San Francisco, CA"
                          className="w-full rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted/55 focus:border-accent-crimson-cta focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="modal-job-experience"
                          className="block text-xs font-medium text-ink-primary mb-1.5"
                        >
                          Experience Required
                        </label>
                        <input
                          id="modal-job-experience"
                          type="text"
                          value={jobExperience}
                          onChange={(e) => setJobExperience(e.target.value)}
                          placeholder="3+ years"
                          className="w-full rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted/55 focus:border-accent-crimson-cta focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                      <div className="sm:col-span-3">
                        <label
                          htmlFor="modal-job-currency"
                          className="block text-xs font-medium text-ink-primary mb-1.5"
                        >
                          Currency
                        </label>
                        <SelectDropdown
                          id="modal-job-currency"
                          value={jobSalaryCurrency}
                          onChange={setJobSalaryCurrency}
                          searchable
                          searchPlaceholder="Search currency (USD, INR...)"
                          openUpward
                          options={WORLD_CURRENCIES.map((c) => ({
                            value: c.code,
                            label: c.label,
                            displayLabel: `${c.code} (${c.symbol})`,
                          }))}
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label
                          htmlFor="modal-job-salary-min"
                          className="block text-xs font-medium text-ink-primary mb-1.5"
                        >
                          Salary Min ({WORLD_CURRENCIES.find((c) => c.code === jobSalaryCurrency)?.symbol ?? jobSalaryCurrency})
                        </label>
                        <input
                          id="modal-job-salary-min"
                          type="text"
                          inputMode="numeric"
                          value={jobSalaryMin}
                          onChange={(e) =>
                            setJobSalaryMin(e.target.value.replace(/[^\d]/g, ''))
                          }
                          placeholder={jobSalaryCurrency === 'INR' ? '1200000' : '90000'}
                          className="w-full rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted/55 focus:border-accent-crimson-cta focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label
                          htmlFor="modal-job-salary-max"
                          className="block text-xs font-medium text-ink-primary mb-1.5"
                        >
                          Salary Max ({WORLD_CURRENCIES.find((c) => c.code === jobSalaryCurrency)?.symbol ?? jobSalaryCurrency})
                        </label>
                        <input
                          id="modal-job-salary-max"
                          type="text"
                          inputMode="numeric"
                          value={jobSalaryMax}
                          onChange={(e) =>
                            setJobSalaryMax(e.target.value.replace(/[^\d]/g, ''))
                          }
                          placeholder={jobSalaryCurrency === 'INR' ? '2400000' : '140000'}
                          className="w-full rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted/55 focus:border-accent-crimson-cta focus:outline-none"
                        />
                      </div>
                      {!editingJob&&<div className="sm:col-span-3">
                        <label
                          htmlFor="modal-job-deadline"
                          className="block text-xs font-medium text-ink-primary mb-1.5"
                        >
                          Deadline
                        </label>
                        <DeadlineDatePicker
                          id="modal-job-deadline"
                          value={jobDeadline}
                          onChange={setJobDeadline}
                          placeholder="Select date"
                        />
                      </div>}
                    </div>
                  </div>
                )}

                {jobModalStep === 2 && (
                  <div className="space-y-4">
                    <div className="profile-grid">
                      {!editingJob&&<label>Posting start date<CalendarField value={jobStart} onChange={setJobStart}/></label>}
                      <label>Job information link<input type="url" maxLength={1000} value={jobLink} onChange={e=>setJobLink(e.target.value)} placeholder="https://…"/></label>
                      {jobEmploymentType==='Internship'&&<><label>Internship start date<CalendarField value={internshipStart} onChange={setInternshipStart}/></label><label>Duration (weeks)<input type="number" min={1} max={260} value={internshipWeeks} onChange={e=>setInternshipWeeks(e.target.value)}/></label></>}
                    </div>
                    <p className="text-xs">Posting dates use UTC. Applications are accepted through the end of the closing date.</p>
                    <JobImageEditor jobId={editingJob?.id} images={editingJob?.images||[]} token={token||''} changes={imageChanges} onChange={setImageChanges} disabled={jobBusy}/>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="modal-job-req-skills"
                          className="block text-xs font-medium text-ink-primary mb-1.5"
                        >
                          Required Skills
                        </label>
                        <input
                          id="modal-job-req-skills"
                          type="text"
                          value={requiredSkillInput}
                          onChange={(e) => setRequiredSkillInput(e.target.value)}
                          onKeyDown={(e) =>
                            handleAddSkill(
                              e,
                              requiredSkillInput,
                              setRequiredSkillInput,
                              requiredSkills,
                              setRequiredSkills
                            )
                          }
                          placeholder="Type and press Enter"
                          className="w-full rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted/55 focus:border-accent-crimson-cta focus:outline-none"
                        />
                        {requiredSkills.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {requiredSkills.map((skill) => (
                              <span
                                key={skill}
                                className="inline-flex items-center gap-1 rounded-md bg-[#f4eae6] px-2.5 py-0.5 text-xs font-medium text-ink-primary"
                              >
                                {skill}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRequiredSkills((prev) =>
                                      prev.filter((s) => s !== skill)
                                    )
                                  }
                                  aria-label={`Remove ${skill}`}
                                  className="text-ink-muted hover:text-accent-crimson-cta cursor-pointer"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="modal-job-pref-skills"
                          className="block text-xs font-medium text-ink-primary mb-1.5"
                        >
                          Preferred Skills
                        </label>
                        <input
                          id="modal-job-pref-skills"
                          type="text"
                          value={preferredSkillInput}
                          onChange={(e) => setPreferredSkillInput(e.target.value)}
                          onKeyDown={(e) =>
                            handleAddSkill(
                              e,
                              preferredSkillInput,
                              setPreferredSkillInput,
                              preferredSkills,
                              setPreferredSkills
                            )
                          }
                          placeholder="Type and press Enter"
                          className="w-full rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted/55 focus:border-accent-crimson-cta focus:outline-none"
                        />
                        {preferredSkills.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {preferredSkills.map((skill) => (
                              <span
                                key={skill}
                                className="inline-flex items-center gap-1 rounded-md border border-[#e5d9d4] bg-[#fcf9f7] px-2.5 py-0.5 text-xs font-medium text-ink-secondary"
                              >
                                {skill}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreferredSkills((prev) =>
                                      prev.filter((s) => s !== skill)
                                    )
                                  }
                                  aria-label={`Remove ${skill}`}
                                  className="text-ink-muted hover:text-accent-crimson-cta cursor-pointer"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="modal-job-education"
                        className="block text-xs font-medium text-ink-primary mb-1.5"
                      >
                        Education
                      </label>
                      <input
                        id="modal-job-education"
                        type="text"
                        value={jobEducation}
                        onChange={(e) => setJobEducation(e.target.value)}
                        placeholder="Bachelor's degree"
                        className="w-full rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted/55 focus:border-accent-crimson-cta focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="modal-job-desc"
                        className="block text-xs font-medium text-ink-primary mb-1.5"
                      >
                        Job Description
                      </label>
                      <textarea
                        id="modal-job-desc"
                        rows={3}
                        value={jobDescription}
                        onChange={(e) => setJobDescription(e.target.value)}
                        placeholder="Describe the role, team, and impact..."
                        className="w-full rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted/55 focus:border-accent-crimson-cta focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="modal-job-resp"
                          className="block text-xs font-medium text-ink-primary mb-1.5"
                        >
                          Responsibilities (one per line)
                        </label>
                        <textarea
                          id="modal-job-resp"
                          rows={3}
                          value={jobResponsibilities}
                          onChange={(e) => setJobResponsibilities(e.target.value)}
                          placeholder="Lead backend architecture&#10;Collaborate with product &amp; design"
                          className="w-full rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted/55 focus:border-accent-crimson-cta focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="modal-job-reqs"
                          className="block text-xs font-medium text-ink-primary mb-1.5"
                        >
                          Requirements (one per line)
                        </label>
                        <textarea
                          id="modal-job-reqs"
                          rows={3}
                          value={jobRequirements}
                          onChange={(e) => setJobRequirements(e.target.value)}
                          placeholder="3+ years production Go or TypeScript&#10;Strong API design fundamentals"
                          className="w-full rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted/55 focus:border-accent-crimson-cta focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {jobModalStep === 3 && (
                  <div className="space-y-4">
                    <div>
                      <label
                        htmlFor="modal-job-question"
                        className="block text-xs font-medium text-ink-primary mb-1"
                      >
                        Interview Question to Ask Candidates
                      </label>
                      <p className="text-xs text-ink-muted mb-2.5">
                        Add custom questions Define.ai will ask applicants for this role.
                      </p>

                      <div className="job-question-input flex gap-2">
                        <input
                          id="modal-job-question"
                          type="text"
                          value={customQuestionInput}
                          onChange={(e) => setCustomQuestionInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddQuestion();
                            }
                          }}
                          placeholder="e.g. Walk me through a high-scale system you designed."
                          className="flex-1 rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-muted/55 focus:border-accent-crimson-cta focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleAddQuestion}
                          className="job-question-add profile-outline-button" disabled={!customQuestionInput.trim()}
                        >
                          Add
                        </button>
                      </div>

                      {customQuestions.length > 0 ? (
                        <ul className="mt-3 space-y-2">
                          {customQuestions.map((q, idx) => (
                            <li
                              key={`${q}-${idx}`}
                              className="job-question-row flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium"
                            >
                              <span>
                                <span className="font-semibold mr-1.5">
                                  Q{idx + 1}.
                                </span>
                                {q}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomQuestions((prev) =>
                                    prev.filter((_, i) => i !== idx)
                                  )
                                }
                                aria-label={`Remove question ${idx + 1}`}
                                className="profile-media-close"
                              >
                                ×
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-3 text-xs text-ink-muted">
                          Add at least one role-specific interview question before publishing.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {jobError&&<p className="profile-error shrink-0 px-4 sm:px-6" role="alert">{jobError}</p>}
              {/* Footer */}
              <div className="job-form-footer flex shrink-0 items-center justify-between gap-3 border-t border-[var(--ws-modal-divider,var(--ws-border))] px-4 py-3 sm:px-6 sm:py-4">
                <div>
                  {jobModalStep > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setJobModalStep((prev) => (prev === 3 ? 2 : 1))
                      }
                      className="rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-xs font-semibold text-ink-secondary hover:bg-[#fcf9f7] cursor-pointer"
                    >
                      Back
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {if(!jobBusy)setShowNewJobForm(false);}}
                    className="rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-xs font-semibold text-ink-secondary hover:bg-[#fcf9f7] cursor-pointer"
                  >
                    Cancel
                  </button>
                  {(!editingJob||editingJob.draft)&&<button type="button" className="profile-outline-button" disabled={jobBusy} onClick={e=>void handleCreateJob(e,true)}>Save draft</button>}
                  {jobModalStep < 3 && (!editingJob||editingJob.draft) ? (
                    <GradientButton
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() =>
                        setJobModalStep((prev) => (prev === 1 ? 2 : 3))
                      }
                    >
                      Continue
                    </GradientButton>
                  ) : (
                    <GradientButton type="submit" variant="primary" size="sm" disabled={jobBusy}>
                      {jobBusy?'Saving…':editingJob&&!editingJob.draft?'Save changes':'Publish Job'}
                    </GradientButton>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default CompanyDashboardPage;
