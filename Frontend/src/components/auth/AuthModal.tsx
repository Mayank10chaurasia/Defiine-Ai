import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Briefcase, CheckCircle2, Lock, Mic, Sparkles, User as UserIcon, X } from 'lucide-react';
import { ApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { UserRole } from '../../types/domain';
import { DefineLogo, GradientButton } from '../layout/BrandPrimitives';

export function AuthModal() {
  const {
    isAuthModalOpen,
    authModalMode,
    setAuthModalMode,
    closeAuthModal,
    login,
    register,
  } = useAuth();

  const [role, setRole] = useState<UserRole>('candidate');
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isAuthModalOpen) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      setError(null);
      const timer = window.setTimeout(() => {
        if (authModalMode === 'register') {
          nameInputRef.current?.focus();
        } else {
          emailInputRef.current?.focus();
        }
      }, 30);
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          closeAuthModal();
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener('keydown', onKeyDown);
      };
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [isAuthModalOpen, authModalMode, closeAuthModal]);

  const handleModeSwitch = (mode: 'login' | 'register') => {
    setAuthModalMode(mode);
    setError(null);
  };

  const applyDemoUser = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    if (authModalMode === 'register' && !name.trim()) {
      setError('Please enter your full name.');
      return;
    }

    setSubmitting(true);
    try {
      if (authModalMode === 'register') {
        await register({
          name: name.trim(),
          email: trimmedEmail,
          password,
          role,
          company: role === 'recruiter' ? company.trim() : '',
        });
      } else {
        await login(trimmedEmail, password);
      }

      closeAuthModal();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 0) {
          setError('Go backend is not reachable right now. Start the Go server on port 8080 or continue in showcase mode.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Authentication failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isAuthModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeAuthModal}
            className="fixed inset-0 bg-[#281a1c]/45 backdrop-blur-xs"
            aria-hidden="true"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-3xl border border-[#c5a09b]/45 bg-white shadow-[0_28px_64px_-24px_rgba(40,26,28,0.45)]"
          >
            <div className="brand-ribbon h-0.5 w-full" aria-hidden="true" />

            <div className="p-6 sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <DefineLogo size="sm" />
                  <h2
                    id="auth-modal-title"
                    className="mt-3 text-2xl font-bold tracking-tight text-[#281a1c]"
                  >
                    {authModalMode === 'login'
                      ? 'Sign in to Define.ai'
                      : 'Get started with Define.ai'}
                  </h2>
                  <p className="mt-1 text-sm text-[#514042]">
                    {authModalMode === 'login'
                      ? 'Access your persisted candidate interviews or recruiter hub.'
                      : 'Create your Go-backed workspace account in seconds.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeAuthModal}
                  aria-label="Close authentication modal"
                  className="rounded-full p-2 text-[#514042] hover:bg-[#eee5e2] hover:text-[#281a1c] transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              {/* Mode Switcher */}
              <div
                className="mt-5 grid grid-cols-2 rounded-2xl bg-[#f8f2f0] p-1 border border-[#c5a09b]/30"
                role="tablist"
                aria-label="Authentication mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authModalMode === 'login'}
                  onClick={() => handleModeSwitch('login')}
                  className={`rounded-xl py-2 text-sm font-semibold transition-all cursor-pointer ${
                    authModalMode === 'login'
                      ? 'bg-white text-[#281a1c] shadow-xs border border-[#c5a09b]/30'
                      : 'text-[#514042] hover:text-[#281a1c]'
                  }`}
                >
                  Login
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authModalMode === 'register'}
                  onClick={() => handleModeSwitch('register')}
                  className={`rounded-xl py-2 text-sm font-semibold transition-all cursor-pointer ${
                    authModalMode === 'register'
                      ? 'bg-white text-[#281a1c] shadow-xs border border-[#c5a09b]/30'
                      : 'text-[#514042] hover:text-[#281a1c]'
                  }`}
                >
                  Get Started
                </button>
              </div>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                {authModalMode === 'register' && (
                  <>
                    <div>
                      <span className="block font-mono text-[11px] font-medium uppercase tracking-wider text-[#705b5d] mb-2">
                        Choose your workspace role
                      </span>
                      <div
                        role="radiogroup"
                        aria-label="Workspace role"
                        className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                      >
                        <button
                          type="button"
                          role="radio"
                          aria-checked={role === 'candidate'}
                          onClick={() => setRole('candidate')}
                          className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                            role === 'candidate'
                              ? 'border-[#aa2630] bg-[#eee5e2]/45 shadow-xs'
                              : 'border-[#c5a09b]/35 bg-[#f8f2f0]/60 hover:border-[#c5a09b]'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#281a1c]">
                              <Mic className="h-4 w-4 text-[#aa2630]" aria-hidden="true" />
                              Candidate
                            </span>
                            {role === 'candidate' && (
                              <CheckCircle2 className="h-4 w-4 text-[#aa2630]" aria-hidden="true" />
                            )}
                          </div>
                          <span className="mt-1 text-xs text-[#514042] leading-snug">
                            Take voice &amp; TTS interviews, review your rubric scorecard.
                          </span>
                        </button>

                        <button
                          type="button"
                          role="radio"
                          aria-checked={role === 'recruiter'}
                          onClick={() => setRole('recruiter')}
                          className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                            role === 'recruiter'
                              ? 'border-[#aa2630] bg-[#eee5e2]/45 shadow-xs'
                              : 'border-[#c5a09b]/35 bg-[#f8f2f0]/60 hover:border-[#c5a09b]'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#281a1c]">
                              <Briefcase className="h-4 w-4 text-[#c5a09b]" aria-hidden="true" />
                              Recruiter
                            </span>
                            {role === 'recruiter' && (
                              <CheckCircle2 className="h-4 w-4 text-[#aa2630]" aria-hidden="true" />
                            )}
                          </div>
                          <span className="mt-1 text-xs text-[#514042] leading-snug">
                            Author templates, review transcripts, manage requisitions.
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="auth-name"
                          className="block font-mono text-[11px] font-medium uppercase tracking-wider text-[#705b5d] mb-1.5"
                        >
                          Full Name
                        </label>
                        <div className="relative">
                          <UserIcon
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#705b5d]"
                            aria-hidden="true"
                          />
                          <input
                            ref={nameInputRef}
                            id="auth-name"
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Alex Rivera"
                            required
                            className="w-full rounded-xl border border-[#c5a09b]/45 bg-[#f8f2f0] pl-9 pr-3 py-2.5 text-sm text-[#281a1c] placeholder:text-[#705b5d]/70 focus:border-[#aa2630] focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>

                      {role === 'recruiter' && (
                        <div>
                          <label
                            htmlFor="auth-company"
                            className="block font-mono text-[11px] font-medium uppercase tracking-wider text-[#705b5d] mb-1.5"
                          >
                            Company / Team
                          </label>
                          <input
                            id="auth-company"
                            type="text"
                            value={company}
                            onChange={(e) => setCompany(e.target.value)}
                            placeholder="Define.ai Talent"
                            className="w-full rounded-xl border border-[#c5a09b]/45 bg-[#f8f2f0] px-3 py-2.5 text-sm text-[#281a1c] placeholder:text-[#705b5d]/70 focus:border-[#aa2630] focus:bg-white focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  </>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block font-mono text-[11px] font-medium uppercase tracking-wider text-[#705b5d] mb-1.5"
                  >
                    Email Address
                  </label>
                  <input
                    ref={emailInputRef}
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    required
                    className="w-full rounded-xl border border-[#c5a09b]/45 bg-[#f8f2f0] px-3.5 py-2.5 text-sm text-[#281a1c] placeholder:text-[#705b5d]/70 focus:border-[#aa2630] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block font-mono text-[11px] font-medium uppercase tracking-wider text-[#705b5d] mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#705b5d]"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      minLength={8}
                      required
                      className="w-full rounded-xl border border-[#c5a09b]/45 bg-[#f8f2f0] pl-9 pr-3.5 py-2.5 text-sm text-[#281a1c] placeholder:text-[#705b5d]/70 focus:border-[#aa2630] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {authModalMode === 'login' && (
                  <div className="rounded-2xl border border-[#c5a09b]/35 bg-[#f8f2f0]/80 p-3">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#705b5d] mb-2">
                      <Sparkles className="h-3.5 w-3.5 text-[#ca4148]" aria-hidden="true" />
                      One-click demo accounts
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => applyDemoUser('candidate@define.ai', 'DefineCandidate2026!')}
                        className="rounded-full border border-[#c5a09b]/45 bg-white px-3 py-1 text-xs font-semibold text-[#281a1c] hover:bg-[#eee5e2] transition-colors cursor-pointer"
                      >
                        Demo Candidate (Maya Lin)
                      </button>
                      <button
                        type="button"
                        onClick={() => applyDemoUser('recruiter@define.ai', 'DefineRecruiter2026!')}
                        className="rounded-full border border-[#c5a09b]/45 bg-white px-3 py-1 text-xs font-semibold text-[#281a1c] hover:bg-[#eee5e2] transition-colors cursor-pointer"
                      >
                        Demo Recruiter (Maya Sterling)
                      </button>
                    </div>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-[#aa2630]/35 bg-[#aa2630]/8 px-3.5 py-2.5 text-xs font-medium text-[#aa2630]"
                  >
                    {error}
                  </div>
                )}

                <GradientButton
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={submitting}
                  className="w-full"
                >
                  {submitting
                    ? 'Connecting to Go Backend...'
                    : authModalMode === 'login'
                      ? 'Sign In to Define.ai'
                      : 'Create Account & Continue'}
                </GradientButton>
              </form>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
