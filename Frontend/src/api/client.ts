import type { SharedCareerProfile } from '../types/profile';
import type { AccountProfile, CandidateDetails, CompanyDetails, ProfileFileKind } from '../types/profile';
import type {
  AuthResponse,
  AuthUser,
  CandidateRecord,
  CandidateStatus,
  InterviewQuestion,
  InterviewSession,
  InterviewTemplate,
  JobImage,
  RequisitionSummary,
  ResponseMode,
  TranscriptTurn,
  UserRole,
  VoiceSettings,
} from '../types/domain';
import type { FinalInterviewEvaluation, TurnEvaluation } from '../utils/adaptiveEngine';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';
const DEFAULT_TIMEOUT_MS = 5000;

// Only compiled into the separately hosted visual review, not the production app.
const VISUAL_PREVIEW = import.meta.env.VITE_APPROVED_PREVIEW === 'true';
const previewUsers: Record<string, AuthUser> = {
  'preview-recruiter': {
    id: 'usr-demo-recruiter', name: 'Maya Sterling', email: 'recruiter@define.ai',
    role: 'recruiter', company: 'Define.ai Talent', createdAt: '2026-12-01T08:00:00Z',
  },
  'preview-candidate': {
    id: 'usr-demo-candidate', name: 'Maya Lin', email: 'candidate@define.ai',
    role: 'candidate', createdAt: '2026-12-01T08:05:00Z',
  },
};

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function requestJSON<T>(
  path: string,
  options: RequestInit & { token?: string | null; timeoutMs?: number } = {}
): Promise<T> {
  if (VISUAL_PREVIEW) {
    const demoToken = options.token ?? '';
    if (path === '/api/auth/me' && previewUsers[demoToken]) {
      return { user: previewUsers[demoToken] } as T;
    }
    if (path === '/api/auth/logout') return { ok: true } as T;
    if (path === '/api/auth/login') {
      const { email, password } = JSON.parse(String(options.body ?? '{}'));
      const key = email?.toLowerCase() === 'recruiter@define.ai' && password === 'DefineRecruiter2026!'
        ? 'preview-recruiter'
        : email?.toLowerCase() === 'candidate@define.ai' && password === 'DefineCandidate2026!'
          ? 'preview-candidate' : null;
      if (key) return { token: key, user: previewUsers[key] } as T;
      throw new ApiError(401, 'preview_demo_only', 'Visual preview only. Use the existing demo account from the review page.');
    }
    // Do not create real accounts, send messages, or invoke OAuth or scoring services.
    // The supplied PlatformContext already supports local seed data offline.
    throw new ApiError(503, 'preview_only', 'This is the frontend review. The live Go backend is not connected.');
  }
  const { token, timeoutMs = DEFAULT_TIMEOUT_MS, headers, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const reqHeaders = new Headers(headers);
  if (!reqHeaders.has('Content-Type') && rest.body !== undefined && !(rest.body instanceof FormData)) {
    reqHeaders.set('Content-Type', 'application/json');
  }
  if (token) {
    reqHeaders.set('Authorization', `Bearer ${token}`);
  }

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...rest,
      headers: reqHeaders,
      signal: rest.signal ? AbortSignal.any([controller.signal, rest.signal]) : controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const isJSON = contentType.includes('application/json');
    if (!isJSON) {
      throw new ApiError(res.status, 'non_json_response', 'Backend returned a non-JSON response.');
    }

    const data = await res.json();
    if (!res.ok) {
      const errCode = data?.error?.code || 'api_error';
      const errMsg = data?.error?.message || `Request failed with status ${res.status}`;
      throw new ApiError(res.status, errCode, errMsg);
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(0, 'timeout', 'Backend request timed out.');
    }
    throw new ApiError(0, 'network_error', 'Unable to reach Define.ai backend.');
  } finally {
    clearTimeout(timer);
  }
}

export async function checkHealth(): Promise<{ status: string; service: string; version: string }> {
  return requestJSON('/api/health');
}

