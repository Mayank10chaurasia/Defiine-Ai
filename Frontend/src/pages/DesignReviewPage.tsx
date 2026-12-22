import { Link, useSearchParams } from 'react-router-dom';
import { Footer } from '../components/layout/Footer';
import { FormNavbar } from '../components/layout/Navbar';
import { HIRING_STEPS, SEEKER_STEPS, APPROACH_PILLARS } from '../data/marketingContent';
import './designReview.css';

const DESIGNS = [
  { id: 'register', name: 'Editorial register' },
  { id: 'rail', name: 'Connected timeline' },
  { id: 'charcoal', name: 'Charcoal panels' },
  { id: 'ledger', name: 'Numbered ledger' },
  { id: 'split', name: 'Split tiles' },
  { id: 'notch', name: 'Corner labels' },
  { id: 'rule', name: 'Red line' },
  { id: 'feature', name: 'Lead panel' },
] as const;

export function DesignReviewPage() {
  const [params, setParams] = useSearchParams();
  const section = params.get('section') === 'approach' ? 'approach' : 'process';
  const isProcess = section === 'process';
  const role = params.get('role') === 'hiring' ? 'hiring' : 'seeker';
  const option = Math.min(7, Math.max(0, Number.parseInt(params.get('version') || '1', 10) - 1 || 0));
  const design = DESIGNS[option];
  const items = isProcess ? (role === 'hiring' ? HIRING_STEPS : SEEKER_STEPS) : APPROACH_PILLARS;
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => next.set(key, value));
    setParams(next, { replace: true, preventScrollReset: true });
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <FormNavbar />
      <main className="flex-1 design-review">
        <header className="review-controls">
          <div className="review-control-heading">
            <div>
              <p className="review-kicker">Define.ai / design review</p>
              <h1>Compare section layouts.</h1>
              <p className="review-intro">Eight alternatives for each section. Compare freely without changing the current website.</p>
            </div>
            <div role="group" aria-label="Section" className="process-switch">
              <button type="button" aria-pressed={isProcess} onClick={() => update({section: 'process', version: '1'})}>How it works</button>
              <button type="button" aria-pressed={!isProcess} onClick={() => update({section: 'approach', version: '1'})}>Our approach</button>
            </div>
          </div>
          <div className="review-variant-list" role="group" aria-label="Design version">
            {DESIGNS.map((item, index) => (
              <button key={item.id} type="button" aria-pressed={index === option}
                onClick={() => update({version: String(index + 1)})}>
                <span>V{String(index + 1).padStart(2, '0')}</span><strong>{item.name}</strong>
              </button>
            ))}
          </div>
          <p className="review-selection">Previewing <strong>V{String(option + 1).padStart(2,'0')} — {design.name}</strong></p>
        </header>

        <section className="design-preview" data-variant={design.id} data-section={section} aria-label={`Version ${option + 1}: ${design.name}`}>
          <div className="review-section-head">
            <div>
              <p className="review-kicker">{isProcess ? role === 'hiring' ? 'For hiring teams' : 'For job seekers' : 'Our approach'}</p>
              <h2>{isProcess ? role === 'hiring' ? 'Manage the recruitment process.' : 'Find and follow your opportunities.' : 'Intelligence with purpose.'}</h2>
            </div>
            {isProcess && (
              <div role="group" aria-label="Choose path" className="process-switch">
                <button type="button" aria-pressed={role === 'hiring'} onClick={() => update({role:'hiring'})}>Hiring teams</button>
                <button type="button" aria-pressed={role === 'seeker'} onClick={() => update({role:'seeker'})}>Job seekers</button>
              </div>
            )}
          </div>
          <ol className="review-design-list" aria-label={isProcess ? 'Process steps' : 'Approach principles'}>
            {items.map((item, index) => (
              <li key={item.title} className="review-design-item">
                <div className="review-card-lead">
                  {isProcess && <span className="review-step-index" aria-hidden="true">{String(index+1).padStart(2,'0')}</span>}
                  <span className="review-icon"><item.icon size={29} strokeWidth={1.65} aria-hidden="true" /></span>
                </div>
                <div className="review-card-copy">
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </div>
              </li>
            ))}
          </ol>
          {isProcess && <Link to={role === 'hiring' ? '/signup?role=company' : '/signup?role=candidate'} className="hero-cta hero-cta-primary review-get-started">Get started</Link>}
        </section>
        <div className="review-end">
          <Link className="action-underline" to={isProcess ? '/how-it-works#process-steps' : '/about'}>View current website design</Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
