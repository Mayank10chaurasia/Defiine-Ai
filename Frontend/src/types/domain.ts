export interface CompetencyScores {
  technical: number;
  communication: number;
  problemSolving: number;
  roleAlignment: number;
}

export type ResponseMode = 'tts' | 'voice' | 'edited-tts';

export interface TranscriptTurn {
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
  | 'AI Interviewed'
  | 'Shortlisted'
  | 'Advanced'
  | 'Rejected';

export interface CandidateRecord {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleTitle: string;
  appliedAt: string;
  interviewedAt?: string;
  status: CandidateStatus;
  overallScore: number;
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

export interface InterviewTemplate {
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

export interface CompanyProfile {
  companyName: string;
  companySize: string;
  hasGst: boolean;
  gstNumber?: string;
  companyEmail: string;
  contactNumber: string;
  addressLine1: string;
  addressLine2?: string;
  address?: string;
  country: string;
  officialWebsite: string;
  companyLogo: string;
  industryType: string;
  foundedYear: string;
  linkedinProfile: string;
  companyDescription: string;
  completedAt?: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  roles?: UserRole[];
  company?: string;
  companyProfile?: CompanyProfile;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface InterviewSession {
  id: string;
  userId?: string;
  candidateName: string;
  candidateEmail: string;
  roleId: string;
  roleTitle: string;
  status: 'in_progress' | 'completed';
  currentQuestionIndex: number;
  hasFollowedUpCurrent: boolean;
  activeFollowUp: { prompt: string; reason: string } | null;
  turns: TranscriptTurn[];
  candidateRecordId?: string;
  startedAt: string;
  completedAt?: string;
}

export type BackendStatus = 'checking' | 'connected' | 'offline';

