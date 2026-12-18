import type { ReactNode } from 'react';
import companyArt from '../../assets/editorial/company-hr-banner.webp';
import hiringArt from '../../assets/editorial/step-publish.webp';
import './workspace-overview.css';
import { editorialAssets } from '../../assets/editorialAssets';
import profileArt from '../../assets/editorial/step-profile.webp';
import updatesArt from '../../assets/editorial/step-progress.webp';
import supportArt from '../../assets/editorial/contact-support.webp';
import reviewArt from '../../assets/editorial/application-review-editorial.webp';
const art: Record<string, string> = {
  applied: reviewArt, upcoming: editorialAssets.aboutInterviewManagement,
  history: editorialAssets.interviewAuditEditorial, profile: profileArt,
  notifications: updatesArt, settings: editorialAssets.loginCandidate, support: supportArt,
  candidates: editorialAssets.aboutCandidateTracking, shortlisted: editorialAssets.scorecardEditorial,
  interviews: editorialAssets.aboutInterviewManagement, reports: editorialAssets.aboutReporting,
  insights: editorialAssets.howHiringTeam, jobs: hiringArt,
};

export type WorkspaceOverviewCard = {
  id: string;
  title: string;
  detail: string;
  action: string;
  metric?: string | number;
  image?: string;
  icon?: ReactNode;
  overview?: string;
  onOpen: () => void;
};

export function WorkspaceOverview({ featured, destinations }: { featured: WorkspaceOverviewCard[]; destinations: WorkspaceOverviewCard[] }) {
  const recruiter = featured.some(card => card.id === 'jobs');
  const imageFor = (card: WorkspaceOverviewCard) => card.image || (recruiter && card.id === 'profile' ? companyArt : art[card.id]);
  return <div className="workspace-overview">
    <div className="overview-featured" aria-label="Workspace highlights">
      {featured.map(card => <article key={card.id} className="overview-summary" data-card={card.id} data-illustrated={Boolean(imageFor(card))}>
        {imageFor(card) && <div className="overview-art editorial-card-panel"><img className="editorial-art editorial-card-art" src={imageFor(card)} alt="" width={360} height={240} decoding="async"/></div>}
        <div className="overview-summary-copy">
          <h2>{card.title}</h2>
          {card.metric !== undefined && <strong className="overview-metric">{card.metric}</strong>}
          <p>{card.detail}</p>
          {card.overview && <small className="overview-context">{card.overview}</small>}
          <button type="button" className="hero-cta hero-cta-primary" onClick={card.onOpen}>{card.action}</button>
        </div>
      </article>)}
    </div>
    <section className="overview-destinations" aria-labelledby="workspace-sections-title">
      <h2 id="workspace-sections-title">Workspace sections</h2>
      <div>
        {destinations.map(card => <article key={card.id} className="overview-destination" data-card={card.id}>
          {imageFor(card) && <div className="overview-art editorial-card-panel"><img className="editorial-art editorial-card-art" src={imageFor(card)} alt="" width={360} height={240} loading="lazy" decoding="async"/></div>}
          <div className="overview-destination-copy">
            <div className="overview-destination-title">{card.icon}<h3>{card.title}</h3></div>
            <p>{card.detail}</p>
            {card.overview && <small className="overview-context">{card.overview}</small>}
            <button type="button" className="hero-cta hero-cta-secondary" onClick={card.onOpen}>{card.action}</button>
          </div>
        </article>)}
      </div>
    </section>
  </div>;
}
