import { editorialAssets } from '../../assets/editorialAssets';
import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2 } from 'lucide-react';
import {
  heroInterviewStageImg,
} from '../layout/BrandPrimitives';
import type { UserRole } from '../../types/domain';
import { FormNavbar } from '../layout/Navbar';
import { FormFooter } from '../layout/Footer';

export type AuthReviewLayout = 'fullscreen' | 'boxed';
export type AuthReviewSize = 'current' | 'original';
export interface AuthComparisonOptions {
  layout: AuthReviewLayout;
  size: AuthReviewSize;
  toolbar: React.ReactNode;
  onRoleChange?: (role: UserRole) => void;
}

/** Preserve the selected comparison layout when switching forms. */
export function authComparisonHref(form: 'login' | 'register', layout: AuthReviewLayout, role?: UserRole, size: AuthReviewSize = 'current') {
  const params = new URLSearchParams({ form, layout });
  if (size === 'original') params.set('size', size);
  if (role) params.set('role', role === 'recruiter' ? 'company' : 'candidate');
  return `/form-comparison?${params.toString()}`;
}

interface AuthSplitLayoutProps {
  comparison?: AuthComparisonOptions;
  variant?: 'login' | 'signup' | 'default';
  headline: string;

  eyebrow?: string;
  subheadline: string;
  highlights?: string[];
  bannerImage?: string;
  bannerAlt?: string;
  bannerKey?: string;
  children: React.ReactNode;
}

export interface AuthShowcaseConfig {
  bannerKey: UserRole;
  eyebrow: string;
  headline: string;

  subheadline: string;
  highlights: string[];
  bannerImage: string;
  bannerAlt: string;
}

/** Returns role-tailored editorial copy and artwork for /login and /signup. */
export function getAuthShowcaseConfig(role: UserRole, page: 'login' | 'signup' = 'login'): AuthShowcaseConfig {
  if (role === 'recruiter') {
    return {
      bannerKey: 'recruiter',
      eyebrow: 'For Hiring Teams & HR',
      headline: 'Find your best talent. Hire with clarity.',

      subheadline:
        'Screen applicants consistently, review structured interview insights, and align your team on every hire.',
      highlights: ['Structured rubrics', 'AI voice screening', 'Team shortlists'],
      bannerImage: page === 'signup' ? editorialAssets.signupHiring : editorialAssets.loginHiring,
      bannerAlt: page === 'signup' ? 'Hiring professionals greeting each other at a desk' : 'Hiring colleagues discussing a candidate file',
    };
  }

  return {
    bannerKey: 'candidate',
    eyebrow: 'For Job Seekers',
    headline: 'Find your best job. Built around you.',

    subheadline:
      'Discover roles matched to your strengths, complete fair voice interviews, and track every step clearly.',
    highlights: ['Smart role matching', 'Fair voice interviews', 'Clear next steps'],
    bannerImage: page === 'signup' ? editorialAssets.signupCandidate : editorialAssets.loginCandidate,
    bannerAlt: page === 'signup' ? 'Two job seekers arriving at an office with their folders' : 'A confident job seeker at a laptop',
  };
}

