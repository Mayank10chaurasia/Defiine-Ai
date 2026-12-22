import { WideEditorialHero } from '../components/marketing/WideEditorialHero';
import { editorialAssets } from '../assets/editorialAssets';
import { Link } from 'react-router-dom';
import approachContext from '../assets/editorial/approach-context.webp';
import approachPeople from '../assets/editorial/approach-people.webp';
import approachJudgment from '../assets/editorial/approach-judgment.webp';
import platformArt from '../assets/editorial/platform-invitation.webp';
import ctaHiring from '../assets/editorial/cta-hiring.webp';
import ctaSeeker from '../assets/editorial/cta-seeker.webp';
import { APPROACH_PILLARS } from '../data/marketingContent';
import { Footer } from '../components/layout/Footer';
import { Navbar } from '../components/layout/Navbar';
import {
  GradientButton,
  SectionContainer,
} from '../components/layout/BrandPrimitives';

const APPROACH_ART = [approachPeople, approachContext, approachJudgment] as const;

export function AboutPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />
      <main className="flex-1 marketing-layout">
        <WideEditorialHero
          scene="about"
          image={editorialAssets.aboutHero}
          alt="Three colleagues discussing ideas around a table"
        >
          <div className="space-y-5">
                <p className="font-sans text-xs sm:text-[13px] font-bold uppercase tracking-[0.1em] text-[#aa2630]">
                  About us
                </p>
                <h1 className="font-display text-4xl font-bold tracking-tight text-[#281a1c] sm:text-5xl lg:text-6xl">
                  Better connections. Better hiring.
                </h1>
                <p className="text-lg leading-relaxed text-[#514042]">
                  Define.ai is a recruitment workspace built around a simple idea:
                  give people the right context to make informed decisions.
                </p>
                <div className="pt-2">
                  <Link to="/features">
                    <GradientButton variant="primary" size="lg">
                      Explore the platform
                    </GradientButton>
                  </Link>
                </div>
          </div>
        </WideEditorialHero>

        <div id="approach" className="band-white">
          <SectionContainer className="py-16 sm:py-24">
            <div className="approach-layout">
              <div className="approach-heading">
                <p className="text-xs sm:text-[13px] font-bold uppercase tracking-[0.1em] text-[var(--accent-crimson-cta)]">
                  Our Approach
                </p>
                <h2>Intelligence with purpose.</h2>
              </div>
              <ul className="approach-principles" aria-label="Our approach">
                {APPROACH_PILLARS.map((item, index) => (
                  <li key={item.title} className="approach-principle">
                    <div className="approach-art illustration-paper">
                      <img src={APPROACH_ART[index]} alt="" loading="lazy" decoding="async" />
                    </div>
                    <div className="approach-copy">
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </SectionContainer>
        </div>

        <div id="platform" className="band-mist">
          <SectionContainer className="py-14 sm:py-16">
            <div className="about-platform-link">
              <div className="about-platform-copy">
                <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#aa2630]">What we do / The platform</p>
                <h2>One connected recruitment process.</h2>
                <p>A practical workspace for hiring teams and job seekers — from a first application through interviews and reporting.</p>
                <ul className="platform-capabilities"><li>Jobs &amp; applications</li><li>Interviews</li><li>Candidate progress</li></ul>
                <Link to="/features" className="hero-cta hero-cta-primary">Explore features</Link>
              </div>
              <div className="about-platform-art illustration-paper">
                <img src={platformArt} alt="Hiring colleagues planning the recruitment workflow together" loading="lazy" decoding="async" />
              </div>
            </div>
          </SectionContainer>
        </div>

        <div className="about-cta-band">
          <SectionContainer className="py-14 sm:py-16">
            <div className="about-cta-layout">
              <div className="about-cta-intro">
                <h2>Make your next move.</h2>
                <p>Find the right people. Find the right opportunity. Take the next step with clarity.</p>
              </div>
              <div className="about-cta-actions">
                <div className="about-cta-choice">
                  <div className="illustration-paper"><img src={ctaHiring} alt="" loading="lazy" /></div>
                  <div className="about-cta-choice-copy"><h3>Build your team.</h3><p>Discover talent and manage your recruitment.</p><Link to="/signup?role=company" className="hero-cta hero-cta-primary">Start hiring</Link></div>
                </div>
                <div className="about-cta-choice">
                  <div className="illustration-paper"><img src={ctaSeeker} alt="" loading="lazy" /></div>
                  <div className="about-cta-choice-copy"><h3>Find your opportunity.</h3><p>Explore open roles and follow your applications.</p><Link to="/signup?role=candidate" className="hero-cta hero-cta-secondary">Find a job</Link></div>
                </div>
              </div>
            </div>
          </SectionContainer>
        </div>

      </main>
      <Footer />
    </div>
  );
}

export default AboutPage;
