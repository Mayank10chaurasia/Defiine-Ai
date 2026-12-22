import { Link } from 'react-router-dom';
import { editorialAssets } from '../assets/editorialAssets';
import { WideEditorialHero } from '../components/marketing/WideEditorialHero';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { SectionContainer } from '../components/layout/BrandPrimitives';
import { WorkspacePreviewSection } from '../components/marketing/WorkspacePreviewSection';
import { NextMoveSection } from '../components/marketing/NextMoveSection';

const PLATFORM_CARDS = [
  {
    title: 'Job management',
    description:
      'Create vacancies, organize roles by department, and manage draft, open and closed listings.',
    image: editorialAssets.aboutJobManagement,
  },
  {
    title: 'Resume screening',
    description:
      'Review resume match scores, relevant experience, skills and gaps alongside the original application.',
    image: editorialAssets.aboutResumeScreening,
  },
  {
    title: 'Candidate tracking',
    description:
      'Keep applications and shortlists organized in a single hiring workspace.',
    image: editorialAssets.aboutCandidateTracking,
  },
  {
    title: 'Interview management',
    description:
      'Manage interview invitations, review completed interviews and keep track of candidate progress.',
    image: editorialAssets.aboutInterviewManagement,
  },
  {
    title: 'Structured AI interviews',
    description:
      'Give candidates a structured conversation and review the resulting transcript and evaluation.',
    image: editorialAssets.aboutAiInterview,
  },
  {
    title: 'Recruitment reporting',
    description:
      'Understand applications, interviews and skill demand with straightforward visualization.',
    image: editorialAssets.aboutReporting,
  },
];

export function FeaturesPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />
      <main className="flex-1 marketing-layout">
        <WideEditorialHero scene="features" image={editorialAssets.interviewAuditEditorial} alt="Hand-drawn illustration of a recruitment evaluation sheet and pencil">
          <div className="space-y-5">
            <p className="login-eyebrow">Features</p>
            <h1 className="font-display text-4xl font-bold tracking-tight text-[#281a1c] sm:text-5xl lg:text-6xl">Every part of hiring, connected.</h1>
            <p className="text-lg leading-relaxed text-[#514042]">From the first application to the final decision, bring jobs, candidates and structured interviews together in a single workspace.</p>
            <div className="pt-2">
              <a href="#platform" className="hero-cta hero-cta-primary px-6">Explore the features</a>
            </div>
          </div>
        </WideEditorialHero>

        <div id="platform" className="band-white">
          <SectionContainer className="py-16 sm:py-24 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="font-sans text-xs sm:text-[13px] font-bold uppercase tracking-[0.1em] text-[#aa2630]">
                What We Do / The Platform
              </p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#281a1c] sm:text-4xl">
                One connected recruitment process.
              </h2>
              <p className="text-base text-[#514042]">
                A practical workspace for hiring teams and job seekers — from a
                first application through interviews and reporting.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {PLATFORM_CARDS.map((card) => (
                <div
                  key={card.title}
                  className="surface-card editorial-hover-card overflow-hidden rounded-3xl flex flex-col"
                >
                  <div className="editorial-card-panel">
                    <img src={card.image} alt={card.title} className="editorial-art editorial-card-art" loading="lazy" />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-6 space-y-4">
                    <div className="space-y-2">
                      <h3 className="font-display text-xl font-bold text-[#281a1c]">
                        {card.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-[#514042]">
                        {card.description}
                      </p>
                    </div>
                    <Link
                      to="/how-it-works"
                      className="action-underline text-sm font-semibold text-[#aa2630] hover:text-[#281a1c] transition-colors"
                    >
                      Learn more
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </SectionContainer>
        </div>

        <div className="band-mist">
          <WorkspacePreviewSection />
        </div>
        <NextMoveSection tone="white" />
      </main>
      <Footer />
    </div>
  );
}

export default FeaturesPage;
