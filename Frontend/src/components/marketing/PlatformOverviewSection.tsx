import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  SectionContainer,
  aiInterviewerOrbImg,
  hiringWorkspaceNetworkImg,
  resumeIntelligenceImg,
} from '../layout/BrandPrimitives';

const PLATFORM_PILLARS = [
  {
    title: 'Resume intelligence',
    bullets: [
      'Review skills and experience',
      'See AI-assisted analysis',
      'Read the original application',
    ],
    image: resumeIntelligenceImg,
    alt: 'Illustration of a recruiter reading an application',
    to: '/features#platform',
  },
  {
    title: 'Structured interviews',
    bullets: [
      'Coordinate interviews',
      'Review interview transcripts',
      'Keep evaluations organized',
    ],
    image: aiInterviewerOrbImg,
    alt: 'Illustrated voice assistant with a headset',
    to: '/features#platform',
  },
  {
    title: 'Hiring workspace',
    bullets: [
      'Create job openings',
      'Track applicants',
      'Keep each hiring step visible',
    ],
    image: hiringWorkspaceNetworkImg,
    alt: 'Illustration of colleagues arranging applications at a desk',
    to: '/features#platform',
  },
];

export function PlatformOverviewSection() {
  return (
    <SectionContainer id="how-it-works" className="py-16 sm:py-24">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7 space-y-2.5">
          <p className="text-sm font-medium text-[#705b5d]">
            The platform
          </p>
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#281a1c] sm:text-4xl lg:text-[2.75rem]">
            A better process, by design.
          </h2>
        </div>
        <div className="lg:col-span-5">
          <p className="text-base leading-relaxed text-[#514042]">
            Technology should make information easier to understand. Keep the
            people and context at the center of your hiring decisions.
          </p>
        </div>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {PLATFORM_PILLARS.map((item, idx) => (
          <motion.article
            key={item.title}
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.35, delay: idx * 0.08 }}
            className="surface-card group flex flex-col overflow-hidden rounded-3xl transition-all duration-200 hover:-translate-y-1 hover:border-[#c5a09b]"
          >
            <div className="editorial-card-panel">
              <img
                src={item.image}
                alt={item.alt}
                className="editorial-art editorial-card-art"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 sm:p-7 space-y-5">
              <div className="space-y-2.5">
                <h3 className="font-display text-xl font-bold text-[#281a1c]">
                  {item.title}
                </h3>
                <ul className="perspective-points">
                  {item.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                </ul>
              </div>

              <div>
                <Link
                  to={item.to}
                  aria-label={`Learn more about ${item.title}`}
                  className="action-underline text-sm font-semibold text-[#aa2630] hover:text-[#281a1c] transition-colors"
                >
                  Learn more
                </Link>
              </div>
            </div>
          </motion.article>
        ))}
      </div>
    </SectionContainer>
  );
}
