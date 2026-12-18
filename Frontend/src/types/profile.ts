import type { UserRole } from './domain';

export type GradeUnit = 'percentage' | 'cgpa10' | 'cgpa4';
export interface AcademicResult { value: number | null; unit: GradeUnit; hidden?: boolean }
export interface SemesterResult extends AcademicResult { semester: number }
export type DegreeStatus = 'not_started' | 'pursuing' | 'completed';
export interface DegreeRecord {
  id: string; institution: string; name: string; status: DegreeStatus;
  totalSemesters: number; completedSemesters: number;
  overall: AcademicResult; semesters: SemesterResult[];
}
export const newDegree = (id:string):DegreeRecord => ({id, institution:'', name:'', status:'not_started', totalSemesters:4, completedSemesters:0, overall:{value:null,unit:'cgpa10'},semesters:[]});
export interface WorkExperience {
  id: string;
  title: string;
  company: string;
  startMonth: string;
  endMonth: string;
  description: string;
}
export interface Certification {
  id: string;
  name: string;
  issuer: string;
  issuedMonth: string;
  url: string;
}
export type CustomSectionIcon = 'file'|'briefcase'|'award'|'book'|'code'|'heart'|'star'|'globe'|'graduation';
export interface CustomProfileEntry { id:string; title:string; description:string }
export interface CustomProfileSection { id:string; title:string; icon:CustomSectionIcon; private?:boolean; entries:CustomProfileEntry[] }
export interface SharedEducationRecord { id:string; title:string; institution?:string; status?:string; result?:AcademicResult }
export interface CareerProfile {
  customSections?:CustomProfileSection[];
  headline?: string;
  about?: string;
  location?: string;
  experience?: WorkExperience[];
  certifications?: Certification[];
}
export interface ProfileLink { label: string; url: string }
export interface SharedCareerProfile extends CareerProfile {
  cover?:ProfileFile;
  education?:SharedEducationRecord[];
  photo?: ProfileFile;
  resume?: ProfileFile;
  links?: Record<string,string>;
  customLinks?: ProfileLink[];
  college?: string;
  degree?: string;
}
export interface CandidateDetails extends CareerProfile {
  shareCareerProfile?: boolean;
  shareLinks?: boolean;
  shareDocuments?: boolean;
  links?: Record<string,string>;
  customLinks?: ProfileLink[];
  school: string; higherSecondarySchool: string; college: string; degree: string;
  dateOfBirth: string; address: string;
  grade10: AcademicResult; grade12: AcademicResult; graduation: AcademicResult;
  semesters: SemesterResult[];
  undergraduateStatus?: DegreeStatus; undergraduateTotalSemesters?: number; undergraduateCompletedSemesters?: number; postgraduate?: DegreeRecord; additionalDegrees?: DegreeRecord[];
}
export interface ProfileFile {
  name: string; contentType: string; size: number; updatedAt: string;
}
export type ProfileFileKind = 'logo' | 'resume' | 'photo' | 'cover';
export interface CompanyDetails { industry:string; location:string; address?:string; website:string; links?:Record<string,string>; customLinks?:ProfileLink[]; size:string; description:string }
export const emptyCompany=():CompanyDetails=>({industry:'',location:'',website:'',size:'',description:''});
export interface ResumeDocument {
  summary?: string;
  skills?: string[];
  experience?: Record<string, unknown>[];
  education?: Record<string, unknown>[];
  raw?: Record<string, unknown>;
  updatedAt?: string;
}
export interface AccountProfile {
  role: UserRole; completed: boolean; candidate?: CandidateDetails; company?:CompanyDetails;
  logo?: ProfileFile; resume?: ProfileFile; photo?: ProfileFile; cover?: ProfileFile; resumeJsonFile?: ProfileFile; resumeJson?: ResumeDocument; updatedAt?: string;
}
export const emptyResult = (unit: GradeUnit = 'percentage'): AcademicResult => ({ value: null, unit });
export const emptyCandidate = (): CandidateDetails => ({
  school: '', higherSecondarySchool: '', college: '', degree: '', dateOfBirth: '', address: '',
  grade10: emptyResult(), grade12: emptyResult(), graduation: emptyResult('cgpa10'), semesters: [],
});
export const emptyProfile = (role: UserRole): AccountProfile => ({
  role, completed: false, ...(role === 'candidate' ? { candidate: emptyCandidate() } : {}),
});
export const gradeLimit = (unit: GradeUnit) => unit === 'cgpa4' ? 4 : unit === 'cgpa10' ? 10 : 100;
export const formatResult = (r: AcademicResult) => r.value === null ? 'Not entered' :
  r.unit === 'percentage' ? r.value + '%' : r.value + ' / ' + gradeLimit(r.unit);
export const formatBytes = (bytes: number) => bytes >= 1024 * 1024 ? (bytes / 1024 / 1024).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
