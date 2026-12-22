import { Link } from 'react-router-dom';
import {
  SectionContainer,
  structuredConversationEditorialImg,
  recruiterInsightsVisualImg,
  applicationReviewEditorialImg,
} from '../layout/BrandPrimitives';

const STEPS = [
  {
    title: 'Application review',
    description: 'Review skills and experience with the context you need.',
    image: applicationReviewEditorialImg,
    alt: 'Hand-drawn illustration of candidate applications being reviewed',
  },
  {
    title: 'Structured interviews',
    description:
      'Organize structured interviews and capture evaluation notes.',
    image: structuredConversationEditorialImg,
    alt: 'Illustration of a woman speaking into an interview microphone',
  },
  {
    title: 'Candidate pipeline',
    description: 'Track progress from application to the final decision.',
    image: recruiterInsightsVisualImg,
    alt: 'Hiring colleagues comparing a candidate profile and report',
  },
];

export function IntelligenceStepsSection() {
  return (
    <SectionContainer className="py-16 sm:py-24">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7">
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#281a1c] sm:text-4xl lg:text-[2.75rem]">
            Intelligence for every step.
          </h2>
        </div>
        <div className="lg:col-span-5">
          <p className="text-base leading-relaxed text-[#514042]">
            A connected workspace for the decisions that shape your team.
          </p>
        </div>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {STEPS.map((step) => (
          <div
            key={step.title}
            className="surface-card group flex flex-col overflow-hidden rounded-3xl transition-all duration-200 hover:-translate-y-1 hover:border-[#c5a09b]"
          >
            <div className="editorial-card-panel">
              <img
                src={step.image}
                alt={step.alt}
                className="editorial-art editorial-card-art"
              />
            </div>
            <div className="flex flex-1 flex-col justify-between p-6 space-y-4">
              <div className="space-y-2">
                <h3 className="font-display text-xl font-bold text-[#281a1c]">
                  {step.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#514042]">
                  {step.description}
                </p>
              </div>
              <div>
                <Link
                  to="/features#platform"
                  aria-label={`Learn more about ${step.title}`}
                  className="action-underline text-sm font-semibold text-[#aa2630] hover:text-[#281a1c] transition-colors"
                >
                  Learn more
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>
    </SectionContainer>
  );
}
