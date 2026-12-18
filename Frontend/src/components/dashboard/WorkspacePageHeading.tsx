import type { ReactNode } from 'react';
import { editorialAssets } from '../../assets/editorialAssets';
import applicationArt from '../../assets/editorial/application-review-editorial.webp';
import notificationArt from '../../assets/editorial/step-progress.webp';
import settingsArt from '../../assets/editorial/step-profile.webp';
import './workspace-page-heading.css';

const illustrations = {
  dashboard: editorialAssets.loginCandidate,
  browse: editorialAssets.howJobSeeker,
  applications: applicationArt,
  interviews: editorialAssets.aboutInterviewManagement,
  jobs: editorialAssets.aboutJobManagement,
  candidates: editorialAssets.aboutCandidateTracking,
  pipeline: editorialAssets.scorecardEditorial,
  reports: editorialAssets.aboutReporting,
  notifications: notificationArt,
  settings: settingsArt,
  support: editorialAssets.contactEditorial,
} as const;

export function WorkspacePageHeading({ section, title, description, children }: {
  section: keyof typeof illustrations;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return <header className="workspace-editorial-heading" data-section={section}>
    <div className="workspace-editorial-banner">
      <div className="workspace-editorial-copy"><h1>{title}</h1><p>{description}</p></div>
      <div className="workspace-editorial-art"><img src={illustrations[section]} alt="" decoding="async" /></div>
    </div>
    {children && <div className="workspace-editorial-actions">{children}</div>}
  </header>;
}
