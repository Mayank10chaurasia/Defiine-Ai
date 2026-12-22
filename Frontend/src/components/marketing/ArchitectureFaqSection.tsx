import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus } from 'lucide-react';
import { SectionContainer } from '../layout/BrandPrimitives';
import faqEditorial from '../../assets/editorial/faq-editorial.webp';

const FAQS = [
  {
    q: 'Who is Define.ai for?',
    a: 'Define.ai is for hiring teams managing recruitment and job seekers looking for their next opportunity.',
  },
  {
    q: 'What can hiring teams manage?',
    a: 'Create job listings, review applications, maintain shortlists, and organize interviews in a connected workspace.',
  },
  {
    q: 'How does AI fit into hiring?',
    a: 'AI-assisted tools help organize application information and interview evaluations. Hiring decisions remain with people.',
  },
  {
    q: 'How do job seekers follow their applications?',
    a: 'Candidates can browse jobs, apply, and follow the status of their applications in their workspace.',
  },
  {
    q: 'How are interviews organized?',
    a: 'Hiring teams manage interview invitations and review completed interviews, while candidates can access their available interviews.',
  },
  {
    q: 'How can I get help?',
    a: 'Use the contact page to send questions about the platform or your recruitment experience.',
  },
];

export function ArchitectureFaqSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const faqId = useId();

  return (
    <SectionContainer id="architecture" className="py-16 sm:py-24">
      <div className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_1fr] lg:gap-x-14 lg:gap-y-7 xl:gap-x-20">
        <div className="space-y-3 lg:col-start-2 lg:row-start-1">
          <h2 className="font-display text-3xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-4xl lg:text-[2.75rem]">
            Frequently asked questions.
          </h2>
          <p className="max-w-xl text-base leading-relaxed text-[var(--ink-secondary)]">
            Everything you need to know about using Define.ai, whether
            you&apos;re hiring or applying.
          </p>
        </div>

        <div className="min-w-0 lg:col-start-1 lg:row-start-1 lg:row-span-2 lg:self-center">
          <img
            src={faqEditorial}
            alt="Two people opening a reference handbook together and finding answers to their questions"
            width={1200}
            height={900}
            loading="lazy"
            decoding="async"
            className="editorial-art faq-editorial-art block w-full h-auto"
          />
          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-[var(--border-subtle)] pb-5 sm:mt-6">
            <div className="space-y-1">
              <h3 className="font-display text-xl font-bold text-[var(--ink-primary)]">
                Still have a question?
              </h3>
              <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                We&apos;re here to help.
              </p>
            </div>
            <Link
              to="/contact"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[8px] bg-[var(--accent-crimson-cta)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#8c1c25]"
            >
              Contact us
            </Link>
          </div>
        </div>

        <div className="min-w-0 border-t border-[var(--border-strong)] lg:col-start-2 lg:row-start-2">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            const triggerId = `${faqId}-question-${idx}`;
            const panelId = `${faqId}-answer-${idx}`;

            return (
              <div key={item.q} className="border-b border-[var(--border-strong)]">
                <h3>
                  <button
                    id={triggerId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                    className="group flex min-h-[64px] w-full cursor-pointer items-center justify-between gap-5 py-4 text-left sm:min-h-[70px] sm:py-5"
                  >
                    <span className="font-display text-base font-bold leading-snug text-[var(--ink-primary)] sm:text-lg">
                      {item.q}
                    </span>
                    {isOpen ? (
                      <Minus className="h-5 w-5 shrink-0 text-[var(--accent-crimson-cta)]" strokeWidth={1.8} aria-hidden="true" />
                    ) : (
                      <Plus className="h-5 w-5 shrink-0 text-[var(--ink-muted)] transition-colors group-hover:text-[var(--accent-crimson-cta)]" strokeWidth={1.8} aria-hidden="true" />
                    )}
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={triggerId}
                  aria-hidden={!isOpen}
                  className={`grid transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                >
                  <div className="overflow-hidden min-h-0">
                    <p className="max-w-2xl pb-5 pr-8 text-base leading-relaxed text-[var(--ink-secondary)]">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </SectionContainer>
  );
}