export async function submitContactMessage(payload: {
  name: string;
  email: string;
  message: string;
}): Promise<{ contact: { id: string; name: string; email: string; message: string; createdAt: string } }> {
  return requestJSON('/api/contact', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function registerUser(payload: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  company?: string;
}): Promise<AuthResponse> {
  return requestJSON('/api/auth/register', {
    method: 'POST',
    timeoutMs: 25000,
    body: JSON.stringify(payload),
  });
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return requestJSON('/api/auth/login', {
    method: 'POST',
    timeoutMs: 15000,
    body: JSON.stringify(payload),
  });
}

export async function oauthLoginUser(payload: {
  provider: 'google' | 'github';
  role: UserRole;
}): Promise<AuthResponse> {
  return requestJSON('/api/auth/oauth', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function startGoogleOAuth(
  role: UserRole|'existing'
): Promise<{ configured: boolean; authUrl?: string }> {
  return requestJSON(`/api/auth/google/start?role=${encodeURIComponent(role)}`, {
    timeoutMs: 15000,
  });
}

export async function completeGoogleOAuthRequest(payload: {
  code: string;
  state: string;
}): Promise<AuthResponse> {
  return requestJSON('/api/auth/google/callback', {
    method: 'POST',
    timeoutMs: 20000,
    body: JSON.stringify(payload),
  });
}

export async function startGitHubOAuth(
  role: UserRole|'existing'
): Promise<{ configured: boolean; authUrl?: string }> {
  return requestJSON(`/api/auth/github/start?role=${encodeURIComponent(role)}`, {
    timeoutMs: 15000,
  });
}

export async function completeGitHubOAuthRequest(payload: {
  code: string;
  state: string;
}): Promise<AuthResponse> {
  return requestJSON('/api/auth/github/callback', {
    method: 'POST',
    timeoutMs: 20000,
    body: JSON.stringify(payload),
  });
}

export async function logoutUser(token: string): Promise<{ ok: boolean }> {
  return requestJSON('/api/auth/logout', {
    method: 'POST',
    token,
  });
}

export async function fetchCurrentUser(token: string): Promise<{ user: AuthUser }> {
  return requestJSON('/api/auth/me', { token });
}

export async function fetchTemplates(): Promise<{ templates: InterviewTemplate[] }> {
  return requestJSON('/api/templates');
}

export type InvitationDelivery='sent'|'failed'|'unavailable'|'preview';
export function scheduleCandidateInterview(token: string, candidateId: string, schedule: { startsAt: string; durationMinutes: number; nextRound?:boolean }): Promise<{ candidate: CandidateRecord;invitationDelivery?:InvitationDelivery }> {
  return requestJSON('/api/recruiter/candidates/'+encodeURIComponent(candidateId)+'/schedule',{ token,method:'PUT',body:JSON.stringify(schedule),timeoutMs:30000 });
}
export function fetchMyApplications(token: string): Promise<{ candidates: CandidateRecord[] }> {
  return requestJSON('/api/candidate/applications', { token });
}
export type ApplicationEmailDelivery='queued'|'sent'|'failed'|'unavailable'|'not_needed'|'preview';
export function submitApplication(token: string, roleId: string): Promise<{ candidate: CandidateRecord;emailDelivery?:ApplicationEmailDelivery }> {
  // ATS submission includes JD/resume extraction and optional semantic scoring.
  return requestJSON('/api/candidate/applications', { token, method: 'POST', body: JSON.stringify({roleId}),timeoutMs:310000 });
}

export async function fetchRecruiterDashboard(token?: string | null): Promise<{
  templates: InterviewTemplate[];
  candidates: CandidateRecord[];
  requisitions: RequisitionSummary[];
  voiceSettings: VoiceSettings;
}> {
  return requestJSON('/api/recruiter/dashboard', { token });
}

export async function startInterviewSession(
  payload: { candidateName: string; candidateEmail: string; roleId: string },
  token?: string | null
): Promise<{
  interview: InterviewSession;
  template: InterviewTemplate;
  currentQuestion: InterviewQuestion | null;
  questionIndex: number;
  totalQuestions: number;
}> {
  return requestJSON('/api/interviews', {
    timeoutMs: 95000,
    method: 'POST',
    body: JSON.stringify(payload),
    token,
  });
}

export async function submitInterviewTurn(
  interviewId: string,
  payload: { answer: string; responseMode: ResponseMode; durationSeconds: number; audioB64?:string; telemetry?:Record<string,number|boolean>[] },
  token?: string | null
): Promise<{
  interview: InterviewSession;
  turn: TranscriptTurn;
  evaluation: TurnEvaluation;
  nextAction: 'follow_up' | 'next_question' | 'ready_to_complete';
  followUp: { prompt: string; reason: string } | null;
  nextQuestionIndex: number;
  nextQuestion: InterviewQuestion | null;
}> {
  return requestJSON(`/api/interviews/${encodeURIComponent(interviewId)}/respond`, {
    timeoutMs: 95000,
    method: 'POST',
    body: JSON.stringify(payload),
    token,
  });
}

export async function completeInterviewSession(
  interviewId: string,
  payload: { integrityNote?: string; turns?: TranscriptTurn[] },
  token?: string | null
): Promise<{
  interview: InterviewSession;
  candidate: CandidateRecord;
  evaluation: FinalInterviewEvaluation;
}> {
  return requestJSON(`/api/interviews/${encodeURIComponent(interviewId)}/complete`, {
    method: 'POST',
    body: JSON.stringify(payload),
    token,
  });
}

export async function updateCandidateRemote(
  candidateId: string,
  patch: { status?: CandidateStatus; recruiterNotes?: string },
  token?: string | null
): Promise<{ candidate: CandidateRecord;emailDelivery?:ApplicationEmailDelivery }> {
  return requestJSON(`/api/recruiter/candidates/${encodeURIComponent(candidateId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
    token,timeoutMs:30000,
  });
}

export async function createScorecardRemote(
  payload: {
    name: string;
    email: string;
    roleId: string;
    roleTitle: string;
    scores: CandidateRecord['scores'];
    overallScore?: number;
    summary: string;
    strengths: string[];
    improvements: string[];
    integrityNote?: string;
    transcript: TranscriptTurn[];
  },
  token?: string | null
): Promise<{ candidate: CandidateRecord }> {
  return requestJSON('/api/recruiter/scorecards', {
    method: 'POST',
    body: JSON.stringify(payload),
    token,
  });
}

export async function upsertTemplateRemote(
  template: InterviewTemplate,
  token?: string | null
): Promise<{ template: InterviewTemplate }> {
  return requestJSON('/api/recruiter/templates', {
    method: 'POST',
    body: JSON.stringify(template),
    token,
  });
}

export async function deleteTemplateRemote(
  templateId: string,
  token?: string | null
): Promise<{ deletedId: string }> {
  return requestJSON(`/api/recruiter/templates/${encodeURIComponent(templateId)}`, {
    method: 'DELETE',
    token,
  });
}

export async function updateRequisitionPositionsRemote(
  templateId: string,
  openPositions: number,
  token?: string | null
): Promise<{ requisition: RequisitionSummary }> {
  return requestJSON(`/api/recruiter/requisitions/${encodeURIComponent(templateId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ openPositions }),
    token,
  });
}

export async function updateVoiceSettingsRemote(
  patch: Partial<VoiceSettings>,
  token?: string | null
): Promise<{ voiceSettings: VoiceSettings }> {
  return requestJSON('/api/recruiter/voice-settings', {
    method: 'PUT',
    body: JSON.stringify(patch),
    token,
  });
}

export async function resetRecruiterDemoRemote(token?: string | null): Promise<{
  templates: InterviewTemplate[];
  candidates: CandidateRecord[];
  requisitions: RequisitionSummary[];
  voiceSettings: VoiceSettings;
}> {
  return requestJSON('/api/recruiter/reset', {
    method: 'POST',
    token,
  });
}

// Profile routes use the authenticated account identity; file keys are never accepted from the client.
export function getAccountProfile(token: string): Promise<{ profile: AccountProfile }> {
  return requestJSON('/api/profile', { token });
}
export function saveAccountProfile(token: string, candidate: CandidateDetails | undefined, complete: boolean, company?:CompanyDetails, identity?:{recruiterName?:string;companyName?:string}): Promise<{ profile: AccountProfile }> {
  return requestJSON('/api/profile', { token, method: 'PUT', body: JSON.stringify({ candidate, complete, company, ...identity }) });
}
export function uploadProfileFile(token: string, kind: ProfileFileKind, file: File): Promise<{ profile: AccountProfile }> {
  const body = new FormData(); body.append('file', file);
  return requestJSON('/api/profile/files/' + kind, { token, method: 'PUT', body, timeoutMs: 30000 });
}
export function deleteProfileFile(token: string, kind: ProfileFileKind): Promise<{ profile: AccountProfile }> {
  return requestJSON('/api/profile/files/' + kind, { token, method: 'DELETE' });
}
export async function fetchProfileFile(token: string, kind: ProfileFileKind): Promise<Blob> {
  if (VISUAL_PREVIEW) throw new ApiError(503, 'preview_only', 'Preview files are not uploaded.');
  const res = await fetch(API_BASE + '/api/profile/files/' + kind, { headers: {Authorization: 'Bearer ' + token}, signal: AbortSignal.timeout(30000), cache: 'no-store' });
  if (!res.ok) throw new ApiError(res.status, 'file_unavailable', 'Unable to retrieve this file.');
  return res.blob();
}
export function requestPasswordReset(email: string): Promise<{ok: boolean; message: string}> {
  return requestJSON('/api/auth/password-reset/request', { method: 'POST', body: JSON.stringify({email}), timeoutMs: 20000 });
}
export function confirmPasswordReset(token: string, password: string): Promise<{ok: boolean}> {
  return requestJSON('/api/auth/password-reset/confirm', { method: 'POST', body: JSON.stringify({token,password}) });
}

export const requestVerification = (token:string) => requestJSON<{ok:boolean}>('/api/auth/verification/resend',{method:'POST',token,timeoutMs:20000});
export const verifyEmailOTP = (token:string,code:string) => requestJSON<{ok:boolean}>('/api/auth/verification/otp',{method:'POST',token,body:JSON.stringify({code})});
export const verifyEmailLink = (linkToken:string) => requestJSON<{ok:boolean}>('/api/auth/verification/link',{method:'POST',body:JSON.stringify({token:linkToken})});

export interface ResumeAnalysis {
  name?:string; summary?:string; skills:string[]; education?:string[]; experience?:string[];
  score?:number; matchedSkills?:string[]; missingSkills?:string[]; recommendations?:string[];
}
export const analyzeResume = (token:string,kind:'extract'|'ats',file:File|null,description:string) => {
 const body=new FormData();if(file)body.append('file',file);if(description)body.append('description',description);
 // The ATS service may run extraction plus embedding/reranking remotely.
 return requestJSON<ResumeAnalysis>('/api/workbench/'+kind,{method:'POST',token,body,timeoutMs:55000});
};
export const runAgentTurn = (token:string,role:string,turns:{speaker:'agent'|'user';text:string}[]) => requestJSON<{reply:string;completed?:boolean}>('/api/workbench/agent',{method:'POST',token,timeoutMs:40000,body:JSON.stringify({role,turns})});

export function fetchRecruiterCareerProfile(token: string, applicationId: string, signal: AbortSignal) {
  return requestJSON<{ profile: SharedCareerProfile | null }>('/api/recruiter/candidates/' + encodeURIComponent(applicationId) + '/career-profile', { token, signal });
}

export const cancelPendingRegistration = (token: string) => requestJSON<{ok:boolean}>('/api/auth/verification/cancel', {method:'POST',token,timeoutMs:20000});

export const createGooglePassword = (token: string, password: string) => requestJSON<{ok:boolean}>('/api/auth/password/create', {method:'POST',token,body:JSON.stringify({password}),timeoutMs:20000});

export async function fetchRecruiterSharedFile(token: string, applicationId: string, kind:'photo'|'resume'|'cover', signal:AbortSignal):Promise<Blob> {
  if (VISUAL_PREVIEW) throw new ApiError(503,'preview_only','Preview files are not uploaded.');
  const res=await fetch(API_BASE+'/api/recruiter/candidates/'+encodeURIComponent(applicationId)+'/files/'+kind,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])});
  if(!res.ok)throw new ApiError(res.status,'file_unavailable','This file is not shared or is unavailable.');
  const blob=await res.blob();
  if(kind==='photo'?!['image/png','image/jpeg'].includes(blob.type):blob.type!=='application/pdf')throw new ApiError(415,'file_type','Unexpected file format.');
  return blob;
}

