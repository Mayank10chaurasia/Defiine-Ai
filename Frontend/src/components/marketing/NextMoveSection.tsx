import { Link } from 'react-router-dom';
import nextMoveArt from '../../assets/editorial/cta-next-move.webp';
import { SectionContainer } from '../layout/BrandPrimitives';

export function NextMoveSection({ tone = 'grey' }: { tone?: 'grey' | 'white' }) {
  return (
    <div className={`next-move-section ${tone === "grey" ? "band-mist" : "band-white"}`}>
      <SectionContainer className="py-12 sm:py-16">
        <div className="next-move-panel">
          <div className="next-move-copy">
            <p className="next-move-eyebrow">Your next move</p>
            <h2>Make it count.</h2>
            <p className="next-move-description">Create your account to start hiring or explore your next opportunity.</p>
            <Link to="/signup" className="hero-cta hero-cta-primary">Create your account</Link>
          </div>
          <div className="next-move-art illustration-paper">
            <img src={nextMoveArt} alt="" loading="lazy" decoding="async" />
          </div>
        </div>
      </SectionContainer>
    </div>
  );
}
