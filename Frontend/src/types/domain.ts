export interface CompetencyScores {
  technical: number;
  communication: number;
  problemSolving: number;
  roleAlignment: number;
}

export type ResponseMode = 'tts' | 'voice' | 'edited-tts';

export interface TranscriptTurn {
  ungraded?: boolean;
  observations?: string[];
  id: string;
  questionIndex: number;
  question: string;
  isFollowUp: boolean;
  followUpReason?: string;
  candidateAnswer: string;
  responseMode: ResponseMode;
  durationSeconds: number;
  turnScore: number;
  rubricSignal: string;
  timestamp: string;
}

export type CandidateStatus =
  | 'New'
  | 'Screening passed'
  | 'Hired'
  | 'AI Interviewed'
  | 'Shortlisted'
  | 'Advanced'
  | 'Rejected';

export interface InterviewSchedule { startsAt: string; durationMinutes: number }

export interface InterviewRoundResult {round:number;schedule?:InterviewSchedule;completedAt:string;overallScore:number;scores:CompetencyScores;summary?:string;strengths?:string[];improvements?:string[];integrityNote?:string;transcript?:TranscriptTurn[]}

export interface ApplicationEvent { round?:number; kind:'applied'|'scheduled'|'rescheduled'|'completed'|'status'|'terminated'; at:string; status?:CandidateStatus; startsAt?:string }

export interface CandidateRecord {
  interviewTerminatedAt?:string;
  interviewRound?:number;
  previousRounds?:InterviewRoundResult[];
  events?: ApplicationEvent[];
  applicantId?: string;
  hiringOwnerId?: string;
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleTitle: string;
  appliedAt: string;
  interviewedAt?: string;
  interviewSchedule?: InterviewSchedule;
  status: CandidateStatus;
  overallScore: number;
  atsScore?: number;
  atsDecision?: string;
  atsMatchedSkills?: string[];
  atsMissingSkills?: string[];
  atsRecommendations?: string[];
  atsScreenedAt?: string;
  scores: CompetencyScores;
  summary: string;
  strengths: string[];
  improvements: string[];
  integrityNote: string;
  recruiterNotes: string;
  transcript: TranscriptTurn[];
  isNewSubmission?: boolean;
}

export interface InterviewQuestion {
  id: string;
  prompt: string;
  competency: keyof CompetencyScores;
  expectedSignals: string[];
  timeLimitSec: number;
}

export type FollowUpDepth = 'Standard' | 'Deep Technical';

export interface JobImage { slot:number;id:string;name:string;contentType:string;size:number;updatedAt:string }

export interface InterviewTemplate {
  draft?:boolean;
  images?:JobImage[];
  id: string;
  roleTitle: string;
  department: string;
  seniority: string;
  location: string;
  employmentType?: string;
  workMode?: string;
  experienceRequired?: string;
  salaryCurrency?: string;
  salaryMin?: number;
  salaryMax?: number;
  requiredSkills?: string[];
  preferredSkills?: string[];
  education?: string;
  description?: string;
  responsibilities?: string[];
  requirements?: string[];
  applicationDeadline?: string;
  postingStartDate?: string;
  internshipStartDate?: string;
  internshipDurationWeeks?: number;
  closed?: boolean;
  historyHidden?: boolean;
  jobLink?: string;
  followUpDepth: FollowUpDepth;
  openPositions: number;
  questions: InterviewQuestion[];
}

export interface VoiceSettings {
  aiVoiceName: string;
  candidateVoiceName: string;
  rate: number;
  autoSpeakQuestions: boolean;
  speakCandidateOnSubmit: boolean;
}

export interface RequisitionSummary {
  templateId: string;
  roleTitle: string;
  department: string;
  seniority: string;
  location: string;
  openPositions: number;
  totalCandidates: number;
  interviewedCount: number;
  shortlistedCount: number;
  advancedCount: number;
  avgScore: number;
}

export type CompetitorCategory =
  | 'Voice & Video AI'
  | 'Technical Vetting'
  | 'Chat & High-Volume'
  | 'Enterprise Compliance';

export interface CompetitorProfile {
  id: string;
  name: string;
  category: CompetitorCategory;
  tagline: string;
  interactionMode: string;
  candidateTtsSupport: 'Native' | 'Limited' | 'None';
  adaptiveFollowUps: boolean;
  explainableRubricOnly: boolean;
  pricingModel: string;
  pricingSummary: string;
  targetSegment: string;
  keyStrength: string;
  keyGapVsDefine: string;
  sourceUrl: string;
}

export interface PlatformState {
  version: number;
  templates: InterviewTemplate[];
  candidates: CandidateRecord[];
  voiceSettings: VoiceSettings;
}

export type UserRole = 'candidate' | 'recruiter';

export interface AuthUser {
  githubConnected?:boolean;
  googleConnected?:boolean;
  id: string;
  name: string;
  email: string;
  role: UserRole;
  company?: string;
  authProvider?: string;
  hasPassword?: boolean;
  verificationPending?: boolean;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface InterviewSession {
  round?:number;
  applicationId?:string;
  readyToComplete?:boolean;
  id: string;
  userId?: string;
  candidateName: string;
  candidateEmail: string;
  roleId: string;
  roleTitle: string;
  status: 'in_progress' | 'paused' | 'terminated' | 'completed';
  currentQuestionIndex: number;
  hasFollowedUpCurrent: boolean;
  activeFollowUp: { prompt: string; reason: string } | null;
  turns: TranscriptTurn[];
  candidateRecordId?: string;
  startedAt: string;
  completedAt?: string;
}

export type BackendStatus = 'checking' | 'connected' | 'offline';

