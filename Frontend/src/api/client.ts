import type {
  AuthResponse,
  AuthUser,
  CandidateRecord,
  CandidateStatus,
  InterviewQuestion,
  InterviewSession,
  InterviewTemplate,
  RequisitionSummary,
  ResponseMode,
  TranscriptTurn,
  UserRole,
  VoiceSettings,
} from '../types/domain';
import type { FinalInterviewEvaluation, TurnEvaluation } from '../utils/adaptiveEngine';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';
const DEFAULT_TIMEOUT_MS = 5000;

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
  const { token, timeoutMs = DEFAULT_TIMEOUT_MS, headers, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const reqHeaders = new Headers(headers);
  if (!reqHeaders.has('Content-Type') && rest.body !== undefined) {
    reqHeaders.set('Content-Type', 'application/json');
  }
  if (token) {
    reqHeaders.set('Authorization', `Bearer ${token}`);
  }

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...rest,
      headers: reqHeaders,
      signal: controller.signal,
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
    body: JSON.stringify(payload),
  });
}

export async function loginUser(payload: {
  email: string;
  password: string;
  role?: UserRole;
}): Promise<AuthResponse> {
  return requestJSON('/api/auth/login', {
    method: 'POST',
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
  role: UserRole
): Promise<{ configured: boolean; authUrl?: string }> {
  return requestJSON(`/api/auth/google/start?role=${encodeURIComponent(role)}`);
}

export async function completeGoogleOAuthRequest(payload: {
  code: string;
  state: string;
}): Promise<AuthResponse> {
  return requestJSON('/api/auth/google/callback', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function startGitHubOAuth(
  role: UserRole
): Promise<{ configured: boolean; authUrl?: string }> {
  return requestJSON(`/api/auth/github/start?role=${encodeURIComponent(role)}`);
}

export async function completeGitHubOAuthRequest(payload: {
  code: string;
  state: string;
}): Promise<AuthResponse> {
  return requestJSON('/api/auth/github/callback', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function logoutUser(token: string): Promise<{ ok: boolean }> {
  return requestJSON('/api/auth/logout', {
    method: 'POST',
    token,
  });
}

export async function updateCompanyProfile(
  token: string,
  payload: import('../types/domain').CompanyProfile
): Promise<{ user: AuthUser }> {
  return requestJSON('/api/auth/company-profile', {
    method: 'PUT',
    token,
    body: JSON.stringify(payload),
  });
}

export async function fetchCurrentUser(token: string): Promise<{ user: AuthUser }> {
  return requestJSON('/api/auth/me', { token });
}

export async function fetchTemplates(): Promise<{ templates: InterviewTemplate[] }> {
  return requestJSON('/api/templates');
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
    method: 'POST',
    body: JSON.stringify(payload),
    token,
  });
}

export async function submitInterviewTurn(
  interviewId: string,
  payload: { answer: string; responseMode: ResponseMode; durationSeconds: number },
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
): Promise<{ candidate: CandidateRecord }> {
  return requestJSON(`/api/recruiter/candidates/${encodeURIComponent(candidateId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
    token,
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
