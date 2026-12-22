import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createScorecardRemote,
  deleteTemplateRemote,
  fetchRecruiterDashboard,
  fetchMyApplications,
  submitApplication,
  scheduleCandidateInterview,
  type InvitationDelivery,
  type ApplicationEmailDelivery,
  fetchTemplates,
  resetRecruiterDemoRemote,
  updateCandidateRemote,
  updateRequisitionPositionsRemote,
  updateVoiceSettingsRemote,
  upsertTemplateRemote,
} from '../api/client';
import {
  DEFAULT_VOICE_SETTINGS,
  SEED_PLATFORM_STATE,
} from '../data/mockData';
import type {
  AuthUser,
  BackendStatus,
  CandidateRecord,
  CandidateStatus,
  CompetencyScores,
  InterviewTemplate,
  PlatformState,
  RequisitionSummary,
  TranscriptTurn,
  VoiceSettings,
} from '../types/domain';
import { useOptionalAuth } from './AuthContext';

export const PLATFORM_STORAGE_KEY = 'defineai_platform_v1';
const stateKey = () => import.meta.env.VITE_APPROVED_PREVIEW === 'true' ? 'defineai_preview_recruitment_v3' : PLATFORM_STORAGE_KEY;
const isPreview = () => import.meta.env.VITE_APPROVED_PREVIEW === 'true';
function previewCandidate(job: InterviewTemplate, name: string, email: string, id: string): CandidateRecord {
  return {id,name,email,roleId:job.id,roleTitle:job.roleTitle,appliedAt:new Date().toISOString(),status:'New',overallScore:0,scores:{technical:0,communication:0,problemSolving:0,roleAlignment:0},summary:'Application received. Interview pending.',strengths:[],improvements:[],integrityNote:'',recruiterNotes:'',transcript:[]};
}
function linkedPreviewRecords(): CandidateRecord[] {
  const pending = previewCandidate(SEED_PLATFORM_STATE.templates[0], 'Maya Lin', 'candidate@define.ai', 'cand-preview-maya');
  pending.atsDecision = 'accepted';
  pending.atsScore = 80;
  pending.interviewSchedule = { startsAt: new Date(Date.now()+86400000*2).toISOString(), durationMinutes: 35 };
  const done = previewCandidate(SEED_PLATFORM_STATE.templates[3], 'Maya Lin', 'candidate@define.ai', 'cand-preview-maya-completed');
  done.appliedAt=new Date(Date.now()-86400000*5).toISOString();done.interviewedAt=new Date(Date.now()-86400000*2).toISOString();done.status='AI Interviewed';done.overallScore=83;
  done.scores={technical:85,communication:81,problemSolving:84,roleAlignment:82};done.summary='Interview completed. The hiring team is reviewing your application.';
  done.transcript=[{id:'maya-preview-turn-1',questionIndex:0,question:'Describe a component system you built and how you verified accessibility.',isFollowUp:false,candidateAnswer:'I built reusable form and layout components and tested keyboard focus, screen reader labels and responsive behavior.',responseMode:'voice',durationSeconds:51,turnScore:83,rubricSignal:'Sample interview evidence',timestamp:done.interviewedAt}];
  return [pending,done];
}


export interface CompleteInterviewInput {
  name: string;
  email: string;
  roleId: string;
  roleTitle: string;
  scores: CompetencyScores;
  overallScore?: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  integrityNote?: string;
  transcript: TranscriptTurn[];
}