// Coalesce duplicate avatar loads within the active recruiter session. Only
// missing-photo results are retained, briefly; shared image blobs are not cached.
let avatarSessionToken = '';
const pendingAvatars = new Map<string, Promise<Blob | null>>();
const unavailableAvatars = new Map<string, number>();
const AVATAR_MISSING_TTL_MS = 60_000;

export function fetchRecruiterAvatar(token: string, applicationId: string): Promise<Blob | null> {
  if (avatarSessionToken !== token) {
    avatarSessionToken = token;
    pendingAvatars.clear();
    unavailableAvatars.clear();
  }
  const now = Date.now();
  for (const [id, expires] of unavailableAvatars) {
    if (expires <= now) unavailableAvatars.delete(id);
  }
  if (unavailableAvatars.has(applicationId)) return Promise.resolve(null);
  const pending = pendingAvatars.get(applicationId);
  if (pending) return pending;

  const controller = new AbortController();
  const rememberUnavailable = () => {
    if (avatarSessionToken === token) {
      unavailableAvatars.set(applicationId, Date.now() + AVATAR_MISSING_TTL_MS);
    }
    return null;
  };
  const request: Promise<Blob | null> = fetchRecruiterCareerProfile(token, applicationId, controller.signal)
    .then(({ profile }) => profile?.photo
      ? fetchRecruiterSharedFile(token, applicationId, 'photo', controller.signal)
      : rememberUnavailable())
    .catch(error => {
      // The photo can be removed or sharing withdrawn after the metadata check.
      if (error instanceof ApiError && (error.status === 404 || error.status === 403)) {
        return rememberUnavailable();
      }
      throw error;
    })
    .finally(() => {
      if (pendingAvatars.get(applicationId) === request) pendingAvatars.delete(applicationId);
    });
  pendingAvatars.set(applicationId, request);
  return request;
}

