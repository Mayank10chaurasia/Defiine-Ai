import { Link } from 'react-router-dom';
import {
  GradientButton,
  SectionContainer,
  candidateVoiceStudioImg,
  companyHrBannerImg,
} from '../layout/BrandPrimitives';

const PERSPECTIVES = [
  {
    title: 'Hiring teams',
    description:
      'Bring the entire hiring process together, from finding talent to making the next hire.',
    bullets: [
      'Publish and manage jobs',
      'Review applicants with context',
      'Coordinate interviews',
    ],
    ctaLabel: 'Start hiring',
    to: '/signup?role=company',
    image: companyHrBannerImg,
    alt: 'Illustration of two recruiters discussing a candidate application',
  },
  {
    title: 'Job seekers',
    description:
      "Find meaningful opportunities and manage your applications with a clearer view of what's next.",
    bullets: [
      'Discover open positions',
      'Apply to relevant roles',
      'Track your hiring journey',
    ],
    ctaLabel: 'Find a job',
    to: '/signup?role=candidate',
    image: candidateVoiceStudioImg,
    alt: 'Illustration of a candidate at her laptop preparing for a voice interview',
  },
];

export function TwoPerspectivesSection() {
  return (
    <SectionContainer className="py-16 sm:py-24">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7 space-y-2.5">
          <p className="text-sm font-medium text-[#705b5d]">
            Your next step
          </p>
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#281a1c] sm:text-4xl lg:text-[2.75rem]">
            Two perspectives. One connected platform.
          </h2>
        </div>
        <div className="lg:col-span-5">
          <p className="text-base leading-relaxed text-[#514042]">
            Choose the workspace that fits your next move, whether you&apos;re
            growing a team or looking for your next role.
          </p>
        </div>
      </div>

      <div className="mt-12 grid gap-6 lg:grid-cols-2">
        {PERSPECTIVES.map((item) => (
          <div
            key={item.title}
            className="surface-card overflow-hidden rounded-3xl grid sm:grid-cols-12 items-stretch"
          >
            <div className="p-6 sm:p-7 sm:col-span-7 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <h3 className="font-display text-2xl font-bold text-[#281a1c]">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#514042]">
                  {item.description}
                </p>
                <ul className="perspective-points">
                  {item.bullets.map((b) => <li key={b}>{b}</li>)}
                </ul>
              </div>

              <div>
                <Link to={item.to}>
                  <GradientButton variant="primary" size="md">
                    {item.ctaLabel}
                  </GradientButton>
                </Link>
              </div>
            </div>

            <div className="editorial-role-panel sm:col-span-5">
              <img
                src={item.image}
                alt={item.alt}
                className="editorial-art editorial-role-art"
              />
            </div>
          </div>
        ))}
      </div>
    </SectionContainer>
  );
}