interface PlatformContextValue {
  templates: InterviewTemplate[];
  candidates: CandidateRecord[];
  voiceSettings: VoiceSettings;
  requisitions: RequisitionSummary[];
  backendStatus: BackendStatus;
  refreshFromBackend: () => Promise<void>;
  scheduleInterview: (candidateId: string, startsAt: string, durationMinutes: number, nextRound?:boolean) => Promise<InvitationDelivery>;
  applyForJob: (job: InterviewTemplate, user: AuthUser) => Promise<CandidateRecord & {emailDelivery?:ApplicationEmailDelivery}>;
  ingestCandidateRecord: (record: CandidateRecord) => void;
  completeInterview: (input: CompleteInterviewInput) => CandidateRecord;
  updateCandidateStatus: (candidateId: string, status: CandidateStatus) => Promise<ApplicationEmailDelivery>;
  updateCandidateNotes: (candidateId: string, recruiterNotes: string) => Promise<void>;
  saveTemplate: (template: InterviewTemplate) => boolean;
  savePosting: (template:InterviewTemplate)=>Promise<InterviewTemplate>;
  removePosting: (templateId:string)=>Promise<void>;
  deleteTemplate: (templateId: string) => boolean;
  updateTemplatePositions: (templateId: string, openPositions: number) => void;
  updateVoiceSettings: (patch: Partial<VoiceSettings>) => void;
  resetDemoData: () => void;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

function isValidPlatformState(raw: unknown): raw is PlatformState {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<PlatformState>;

  if (candidate.version !== 1) return false;
  if (!Array.isArray(candidate.templates) || candidate.templates.length === 0) {
    return false;
  }
  if (!Array.isArray(candidate.candidates)) {
    return false;
  }
  if (!candidate.voiceSettings || typeof candidate.voiceSettings !== 'object') {
    return false;
  }

  const hasValidTemplates = candidate.templates.every(
    (t) =>
      t &&
      typeof t.id === 'string' &&
      typeof t.roleTitle === 'string' &&
      t.roleTitle.trim().length > 0 &&
      Array.isArray(t.questions) &&
      t.questions.length > 0
  );

  if (!hasValidTemplates) return false;

  const hasValidCandidates = candidate.candidates.every(
    (c) =>
      c &&
      typeof c.id === 'string' &&
      typeof c.name === 'string' &&
      typeof c.roleId === 'string' &&
      Array.isArray(c.transcript)
  );

  return hasValidCandidates;
}

function cloneSeedState(): PlatformState {
  return {
    version: SEED_PLATFORM_STATE.version,
    templates: SEED_PLATFORM_STATE.templates.map((t) => ({
      ...t,
      questions: t.questions.map((q) => ({
        ...q,
        expectedSignals: [...q.expectedSignals],
      })),
    })),
    candidates: [...SEED_PLATFORM_STATE.candidates, ...(isPreview() ? linkedPreviewRecords() : [])].map((c) => ({
      ...c,
      scores: { ...c.scores },
      strengths: [...c.strengths],
      improvements: [...c.improvements],
      transcript: c.transcript.map((turn) => ({ ...turn })),
    })),
    voiceSettings: { ...DEFAULT_VOICE_SETTINGS },
  };
}

function loadInitialState(): PlatformState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return cloneSeedState();
  }
  try {
    const raw = window.localStorage.getItem(stateKey());
    if (!raw) return cloneSeedState();
    const parsed: unknown = JSON.parse(raw);
    if (isValidPlatformState(parsed)) {
      return {
        ...parsed,
        voiceSettings: {
          ...DEFAULT_VOICE_SETTINGS,
          ...parsed.voiceSettings,
        },
      };
    }
    return cloneSeedState();
  } catch {
    return cloneSeedState();
  }
}

