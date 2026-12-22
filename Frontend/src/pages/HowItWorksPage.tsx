import { WideEditorialHero } from '../components/marketing/WideEditorialHero';
import { editorialAssets } from '../assets/editorialAssets';
import publishArt from '../assets/editorial/step-publish.webp';
import reviewArt from '../assets/editorial/step-review.webp';
import interviewArt from '../assets/editorial/step-interview.webp';
import decisionArt from '../assets/editorial/step-decision.webp';
import profileArt from '../assets/editorial/step-profile.webp';
import discoverArt from '../assets/editorial/step-discover.webp';
import takeInterviewArt from '../assets/editorial/step-take-interview.webp';
import progressArt from '../assets/editorial/step-progress.webp';
import howWorksHero from '../assets/editorial/how-it-works-hero.webp';
import { useState } from 'react';
import { HIRING_STEPS, SEEKER_STEPS } from '../data/marketingContent';
import { Link } from 'react-router-dom';
import { Footer } from '../components/layout/Footer';
import { Navbar } from '../components/layout/Navbar';
import {
  GradientButton,
  SectionContainer,
} from '../components/layout/BrandPrimitives';

const STEP_ART = {
  hiring: [publishArt, reviewArt, interviewArt, decisionArt],
  seeker: [profileArt, discoverArt, takeInterviewArt, progressArt],
} as const;

export function HowItWorksPage() {
  const [path, setPath] = useState<'hiring' | 'seeker'>('hiring');
  const steps = path === 'hiring' ? HIRING_STEPS : SEEKER_STEPS;

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />
      <main className="flex-1 marketing-layout">
        <WideEditorialHero
          scene="process"
          image={howWorksHero}
          alt="A recruiter and job seeker reviewing job documents and interview schedules together"
        >
          <div className="space-y-5">
                <p className="font-sans text-xs sm:text-[13px] font-bold uppercase tracking-[0.1em] text-[#aa2630]">
                  How it works
                </p>
                <h1 className="font-display text-4xl font-bold tracking-tight text-[#281a1c] sm:text-5xl lg:text-6xl">
                  Two paths. One better hiring experience.
                </h1>
                <p className="text-lg leading-relaxed text-[#514042]">
                  From finding the right role to finding the right person,
                  here&apos;s how to get started.
                </p>
                <div className="pt-2">
                  <a href="#process-steps">
                    <GradientButton variant="primary" size="lg">
                      Explore the process
                    </GradientButton>
                  </a>
                </div>
          </div>
        </WideEditorialHero>

        <div id="process-steps" className="band-white">
          <SectionContainer className="py-16 sm:py-24 space-y-10">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-2">
                <p className="font-sans text-xs sm:text-[13px] font-bold uppercase tracking-[0.1em] text-[#aa2630]">
                  {path === 'hiring' ? 'For hiring teams' : 'For job seekers'}
                </p>
                <h2 className="font-display text-3xl font-bold tracking-tight text-[#281a1c]">
                  {path === 'hiring'
                    ? 'Manage the recruitment process.'
                    : 'Find and follow your opportunities.'}
                </h2>
              </div>

              <div role="group" aria-label="Choose path" className="process-switch">
                <button type="button" aria-pressed={path === 'hiring'} onClick={() => setPath('hiring')}>
                  Hiring teams
                </button>
                <button type="button" aria-pressed={path === 'seeker'} onClick={() => setPath('seeker')}>
                  Job seekers
                </button>
              </div>
            </div>

            {/* A connected, role-specific sequence with a distinct visual cue for each task. */}
            <ol className="process-sequence" aria-label={path === 'hiring' ? 'Recruitment steps' : 'Job seeker steps'}>
              {steps.map((item, index) => (
                <li key={item.step} className="process-tile">
                  <div className="process-tile-media illustration-paper">
                    <img src={STEP_ART[path][index]} alt="" loading="lazy" decoding="async" />
                    <span className="process-number" aria-hidden="true"><small>STEP</small>{item.step}</span>
                  </div>
                  <div className="process-tile-copy">
                    <div className="process-tile-heading">
                      <item.icon className="process-icon" size={22} strokeWidth={1.7} aria-hidden="true" />
                      <h3>{item.title}</h3>
                    </div>
                    <p>{item.description}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div>
              <Link to="/signup">
                <GradientButton variant="primary" size="md">
                  Get started
                </GradientButton>
              </Link>
            </div>
          </SectionContainer>
        </div>

        <div className="band-mist">
          <SectionContainer className="py-16 sm:py-24 space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="font-sans text-xs sm:text-[13px] font-bold uppercase tracking-[0.1em] text-[#aa2630]">
                Your next step
              </p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#281a1c] sm:text-4xl">
                Good decisions start with the right context.
              </h2>
              <p className="text-base text-[#514042]">
                Bring your hiring journey into one place. Whether you&apos;re
                building a team or looking for your next role, choose the path
                that fits you.
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="surface-card editorial-hover-card rounded-3xl overflow-hidden grid sm:grid-cols-12">
                <div className="p-6 sm:p-7 sm:col-span-7 flex flex-col justify-center gap-5">
                  <div className="space-y-2">
                    <h3 className="font-display text-2xl font-bold text-[#281a1c]">
                      Build your team.
                    </h3>
                    <p className="text-sm text-[#514042]">
                      Publish a role, see applications clearly, and move
                      candidates through your hiring process.
                    </p>
                  </div>
                  <ul className="space-y-2 text-sm font-medium text-[#514042] list-disc marker:text-[#aa2630] pl-4">
                    <li>Organize your open roles</li>
                    <li>Review and shortlist applicants</li>
                    <li>Keep interview progress visible</li>
                  </ul>
                  <Link to="/signup?role=company">
                    <GradientButton variant="primary" size="md">
                      Start hiring
                    </GradientButton>
                  </Link>
                </div>
                <div className="editorial-role-panel sm:col-span-5">
                  <img
                    src={editorialAssets.howHiringTeam}
                    alt="A hiring team discussing a candidate folder"
                    className="editorial-art editorial-role-art"
                    loading="lazy"
                  />
                </div>
              </div>

              <div className="surface-card editorial-hover-card rounded-3xl overflow-hidden grid sm:grid-cols-12">
                <div className="p-6 sm:p-7 sm:col-span-7 flex flex-col justify-center gap-5">
                  <div className="space-y-2">
                    <h3 className="font-display text-2xl font-bold text-[#281a1c]">
                      Find your next opportunity.
                    </h3>
                    <p className="text-sm text-[#514042]">
                      Create a profile, explore relevant jobs, and stay informed
                      as your applications progress.
                    </p>
                  </div>
                  <ul className="space-y-2 text-sm font-medium text-[#514042] list-disc marker:text-[#aa2630] pl-4">
                    <li>Build a profile that represents you</li>
                    <li>Explore roles and apply</li>
                    <li>Follow your interview invitations</li>
                  </ul>
                  <Link to="/signup?role=candidate">
                    <GradientButton variant="secondary" size="md">
                      Find a job
                    </GradientButton>
                  </Link>
                </div>
                <div className="editorial-role-panel sm:col-span-5">
                  <img
                    src={editorialAssets.howJobSeeker}
                    alt="A confident job seeker arriving for an interview"
                    className="editorial-art editorial-role-art"
                    loading="lazy"
                  />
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

export default HowItWorksPage;
