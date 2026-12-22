// Centralized theme-adaptive illustration mapping (light-mode paper art + dark-mode cutouts).
import signupCandidate from './editorial/signup-candidate.webp';
import signupHiring from './editorial/signup-hiring.webp';
import loginCandidate from './editorial/login-candidate.webp';
import browseJobsBanner from './editorial/browse-jobs-banner.webp';
import applicationReview from './editorial/application-review-editorial.webp';
import aboutInterviewManagement from './editorial/about-interview-management.webp';
import aboutJobManagement from './editorial/about-job-management.webp';
import aboutCandidateTracking from './editorial/about-candidate-tracking.webp';
import scorecardEditorial from './editorial/scorecard-editorial.webp';
import aboutReporting from './editorial/about-reporting.webp';
import stepProgress from './editorial/step-progress.webp';
import stepProfile from './editorial/step-profile.webp';
import contactEditorial from './editorial/contact-editorial.webp';
import companyHrBanner from './editorial/company-hr-banner.webp';
import stepPublish from './editorial/step-publish.webp';
import interviewAudit from './editorial/interview-audit-editorial.webp';
import contactSupport from './editorial/contact-support.webp';
import howHiringTeam from './editorial/how-hiring-team.webp';
import ctaSeeker from './editorial/cta-seeker.webp';

import darkSignupCandidate from './editorial/dark-cutouts/signup-candidate.webp';
import darkSignupHiring from './editorial/dark-cutouts/signup-hiring.webp';
import darkLoginCandidate from './editorial/dark-cutouts/login-candidate.webp';
import darkBrowseJobsBanner from './editorial/dark-cutouts/browse-jobs-banner.webp';
import darkApplicationReview from './editorial/dark-cutouts/application-review-editorial.webp';
import darkAboutInterviewManagement from './editorial/dark-cutouts/about-interview-management.webp';
import darkAboutJobManagement from './editorial/dark-cutouts/about-job-management.webp';
import darkAboutCandidateTracking from './editorial/dark-cutouts/about-candidate-tracking.webp';
import darkScorecardEditorial from './editorial/dark-cutouts/scorecard-editorial.webp';
import darkAboutReporting from './editorial/dark-cutouts/about-reporting.webp';
import darkStepProgress from './editorial/dark-cutouts/step-progress.webp';
import darkStepProfile from './editorial/dark-cutouts/step-profile.webp';
import darkContactEditorial from './editorial/dark-cutouts/contact-editorial.webp';
import darkCompanyHrBanner from './editorial/dark-cutouts/company-hr-banner.webp';
import darkStepPublish from './editorial/dark-cutouts/step-publish.webp';
import darkInterviewAudit from './editorial/dark-cutouts/interview-audit-editorial.webp';
import darkContactSupport from './editorial/dark-cutouts/contact-support.webp';
import darkHowHiringTeam from './editorial/dark-cutouts/how-hiring-team.webp';
import darkCtaSeeker from './editorial/dark-cutouts/cta-seeker.webp';

const DARK_CUTOUT_BY_SRC: Record<string, string> = {
  [signupCandidate]: darkSignupCandidate,
  [signupHiring]: darkSignupHiring,
  [loginCandidate]: darkLoginCandidate,
  [browseJobsBanner]: darkBrowseJobsBanner,
  [applicationReview]: darkApplicationReview,
  [aboutInterviewManagement]: darkAboutInterviewManagement,
  [aboutJobManagement]: darkAboutJobManagement,
  [aboutCandidateTracking]: darkAboutCandidateTracking,
  [scorecardEditorial]: darkScorecardEditorial,
  [aboutReporting]: darkAboutReporting,
  [stepProgress]: darkStepProgress,
  [stepProfile]: darkStepProfile,
  [contactEditorial]: darkContactEditorial,
  [companyHrBanner]: darkCompanyHrBanner,
  [stepPublish]: darkStepPublish,
  [interviewAudit]: darkInterviewAudit,
  [contactSupport]: darkContactSupport,
  [howHiringTeam]: darkHowHiringTeam,
  [ctaSeeker]: darkCtaSeeker,
};

export function getAdaptiveArtPair(src: string): { light: string; dark: string; hasDark: boolean } {
  const dark = DARK_CUTOUT_BY_SRC[src];
  return { light: src, dark: dark || src, hasDark: Boolean(dark) };
}
