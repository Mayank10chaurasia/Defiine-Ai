import { Footer } from '../components/layout/Footer';
import { Navbar } from '../components/layout/Navbar';
import { NextMoveSection } from '../components/marketing/NextMoveSection';
import { ArchitectureFaqSection } from '../components/marketing/ArchitectureFaqSection';
import { HeroSection } from '../components/marketing/HeroSection';
import { IntelligenceStepsSection } from '../components/marketing/IntelligenceStepsSection';
import { PlatformOverviewSection } from '../components/marketing/PlatformOverviewSection';
import { TwoPerspectivesSection } from '../components/marketing/TwoPerspectivesSection';
import { WorkspacePreviewSection } from '../components/marketing/WorkspacePreviewSection';

export function MarketingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />
      <main className="flex-1 marketing-layout">
        <div className="band-white">
          <HeroSection />
        </div>
        <div className="band-white">
          <PlatformOverviewSection />
        </div>
        <div className="band-mist">
          <WorkspacePreviewSection />
        </div>
        <div className="band-white">
          <TwoPerspectivesSection />
        </div>
        <div className="band-mist">
          <IntelligenceStepsSection />
        </div>
        <div className="band-white">
          <ArchitectureFaqSection />
        </div>

        <NextMoveSection />
      </main>
      <Footer />
    </div>
  );
}

export default MarketingPage;
