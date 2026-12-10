import React, { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowLeft, Compass, MessageCircle, RotateCcw } from 'lucide-react';
import { Footer } from './components/layout/Footer';
import { Navbar } from './components/layout/Navbar';
import {
  GradientButton,
  SectionContainer,
  candidateVoiceStudioImg,
} from './components/layout/BrandPrimitives';
import { AboutPage } from './pages/AboutPage';
import { CandidateDashboardPage } from './pages/CandidateDashboardPage';
import { CompanyDashboardPage } from './pages/CompanyDashboardPage';
import { ContactPage } from './pages/ContactPage';
import { HowItWorksPage } from './pages/HowItWorksPage';
import { InterviewRoomPage } from './pages/InterviewRoomPage';
import { LoginPage } from './pages/LoginPage';
import { MarketingPage } from './pages/MarketingPage';
import { SignupPage } from './pages/SignupPage';
import { CompanyOnboardingPage } from './pages/CompanyOnboardingPage';
import { useAuth } from './context/AuthContext';

function CompanyDashboardGuard({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isAuthLoading } = useAuth();
  if (isAuthLoading) {
    return null;
  }
  if (isAuthenticated && user?.role === 'recruiter' && !user.companyProfile?.completedAt) {
    return <Navigate to="/company/onboarding" replace />;
  }
  return <>{children}</>;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error.',
    };
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col bg-white">
          <Navbar />
          <main className="flex-1 flex items-center">
            <SectionContainer className="py-16">
              <div className="surface-card mx-auto max-w-xl rounded-3xl p-8 text-center space-y-5">
                <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#c81e1e]/10 text-[#c81e1e]">
                  <AlertTriangle className="h-6 w-6" aria-hidden="true" />
                </div>
                <h1 className="text-2xl font-bold text-[#1b141c]">
                  Define.ai Studio Recovery
                </h1>
                <p className="text-sm text-[#4c3f4e] leading-relaxed">
                  We encountered an unexpected interface issue. Your saved
                  interview templates and candidate records remain safely intact.
                </p>
                {this.state.errorMessage && (
                  <p className="rounded-2xl bg-[#f7f3f7] px-4 py-2.5 text-xs text-[#68586a] border border-[#bb8dc1]/30">
                    {this.state.errorMessage}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <GradientButton
                    variant="primary"
                    size="sm"
                    onClick={() => window.location.assign('/')}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Reload Define.ai
                  </GradientButton>
                  <GradientButton
                    variant="secondary"
                    size="sm"
                    onClick={this.handleReset}
                  >
                    Try Again
                  </GradientButton>
                </div>
              </div>
            </SectionContainer>
          </main>
          <Footer />
        </div>
      );
    }

    return this.props.children;
  }
}

function ScrollToTopOrHash() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const id = hash.replace(/^#/, '');
      const timer = window.setTimeout(() => {
        const target = document.getElementById(id);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
      return () => window.clearTimeout(timer);
    }

    window.scrollTo({ top: 0, behavior: 'auto' });
    return undefined;
  }, [pathname, hash]);

  return null;
}

function RouteTransition({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}

function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />
      <main className="flex-1 flex items-center architectural-rails">
        <SectionContainer className="py-12 sm:py-16">
          <div className="surface-card rounded-3xl p-8 md:p-12 grid gap-8 md:grid-cols-12 items-center">
            <div className="md:col-span-7 space-y-5">
              <span className="inline-flex items-center gap-2 rounded-full coral-orchid-pill px-3.5 py-1 font-mono text-xs font-semibold tracking-wide">
                404 · Studio Route Not Found
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1b141c] leading-tight tracking-[-0.03em]">
                This interview room isn&apos;t on the schedule.
              </h1>
              <p className="text-base text-[#4c3f4e] leading-relaxed">
                The page you requested does not exist or may have moved. Jump
                back to the Define.ai platform overview, explore how it works,
                or get in touch with our team.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link to="/">
                  <GradientButton variant="primary" size="md">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back to Home
                  </GradientButton>
                </Link>
                <Link to="/how-it-works">
                  <GradientButton variant="secondary" size="md">
                    <Compass className="h-4 w-4" aria-hidden="true" />
                    How it works
                  </GradientButton>
                </Link>
                <Link to="/contact">
                  <GradientButton variant="orchid" size="md">
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    Contact
                  </GradientButton>
                </Link>
              </div>
            </div>
            <div className="md:col-span-5">
              <img
                src={candidateVoiceStudioImg}
                alt="Define.ai Candidate Voice Studio illustration"
                className="w-full rounded-2xl border border-[#bb8dc1]/30 object-cover shadow-sm"
              />
            </div>
          </div>
        </SectionContainer>
      </main>
      <Footer />
    </div>
  );
}

export default function App() {
  const location = useLocation();

  return (
    <AppErrorBoundary>
      <ScrollToTopOrHash />
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route
            path="/"
            element={
              <RouteTransition>
                <MarketingPage />
              </RouteTransition>
            }
          />
          <Route
            path="/how-it-works"
            element={
              <RouteTransition>
                <HowItWorksPage />
              </RouteTransition>
            }
          />
          <Route
            path="/about"
            element={
              <RouteTransition>
                <AboutPage />
              </RouteTransition>
            }
          />
          <Route
            path="/contact"
            element={
              <RouteTransition>
                <ContactPage />
              </RouteTransition>
            }
          />
          <Route
            path="/login"
            element={
              <RouteTransition>
                <LoginPage />
              </RouteTransition>
            }
          />
          <Route
            path="/signup"
            element={
              <RouteTransition>
                <SignupPage />
              </RouteTransition>
            }
          />
          <Route
            path="/company/onboarding"
            element={
              <RouteTransition>
                <CompanyOnboardingPage />
              </RouteTransition>
            }
          />
          <Route
            path="/company"
            element={
              <RouteTransition>
                <CompanyDashboardGuard>
                  <CompanyDashboardPage />
                </CompanyDashboardGuard>
              </RouteTransition>
            }
          />
          <Route
            path="/candidate"
            element={
              <RouteTransition>
                <CandidateDashboardPage />
              </RouteTransition>
            }
          />
          <Route
            path="/candidate/interview/:roleId"
            element={
              <RouteTransition>
                <InterviewRoomPage />
              </RouteTransition>
            }
          />
          <Route
            path="*"
            element={
              <RouteTransition>
                <NotFoundPage />
              </RouteTransition>
            }
          />
        </Routes>
      </AnimatePresence>
    </AppErrorBoundary>
  );
}