export interface JobActivity {saved:string[];recent:string[]}
export const fetchJobActivity=(token:string,signal:AbortSignal)=>requestJSON<JobActivity>('/api/candidate/job-activity',{token,signal});
export const updateJobActivity=(token:string,id:string,patch:{saved?:boolean;viewed?:boolean})=>requestJSON<JobActivity>('/api/candidate/job-activity/'+encodeURIComponent(id),{method:'PUT',token,body:JSON.stringify(patch)});

export interface JobCompanyProfile { name:string;company:import('../types/profile').CompanyDetails;hasLogo:boolean }
export const fetchJobCompany=(token:string,id:string,signal:AbortSignal)=>requestJSON<JobCompanyProfile>('/api/candidate/jobs/'+encodeURIComponent(id)+'/company',{token,signal});
export async function fetchJobCompanyLogo(token:string,id:string,signal:AbortSignal):Promise<Blob>{
 const res=await fetch(API_BASE+'/api/candidate/jobs/'+encodeURIComponent(id)+'/company/logo',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])});
 if(!res.ok)throw new ApiError(res.status,'logo_unavailable','Company logo unavailable.');
 const blob=await res.blob();
 if(!['image/png','image/jpeg'].includes(blob.type))throw new ApiError(415,'file_type','Unexpected logo format.');
 return blob;
}

