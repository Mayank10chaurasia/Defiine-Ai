import { GoogleLinkCallback, hasPendingGoogleLink } from "./components/profile/GoogleConnectedAccount";
import { GitHubLinkCallback, hasPendingGitHubLink } from './components/profile/GitHubConnectedAccount';
import { PolicyPage } from './pages/PolicyPage';
import { editorialAssets } from './assets/editorialAssets';
import React, { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowLeft, Compass, MessageCircle, RotateCcw } from 'lucide-react';
import { Footer } from './components/layout/Footer';
import { Navbar } from './components/layout/Navbar';
import {
  GradientButton,
  SectionContainer,
} from './components/layout/BrandPrimitives';
import { AboutPage } from './pages/AboutPage';


import { ContactPage } from './pages/ContactPage';
import { FeaturesPage } from './pages/FeaturesPage';

import { HowItWorksPage } from './pages/HowItWorksPage';

import { LoginPage } from './pages/LoginPage';
import { MarketingPage } from './pages/MarketingPage';
import { SignupPage } from './pages/SignupPage';



import { ProfileGate } from './components/profile/ProfileGate';
import { useAuth } from './context/AuthContext';
import { VerifyEmailPage } from './pages/VerifyEmailPage';
import { PasswordResetPage } from './pages/PasswordResetPage';