function persistState(state: PlatformState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(stateKey(), JSON.stringify(state));
  } catch {
    // Ignore QuotaExceededError / SecurityError in restricted environments
  }
}

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const auth = useOptionalAuth();
  const authToken = auth?.token ?? null;
  const authRole = auth?.user?.role ?? null;
  const verificationPending = Boolean(auth?.user?.verificationPending);
  const isAuthLoading = auth?.isAuthLoading ?? false;

  const isolatedLiveAccount = Boolean(auth) && !isPreview();
  const [state, setState] = useState<PlatformState>(() => isolatedLiveAccount ? {version:1,templates:[],candidates:[],voiceSettings:{...DEFAULT_VOICE_SETTINGS}} : loadInitialState());
  const [backendStatus, setBackendStatus] = useState<BackendStatus>('checking');
  const templatesRef = useRef<InterviewTemplate[]>(state.templates);
  const liveAccount = useRef(authToken+":"+authRole);
  liveAccount.current=authToken+":"+authRole;
  useEffect(()=>{if(isolatedLiveAccount)setState({version:1,templates:[],candidates:[],voiceSettings:{...DEFAULT_VOICE_SETTINGS}});},[authToken,authRole,isolatedLiveAccount]);

  useEffect(() => {
    templatesRef.current = state.templates;
    if (!isolatedLiveAccount) persistState(state);
  }, [state, isolatedLiveAccount]);

  const refreshFromBackend = useCallback(async () => {
    if (isAuthLoading) return;
    if (isPreview()) { setBackendStatus('offline'); return; }
    const account=liveAccount.current;
    try {
      if (verificationPending || authRole === 'candidate' || (authToken && authRole !== 'recruiter') || (isolatedLiveAccount && !authToken)) {
        const [res, mine] = await Promise.all([fetchTemplates(), !verificationPending && authRole === "candidate" && authToken ? fetchMyApplications(authToken) : Promise.resolve({candidates: []})]);
        if(liveAccount.current!==account)return;
        if (Array.isArray(res.templates)) {
          templatesRef.current = res.templates;
          setState((prev) => ({
            ...prev,
            templates: res.templates,
            candidates: mine.candidates,
          }));
        }
        setBackendStatus('connected');
        return;
      }

      const data = await fetchRecruiterDashboard(authToken);
      if(liveAccount.current!==account)return;
      if (Array.isArray(data.templates)) {
        templatesRef.current = data.templates;
        setState({
          version: 1,
          templates: data.templates,
          candidates: Array.isArray(data.candidates) ? data.candidates : [],
          voiceSettings: data.voiceSettings ?? DEFAULT_VOICE_SETTINGS,
        });
      }
      setBackendStatus('connected');
    } catch {
      if(liveAccount.current===account)setBackendStatus('offline');
    }
  }, [authRole, authToken, verificationPending, isAuthLoading, isolatedLiveAccount]);

  useEffect(() => {
    if (isAuthLoading) return;
    void refreshFromBackend();
  }, [isAuthLoading, refreshFromBackend]);

  useEffect(() => {
    const sync = (event: StorageEvent) => { if (isPreview() && event.key === stateKey()) setState(loadInitialState()); };
    const focus = () => { if (!isPreview() && authToken) void refreshFromBackend(); };
    window.addEventListener('storage', sync);
    window.addEventListener('focus', focus);
    return () => { window.removeEventListener('storage',sync); window.removeEventListener('focus',focus); };
  },[authToken,refreshFromBackend]);

  const awaitingScore = state.candidates.some(c => c.atsDecision === 'pending' || c.atsDecision === 'delayed');
  useEffect(() => {
    if (!authToken || !awaitingScore || isPreview()) return;
    let stopped = false;
    const poll = async () => {
      if (!document.hidden) await refreshFromBackend();
      if (!stopped) timer = window.setTimeout(poll, 15000);
    };
    let timer = window.setTimeout(poll, 10000);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [awaitingScore, authToken, refreshFromBackend]);

  const scheduleInterview = useCallback(async (candidateId: string, startsAt: string, durationMinutes: number,nextRound=false) => {
    if (!authToken || authRole !== 'recruiter') throw new Error('Recruiter account required.');
    const interviewSchedule = {startsAt,durationMinutes};
    const account=liveAccount.current;
    const result = isPreview() ? null : await scheduleCandidateInterview(authToken,candidateId,{...interviewSchedule,nextRound});
    const saved=result?.candidate;
    if(liveAccount.current!==account)throw new Error('Your account changed. Sign in again.');
    setState(prev=>({...prev,candidates:prev.candidates.map(c=>{
      if(c.id!==candidateId)return c;if(saved)return saved;
      const round=c.interviewRound||1;
      const previousRounds=nextRound&&c.interviewedAt?[...(c.previousRounds||[]),{round,schedule:c.interviewSchedule,completedAt:c.interviewedAt,overallScore:c.overallScore,scores:c.scores,summary:c.summary,strengths:c.strengths,improvements:c.improvements,integrityNote:c.integrityNote,transcript:c.transcript}]:c.previousRounds;
      const interviewRound=nextRound?round+1:round;
      return {...c,...(nextRound?{interviewedAt:undefined,interviewTerminatedAt:undefined,overallScore:0,scores:{technical:0,communication:0,problemSolving:0,roleAlignment:0},summary:'Next interview round scheduled.',strengths:[],improvements:[],integrityNote:'',transcript:[],isNewSubmission:false}:{}),interviewSchedule,interviewRound,previousRounds,events:[...(c.events?.length?c.events:[{kind:'applied' as const,at:c.appliedAt}]),{kind:!nextRound&&c.interviewSchedule?'rescheduled' as const:'scheduled' as const,at:new Date().toISOString(),startsAt,round:interviewRound}]};
    })}));
    return result?.invitationDelivery??(isPreview()?'preview':'unavailable');
  },[authRole,authToken]);
  const applyForJob = useCallback(async (job: InterviewTemplate, user: AuthUser) => {
    if (!authToken || user.role !== 'candidate') throw new Error('Sign in as a candidate to apply.');
    const account=liveAccount.current;
    const result=isPreview()?{candidate:previewCandidate(job,user.name,user.email,'cand-preview-'+job.id+'-'+user.id),emailDelivery:'preview' as const}:await submitApplication(authToken,job.id);
    if(liveAccount.current!==account)throw new Error('Your account changed. Sign in again.');
    const record=result.candidate;
    setState(prev => {
      const existing=prev.candidates.find(c=>c.roleId===job.id&&c.email.toLowerCase()===user.email.toLowerCase());
      if(existing) return prev;
      return {...prev,candidates:[record,...prev.candidates]};
    });
    return {...record,emailDelivery:result.emailDelivery??'unavailable'};
  },[authToken]);

  const ingestCandidateRecord = useCallback((record: CandidateRecord) => {
    setState((prev) => {
      const exists = prev.candidates.some((c) => c.id === record.id);
      return {
        ...prev,
        candidates: exists
          ? prev.candidates.map((c) => (c.id === record.id ? record : c))
          : [record, ...prev.candidates],
      };
    });
  }, []);

  const completeInterview = useCallback(
    (input: CompleteInterviewInput): CandidateRecord => {
      const nowIso = new Date().toISOString();
      const computedOverall =
        typeof input.overallScore === 'number'
          ? Math.round(input.overallScore)
          : Math.round(
              (input.scores.technical +
                input.scores.communication +
                input.scores.problemSolving +
                input.scores.roleAlignment) /
                4
            );

      const newRecord: CandidateRecord = {
        id: `cand-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: input.name.trim() || 'Demo Candidate',
        email: input.email.trim() || 'candidate@example.com',
        roleId: input.roleId,
        roleTitle: input.roleTitle,
        appliedAt: nowIso,
        interviewedAt: nowIso,
        status: 'AI Interviewed',
        overallScore: Math.max(0, Math.min(100, computedOverall)),
        scores: {
          technical: Math.round(input.scores.technical),
          communication: Math.round(input.scores.communication),
          problemSolving: Math.round(input.scores.problemSolving),
          roleAlignment: Math.round(input.scores.roleAlignment),
        },
        summary: input.summary,
        strengths: input.strengths,
        improvements: input.improvements,
        integrityNote:
          input.integrityNote ??
          'Rubric-locked semantic evaluation · Zero visual/facial scoring · TTS & Voice Studio verified',
        recruiterNotes: '',
        transcript: input.transcript,
        isNewSubmission: true,
      };

      setState((prev) => ({
        ...prev,
        candidates: [newRecord, ...prev.candidates.filter(c=>!isPreview() || c.roleId!==newRecord.roleId || c.email.toLowerCase()!==newRecord.email.toLowerCase())],
      }));

      void createScorecardRemote(
        {
          name: newRecord.name,
          email: newRecord.email,
          roleId: newRecord.roleId,
          roleTitle: newRecord.roleTitle,
          scores: newRecord.scores,
          overallScore: newRecord.overallScore,
          summary: newRecord.summary,
          strengths: newRecord.strengths,
          improvements: newRecord.improvements,
          integrityNote: newRecord.integrityNote,
          transcript: newRecord.transcript,
        },
        authToken
      )
        .then((res) => {
          if (res?.candidate) {
            setState((prev) => ({
              ...prev,
              candidates: prev.candidates.map((c) =>
                c.id === newRecord.id ? res.candidate : c
              ),
            }));
          }
        })
        .catch(() => {
          // Offline / fallback mode keeps optimistic local record
        });

      return newRecord;
    },
    [authToken]
  );

  const updateCandidateStatus = useCallback(async (candidateId:string,status:CandidateStatus)=>{
    if(authToken&&!isPreview()){
      const account=liveAccount.current;
      const {candidate,emailDelivery}=await updateCandidateRemote(candidateId,{status},authToken);
      if(liveAccount.current!==account)throw new Error('Your account changed. Sign in again.');
      setState(prev=>({...prev,candidates:prev.candidates.map(c=>c.id===candidateId?candidate:c)}));
      return emailDelivery??'unavailable';
    }else{
      setState(prev=>({...prev,candidates:prev.candidates.map(c=>c.id!==candidateId||c.status===status?c:{...c,status,events:[...(c.events?.length?c.events:[{kind:'applied' as const,at:c.appliedAt}]),{kind:'status' as const,at:new Date().toISOString(),status}]})}));
      return 'preview' as const;
    }
  },[authToken]);

  const updateCandidateNotes = useCallback(
    async (candidateId: string, recruiterNotes: string) => {
      if(authToken&&!isPreview()) {
        const account=liveAccount.current;
        const {candidate}=await updateCandidateRemote(candidateId,{recruiterNotes},authToken);
        if(liveAccount.current!==account)return;
        setState(prev=>({...prev,candidates:prev.candidates.map(c=>c.id===candidateId?candidate:c)}));
      } else {
        setState(prev=>({...prev,candidates:prev.candidates.map(c=>c.id===candidateId?{...c,recruiterNotes}:c)}));
      }
    },[authToken]
  );

  const saveTemplate = useCallback(
    (template: InterviewTemplate): boolean => {
      const cleanTitle = template.roleTitle.trim();
      if (!cleanTitle || !Array.isArray(template.questions) || template.questions.length === 0) {
        return false;
      }

      const sanitizedTemplate: InterviewTemplate = {
        ...template,
        roleTitle: cleanTitle,
        department: template.department.trim() || 'General',
        seniority: template.seniority.trim() || 'Mid-Senior',
        location: template.location.trim() || 'Remote',
        openPositions: Math.max(0, Math.round(template.openPositions || 0)),
        questions: template.questions.map((q) => ({
          ...q,
          prompt: q.prompt.trim(),
          expectedSignals: q.expectedSignals
            .map((s) => s.trim())
            .filter(Boolean),
          timeLimitSec: Math.max(30, Math.round(q.timeLimitSec || 90)),
        })),
      };

      const current = templatesRef.current;
      const existsSync = current.some((t) => t.id === sanitizedTemplate.id);
      templatesRef.current = existsSync
        ? current.map((t) =>
            t.id === sanitizedTemplate.id ? sanitizedTemplate : t
          )
        : [sanitizedTemplate, ...current];

      setState((prev) => {
        const exists = prev.templates.some((t) => t.id === sanitizedTemplate.id);
        const nextTemplates = exists
          ? prev.templates.map((t) =>
              t.id === sanitizedTemplate.id ? sanitizedTemplate : t
            )
          : [sanitizedTemplate, ...prev.templates];

        const nextCandidates = prev.candidates.map((c) =>
          c.roleId === sanitizedTemplate.id
            ? { ...c, roleTitle: sanitizedTemplate.roleTitle }
            : c
        );

        return {
          ...prev,
          templates: nextTemplates,
          candidates: nextCandidates,
        };
      });

      void upsertTemplateRemote(sanitizedTemplate, authToken).catch(() => {});
      return true;
    },
    [authToken]
  );

  // Live posting operations are server-confirmed; preview edits remain isolated.
  const savePosting=useCallback(async (template:InterviewTemplate)=>{
    if(!template.roleTitle.trim()||(!template.draft&&!template.questions.length))throw new Error('Enter a job title and, before publishing, at least one interview question.');
    if(!authToken||authRole!=='recruiter')throw new Error('Recruiter account required.');
    const account=liveAccount.current;
    const saved=isPreview()?template:(await upsertTemplateRemote(template,authToken)).template;
    if(liveAccount.current!==account)throw new Error('Your account changed. Sign in again.');
    templatesRef.current=[saved,...templatesRef.current.filter(t=>t.id!==saved.id)];
    setState(prev=>({...prev,templates:prev.templates.some(t=>t.id===saved.id)?prev.templates.map(t=>t.id===saved.id?saved:t):[saved,...prev.templates],candidates:prev.candidates.map(a=>a.roleId===saved.id?{...a,roleTitle:saved.roleTitle}:a)}));
    return saved;
  },[authToken,authRole]);

  const removePosting=useCallback(async(templateId:string)=>{
    if(!authToken||authRole!=='recruiter')throw new Error('Recruiter account required.');
    const account=liveAccount.current;
    if(isPreview()){
      if(templatesRef.current.length<=1)throw new Error('Cannot delete the last remaining template.');
      if(state.candidates.some(c=>c.roleId===templateId))throw new Error('Close this posting to retain its applications.');
    }else await deleteTemplateRemote(templateId,authToken);
    if(liveAccount.current!==account)throw new Error('Your account changed. Sign in again.');
    templatesRef.current=templatesRef.current.filter(t=>t.id!==templateId);
    setState(prev=>({...prev,templates:prev.templates.filter(t=>t.id!==templateId)}));
  },[authToken,authRole,state.candidates]);

  const deleteTemplate = useCallback(
    (templateId: string): boolean => {
      const current = templatesRef.current;
      if (current.length <= 1 || !current.some((t) => t.id === templateId)) {
        return false;
      }

      templatesRef.current = current.filter((t) => t.id !== templateId);

      setState((prev) => {
        if (prev.templates.length <= 1) {
          return prev;
        }
        const nextTemplates = prev.templates.filter((t) => t.id !== templateId);
        if (nextTemplates.length === prev.templates.length) {
          return prev;
        }
        return {
          ...prev,
          templates: nextTemplates,
        };
      });

      void deleteTemplateRemote(templateId, authToken).catch(() => {});
      return true;
    },
    [authToken]
  );

  const updateTemplatePositions = useCallback(
    (templateId: string, openPositions: number) => {
      const clamped = Math.max(0, Math.round(openPositions));
      setState((prev) => ({
        ...prev,
        templates: prev.templates.map((t) =>
          t.id === templateId ? { ...t, openPositions: clamped } : t
        ),
      }));
      void updateRequisitionPositionsRemote(templateId, clamped, authToken).catch(() => {});
    },
    [authToken]
  );

  const updateVoiceSettings = useCallback(
    (patch: Partial<VoiceSettings>) => {
      setState((prev) => ({
        ...prev,
        voiceSettings: {
          ...prev.voiceSettings,
          ...patch,
        },
      }));
      void updateVoiceSettingsRemote(patch, authToken).catch(() => {});
    },
    [authToken]
  );

  const resetDemoData = useCallback(() => {
    const fresh = cloneSeedState();
    templatesRef.current = fresh.templates;
    setState(fresh);
    persistState(fresh);

    void resetRecruiterDemoRemote(authToken)
      .then((res) => {
        if (Array.isArray(res.templates) && res.templates.length > 0) {
          templatesRef.current = res.templates;
          setState({
            version: 1,
            templates: res.templates,
            candidates: res.candidates,
            voiceSettings: res.voiceSettings,
          });
        }
      })
      .catch(() => {});
  }, [authToken]);

  const requisitions = useMemo<RequisitionSummary[]>(() => {
    return state.templates.map((tpl) => {
      const roleCandidates = state.candidates.filter(
        (c) => c.roleId === tpl.id
      );
      const interviewed = roleCandidates.filter(
        (c) => c.status !== 'New' && c.overallScore > 0
      );
      const shortlistedCount = roleCandidates.filter(
        (c) => c.status === 'Shortlisted'
      ).length;
      const advancedCount = roleCandidates.filter(
        (c) => c.status === 'Advanced'
      ).length;
      const avgScore =
        interviewed.length > 0
          ? Math.round(
              interviewed.reduce((sum, c) => sum + c.overallScore, 0) /
                interviewed.length
            )
          : 0;

      return {
        templateId: tpl.id,
        roleTitle: tpl.roleTitle,
        department: tpl.department,
        seniority: tpl.seniority,
        location: tpl.location,
        openPositions: tpl.openPositions,
        totalCandidates: roleCandidates.length,
        interviewedCount: interviewed.length,
        shortlistedCount,
        advancedCount,
        avgScore,
      };
    });
  }, [state.templates, state.candidates]);

  const value = useMemo<PlatformContextValue>(
    () => ({
      templates: state.templates,
      candidates: state.candidates,
      voiceSettings: state.voiceSettings,
      requisitions,
      backendStatus,
      refreshFromBackend,
      scheduleInterview,
      applyForJob,
      ingestCandidateRecord,
      completeInterview,
      updateCandidateStatus,
      updateCandidateNotes,
      saveTemplate,
      savePosting,
      removePosting,
      deleteTemplate,
      updateTemplatePositions,
      updateVoiceSettings,
      resetDemoData,
    }),
    [
      state.templates,
      state.candidates,
      state.voiceSettings,
      requisitions,
      backendStatus,
      refreshFromBackend,
      scheduleInterview,
      applyForJob,
      ingestCandidateRecord,
      completeInterview,
      updateCandidateStatus,
      updateCandidateNotes,
      saveTemplate,
      savePosting,
      removePosting,
      deleteTemplate,
      updateTemplatePositions,
      updateVoiceSettings,
      resetDemoData,
    ]
  );

  return (
    <PlatformContext.Provider value={value}>
      {children}
    </PlatformContext.Provider>
  );
}

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw new Error('usePlatform must be used within a PlatformProvider');
  }
  return ctx;
}