export function AuthSplitLayout({
  variant = 'default',
  comparison,
  headline,

  eyebrow,
  subheadline,
  highlights,
  bannerImage = heroInterviewStageImg,
  bannerAlt = 'Define.ai connected hiring workspace',
  bannerKey = 'default',
  children,
}: AuthSplitLayoutProps) {
  const reduceMotion = useReducedMotion();

  if (variant === 'login' || variant === 'signup') {
    return (
      <div className={`flex min-h-[100svh] flex-col bg-white ${comparison ? 'auth-review-shell' : ''} ${comparison?.layout === 'boxed' ? 'auth-review-boxed' : ''}`}>
        <FormNavbar />
        {comparison?.toolbar}
        <main className={`login-layout ${variant === "signup" ? "signup-layout" : ""} ${comparison?.layout === 'boxed' ? 'login-layout-boxed' : ''} ${comparison?.size === 'original' ? 'login-layout-original-size' : ''}`} data-auth-layout={comparison?.layout ?? 'fullscreen'} data-auth-size={comparison?.size ?? 'current'}>
          <aside className="login-showcase">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={bannerKey}
                initial={reduceMotion ? false : { opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduceMotion ? { opacity: 1 } : { opacity: 0, x: 6 }}
                transition={{ duration: reduceMotion ? 0 : 0.2 }}
                className="login-editorial"
              >
                <div className="login-editorial-copy">
                  {eyebrow && <p className="login-eyebrow">{eyebrow}</p>}
                  <h2>{headline}</h2>
                  <p className="login-description">{subheadline}</p>
                  {highlights && highlights.length > 0 && (
                    <ul className="login-highlights">
                      {highlights.map(item => <li key={item}>{item}</li>)}
                    </ul>
                  )}
                </div>
                <figure className="login-art" data-role={bannerKey}>
                  <img src={bannerImage} alt={bannerAlt} />
                </figure>
              </motion.div>
            </AnimatePresence>
          </aside>
          <section className="login-form-panel" aria-label={variant === "signup" ? "Create account" : "Sign in"}>
            <div className="login-form-content">{children}</div>
          </section>
        </main>
        <FormFooter />
      </div>
    );
  }

  return (
    <div className="min-h-[100svh] flex flex-col bg-white">
      <FormNavbar />
      <main className="flex flex-1 flex-col lg:flex-row">
        {/* Left Brand & Editorial Showcase Panel */}
        <div className="relative flex flex-col justify-between overflow-hidden border-b border-[#c5a09b]/30 bg-gradient-to-br from-[#ffffff] via-[#f8f2f0] to-[#eee5e2] p-6 sm:p-10 lg:w-1/2 lg:border-b-0 lg:border-r lg:p-14 xl:p-16">
          {/* Top architectural hairline accent */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-85"
            style={{
              background:
                'linear-gradient(90deg, rgba(170,38,48,0.65) 0%, rgba(209,135,109,0.55) 45%, rgba(197,160,155,0.6) 100%)',
            }}
            aria-hidden="true"
          />

          {/* Subtle ambient orchid + coral radial auras */}
          <div
            className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full opacity-35 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(197,160,155,0.45) 0%, rgba(236,229,235,0) 72%)',
            }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full opacity-45 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(209,135,109,0.42) 0%, rgba(197,160,155,0.38) 52%, transparent 74%)',
            }}
            aria-hidden="true"
          />

          {/* Center Showcase Content */}
          <AnimatePresence mode="wait">
            <motion.div
              key={bannerKey}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="relative z-10 my-7 flex flex-col gap-6"
            >
              <div className="hidden lg:block">
                <img
                  src={bannerImage}
                  alt={bannerAlt}
                  className="editorial-art w-full h-auto rounded-[18px]"
                />
              </div>

              <div className="max-w-lg space-y-3.5 pt-1 lg:pt-0">
                {eyebrow && (
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#c5a09b]/40 bg-white/80 px-3 py-1 backdrop-blur-sm">
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-[#aa2630]"
                      aria-hidden="true"
                    />
                    <span className="font-brand text-[11px] font-semibold uppercase tracking-[0.16em] text-[#514042]">
                      {eyebrow}
                    </span>
                  </div>
                )}

                <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-[#281a1c] sm:text-4xl leading-[1.08]">
                  {headline}
                </h2>

                <p className="text-sm sm:text-[15px] leading-[1.6] text-[#514042]">
                  {subheadline}
                </p>

                {highlights && highlights.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {highlights.map((item) => (
                      <span
                        key={item}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#c5a09b]/35 bg-white/85 px-3 py-1 text-xs font-medium text-[#281a1c] shadow-[0_2px_8px_-4px_rgba(40,26,28,0.1)]"
                      >
                        <CheckCircle2
                          className="h-3.5 w-3.5 text-[#aa2630]"
                          aria-hidden="true"
                        />
                        {item}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>

        </div>

        {/* Right Form Panel */}
        <div className="flex flex-1 items-center justify-center bg-white px-6 py-12 sm:px-10 lg:w-1/2 lg:px-16">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </main>
      <FormFooter />
    </div>
  );
}