export type InterviewControlStatus={id:string;status:'in_progress'|'paused'|'terminated'|'completed';round:number;startedAt:string;terminatedAt?:string};
export const fetchInterviewControlStatus=(token:string,id:string,signal:AbortSignal)=>requestJSON<{interview:InterviewSession}>('/api/interviews/'+encodeURIComponent(id),{token,signal});
export const fetchRecruiterSessionControl=(token:string,id:string,signal:AbortSignal)=>requestJSON<{session:InterviewControlStatus|null}>('/api/recruiter/candidates/'+encodeURIComponent(id)+'/session',{token,signal});
export const controlRecruiterSession=(token:string,id:string,sessionId:string,action:'pause'|'resume'|'terminate')=>requestJSON<{session:InterviewControlStatus}>('/api/recruiter/candidates/'+encodeURIComponent(id)+'/session',{token,method:'PUT',body:JSON.stringify({sessionId,action})});

export const uploadJobImage=(token:string,id:string,slot:number,file:File)=>{const body=new FormData();body.append('file',file);return requestJSON<{images:JobImage[]}>('/api/recruiter/jobs/'+encodeURIComponent(id)+'/images/'+slot,{method:'PUT',token,body,timeoutMs:30000});};
export const deleteJobImage=(token:string,id:string,slot:number)=>requestJSON<{images:JobImage[]}>('/api/recruiter/jobs/'+encodeURIComponent(id)+'/images/'+slot,{method:'DELETE',token});
export async function fetchJobImage(token:string,id:string,slot:number,signal:AbortSignal):Promise<Blob>{if(VISUAL_PREVIEW)throw new ApiError(503,'preview_only','Preview images are not uploaded.');const res=await fetch(API_BASE+'/api/jobs/'+encodeURIComponent(id)+'/images/'+slot,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])});if(!res.ok)throw new ApiError(res.status,'image_unavailable','Job image unavailable.');const blob=await res.blob();if(!['image/png','image/jpeg','image/webp'].includes(blob.type))throw new ApiError(415,'file_type','Unexpected image format.');return blob;}