const CandidateDashboardPage=React.lazy(()=>import('./pages/CandidateDashboardPage').then(m=>({default:m.CandidateDashboardPage})));
const CompanyDashboardPage=React.lazy(()=>import('./pages/CompanyDashboardPage').then(m=>({default:m.CompanyDashboardPage})));
const InterviewRoomPage=React.lazy(()=>import('./pages/InterviewRoomPage').then(m=>({default:m.InterviewRoomPage})));
const DesignReviewPage=React.lazy(()=>import('./pages/DesignReviewPage').then(m=>({default:m.DesignReviewPage})));
const EmailTemplatesPage=React.lazy(()=>import('./pages/EmailTemplatesPage').then(m=>({default:m.EmailTemplatesPage})));
const FormComparisonPage=React.lazy(()=>import('./pages/FormComparisonPage').then(m=>({default:m.FormComparisonPage})));
const VerificationPreviewPage=React.lazy(()=>import('./pages/VerificationPreviewPage').then(m=>({default:m.VerificationPreviewPage})));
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
                <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#aa2630]/10 text-[#aa2630]">
                  <AlertTriangle className="h-6 w-6" aria-hidden="true" />
                </div>
                <h1 className="text-2xl font-bold text-[#281a1c]">
                  Define.ai Studio Recovery
                </h1>
                <p className="text-sm text-[#514042] leading-relaxed">
                  We encountered an unexpected interface issue. Your saved
                  interview templates and candidate records remain safely intact.
                </p>
                {this.state.errorMessage && (
                  <p className="rounded-2xl bg-[#f8f2f0] px-4 py-2.5 text-xs text-[#705b5d] border border-[#c5a09b]/30">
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
      let attempts = 0;
      let timer: number;
      const scrollToTarget = () => {
        const target = document.getElementById(id);
        if (target) {
          const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
        } else if (attempts++ < 15) {
          timer = window.setTimeout(scrollToTarget, 60);
        }
      };
      timer = window.setTimeout(scrollToTarget, 60);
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
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#281a1c] leading-tight tracking-[-0.03em]">
                This interview room isn&apos;t on the schedule.
              </h1>
              <p className="text-base text-[#514042] leading-relaxed">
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
                src={editorialAssets.notFoundEditorial}
                alt="Illustration of a man finding his way between office doors"
                className="editorial-art w-full rounded-2xl border border-[#c5a09b]/30 shadow-sm"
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
  const {user,isAuthenticated,isAuthLoading,sessionError,retrySession,logout}=useAuth();
  const pathname=location.pathname.replace(/\/$/,'')||'/';
  const verificationRoute=pathname==='/verify-email'||pathname==='/verify-email-link';
  const authUtility=['/forgot-password','/reset-password','/verify-email-link'].includes(pathname);
  const workspaceRoute=pathname==='/company'||pathname==='/candidate'||pathname.startsWith('/candidate/interview/');
  if(isAuthLoading&&!authUtility)return <main className="min-h-screen grid place-items-center" role="status">Restoring your session…</main>;
  if(sessionError&&!authUtility)return <main className="min-h-screen grid place-items-center"><div className="profile-section max-w-md"><h1>Session unavailable</h1><p role="alert">{sessionError}</p><button className="hero-cta hero-cta-primary" onClick={retrySession}>Retry connection</button><button className="profile-outline-button" onClick={()=>void logout()}>Sign out</button></div></main>;
  if(pathname==='/signup'&&hasPendingGoogleLink(location.search))return <GoogleLinkCallback/>;
  if(pathname==='/signup'&&hasPendingGitHubLink(location.search))return <GitHubLinkCallback/>;
  if(isAuthenticated&&user?.verificationPending&&!verificationRoute&&!authUtility)return <Navigate to="/verify-email" replace/>;
  // Let a successful OAuth callback finish its own transition before public-route redirect.
  const completingOAuth=pathname==='/signup'&&new URLSearchParams(location.search).has('code')&&new URLSearchParams(location.search).has('state');
  if(isAuthenticated&&user&&!workspaceRoute&&!authUtility&&!verificationRoute&&!completingOAuth)return <Navigate to={user.role==='recruiter'?'/company':'/candidate'} replace/>;
  if(!isAuthenticated&&workspaceRoute)return <Navigate to="/login" replace/>;
  if(workspaceRoute&&isAuthenticated&&user)return <AppErrorBoundary><React.Suspense fallback={<main className="min-h-screen grid place-items-center" role="status">Loading workspace…</main>}><Routes location={location}><Route path="/company" element={<ProfileGate role="recruiter"><CompanyDashboardPage/></ProfileGate>}/><Route path="/candidate" element={<ProfileGate role="candidate"><CandidateDashboardPage/></ProfileGate>}/><Route path="/candidate/interview/:roleId" element={<ProfileGate role="candidate"><InterviewRoomPage/></ProfileGate>}/><Route path="*" element={<Navigate to={user.role==='recruiter'?'/company':'/candidate'} replace/>}/></Routes></React.Suspense></AppErrorBoundary>;
  return (
    <AppErrorBoundary>
      <ScrollToTopOrHash />
      <React.Suspense fallback={<main className="min-h-screen grid place-items-center" role="status">Loading workspace…</main>}>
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
            path="/features"
            element={
              <RouteTransition>
                <FeaturesPage />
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
            path="/design-review"
            element={
              <RouteTransition>
                <DesignReviewPage />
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
          <Route path="/privacy" element={<PolicyPage kind="privacy"/>}/><Route path="/terms" element={<PolicyPage kind="terms"/>}/>
          <Route path="/verify-email" element={<VerifyEmailPage/>}/>
          <Route path="/verify-email-link" element={<VerifyEmailPage linkMode/>}/>
          <Route path="/forgot-password" element={<RouteTransition><PasswordResetPage /></RouteTransition>} />
          <Route path="/reset-password" element={<RouteTransition><PasswordResetPage confirm /></RouteTransition>} />
          <Route path="/form-comparison" element={<RouteTransition><FormComparisonPage /></RouteTransition>} />
          <Route path="/email-templates" element={<RouteTransition><EmailTemplatesPage /></RouteTransition>} />
          <Route path="/email-templates.html" element={<RouteTransition><EmailTemplatesPage /></RouteTransition>} />
          <Route path="/verification-preview" element={<RouteTransition><VerificationPreviewPage /></RouteTransition>} />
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
      </React.Suspense>
    </AppErrorBoundary>
  );
}
