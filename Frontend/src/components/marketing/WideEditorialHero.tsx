import type { ReactNode } from 'react';

type HeroScene = 'home' | 'features' | 'process' | 'about' | 'contact';

export function WideEditorialHero({
  scene, image, alt, children,
}: {
  scene: HeroScene;
  image: string;
  alt: string;
  children: ReactNode;
}) {
  return (
    <section className={`wide-editorial-hero wide-editorial-hero--${scene}`}>
      <div className="wide-hero-copy">
        {children}
      </div>
      <div className="wide-hero-art">
        <img src={image} alt={alt} width={1500} height={1000} fetchPriority="high" decoding="async" />
      </div>
    </section>
  );
}