export const fetchNotificationRead=(token:string,signal:AbortSignal)=>requestJSON<{read:string[]}>('/api/notifications/read',{token,signal});
export const markNotificationRead=(token:string,ids:string[])=>requestJSON<{read:string[]}>('/api/notifications/read',{token,method:'PUT',body:JSON.stringify({ids})});

export const startGitHubLink=(token:string)=>requestJSON<{configured:boolean;authUrl?:string}>('/api/auth/github/link',{method:'POST',token,timeoutMs:15000});
export const completeGitHubLink=(token:string,code:string,state:string)=>requestJSON<{linked:boolean;user:AuthUser}>('/api/auth/github/callback',{method:'POST',token,body:JSON.stringify({code,state}),timeoutMs:30000});

export const startGoogleLink=(token:string)=>requestJSON<{configured:boolean;authUrl?:string}>('/api/auth/google/link',{method:'POST',token,timeoutMs:15000});
export const completeGoogleLink=(token:string,code:string,state:string)=>requestJSON<{linked:boolean;user:AuthUser}>('/api/auth/google/callback',{method:'POST',token,body:JSON.stringify({code,state}),timeoutMs:30000});

export function interviewSpeech(token:string,id:string,turn:number,signal:AbortSignal,audioB64?:string){
 const operation=audioB64?'transcribe':'speak';
 return requestJSON<{audio_b64:string;text:string}>('/api/interviews/'+encodeURIComponent(id)+'/speech/'+operation,{
  token,method:'POST',signal,timeoutMs:11000,body:JSON.stringify({turn,audioB64})
 });
}
