import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Briefcase, Eye, EyeOff, User as UserIcon, X } from 'lucide-react';
import { ApiError } from '../api/client';
import { AuthSplitLayout, getAuthShowcaseConfig } from '../components/auth/AuthSplitLayout';
import { OAuthButtons } from '../components/auth/OAuthButtons';
import { GradientButton } from '../components/layout/BrandPrimitives';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/domain';

export function LoginPage() {
  const { login, loginWithOAuth, user, isAuthenticated, isAuthLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    if (!isAuthLoading && isAuthenticated && user) {
      navigate(user.role === 'recruiter' ? '/company' : '/candidate', {
        replace: true,
      });
    }
  }, [isAuthLoading, isAuthenticated, user, navigate]);

  const initialRole: UserRole =
    searchParams.get('role') === 'candidate' ? 'candidate' : 'recruiter';

  const [role, setRole] = useState<UserRole>(initialRole);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [oauthPromptProvider, setOauthPromptProvider] = useState<'google' | 'github' | null>(null);
  const [oauthRedirecting, setOauthRedirecting] = useState(false);

  const isCompany = role === 'recruiter';
  const showcase = getAuthShowcaseConfig(role);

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

    setSubmitting(true);
    try {
      const signedInUser = await login(trimmedEmail, password, role);
      navigate(signedInUser.role === 'recruiter' ? '/company' : '/candidate');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'oauth_account_google') {
          setOauthPromptProvider('google');
          return;
        }
        if (err.code === 'oauth_account_github') {
          setOauthPromptProvider('github');
          return;
        }
        setError(
          err.status === 0
            ? 'Go backend is not reachable on port 8080 right now.'
            : err.message
        );
      } else {
        setError('Sign in failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout {...showcase}>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#1b141c]">
            Welcome back
          </h1>
          <p className="text-sm text-[#4c3f4e]">
            Sign in to your Define.ai workspace.
          </p>
        </div>

        {/* Role toggle: Company / HR vs Candidate */}
        <div
          role="radiogroup"
          aria-label="Workspace role"
          className="grid grid-cols-2 rounded-full border border-[#bb8dc1]/40 bg-[#f7f3f7] p-1"
        >
          <button
            type="button"
            role="radio"
            aria-checked={isCompany}
            onClick={() => {
              setRole('recruiter');
              setError(null);
            }}
            className={`flex items-center justify-center gap-2 rounded-full py-2.5 px-3 text-xs font-semibold transition-all cursor-pointer ${
              isCompany
                ? 'bg-white text-[#1b141c] shadow-sm'
                : 'text-[#68586a] hover:text-[#1b141c]'
            }`}
          >
            <Briefcase
              className={`h-3.5 w-3.5 ${isCompany ? 'text-[#c81e1e]' : 'text-[#68586a]'}`}
              aria-hidden="true"
            />
            Company / HR
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!isCompany}
            onClick={() => {
              setRole('candidate');
              setError(null);
            }}
            className={`flex items-center justify-center gap-2 rounded-full py-2.5 px-3 text-xs font-semibold transition-all cursor-pointer ${
              !isCompany
                ? 'bg-white text-[#1b141c] shadow-sm'
                : 'text-[#68586a] hover:text-[#1b141c]'
            }`}
          >
            <UserIcon
              className={`h-3.5 w-3.5 ${!isCompany ? 'text-[#c81e1e]' : 'text-[#68586a]'}`}
              aria-hidden="true"
            />
            Candidate
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-sm font-medium text-[#1b141c] mb-1.5"
            >
              Email
            </label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              required
              className="w-full rounded-full border border-[#bb8dc1]/45 bg-[#f7f3f7] px-4 py-3 text-sm text-[#1b141c] placeholder:text-[#68586a]/70 focus:border-[#c81e1e] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-[#1b141c] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                minLength={8}
                required
                className="w-full rounded-full border border-[#bb8dc1]/45 bg-[#f7f3f7] pl-4 pr-11 py-3 text-sm text-[#1b141c] placeholder:text-[#68586a]/70 focus:border-[#c81e1e] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#68586a] hover:text-[#1b141c] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-[#c81e1e]/35 bg-[#c81e1e]/8 px-4 py-2.5 text-xs font-medium text-[#c81e1e]"
            >
              {error}
            </div>
          )}

          <GradientButton
            type="submit"
            variant="primary"
            size="lg"
            disabled={submitting}
            className="w-full"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </GradientButton>
        </form>

        <OAuthButtons
          role={role}
          onSuccess={(u) =>
            navigate(u.role === 'recruiter' ? '/company' : '/candidate')
          }
          onError={(msg) => setError(msg || null)}
        />

        <p className="text-center text-sm text-[#4c3f4e]">
          Don&apos;t have an account?{' '}
          <Link
            to="/signup"
            className="font-semibold text-[#c81e1e] hover:underline"
          >
            Get started
          </Link>
        </p>
      </div>

      {oauthPromptProvider && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="oauth-account-popup-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-[#1b141c]/40 backdrop-blur-xs"
            onClick={() => setOauthPromptProvider(null)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-2xl border border-[#e5dde7] bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="oauth-account-popup-title"
                  className="font-display text-lg font-bold text-[#1b141c]"
                >
                  Use {oauthPromptProvider === 'google' ? 'Google' : 'GitHub'} to sign in
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#4c3f4e]">
                  This account was created using{' '}
                  <span className="font-semibold text-[#1b141c]">
                    {oauthPromptProvider === 'google' ? 'Google' : 'GitHub'}
                  </span>{' '}
                  login, so password sign-in is disabled. Continue with{' '}
                  {oauthPromptProvider === 'google' ? 'Google' : 'GitHub'} to open your workspace.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOauthPromptProvider(null)}
                aria-label="Close popup"
                className="rounded-lg p-1 text-[#68586a] hover:bg-[#f7f3f7] hover:text-[#1b141c] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setOauthPromptProvider(null)}
                className="rounded-lg border border-[#e2dbe4] bg-white px-3.5 py-2 text-xs font-semibold text-[#4c3f4e] hover:bg-[#fafafa] cursor-pointer"
              >
                Cancel
              </button>
              <GradientButton
                type="button"
                variant="primary"
                size="sm"
                disabled={oauthRedirecting}
                onClick={async () => {
                  setOauthRedirecting(true);
                  try {
                    const signedIn = await loginWithOAuth(oauthPromptProvider, role);
                    if (signedIn) {
                      setOauthPromptProvider(null);
                      navigate(
                        signedIn.role === 'recruiter' ? '/company' : '/candidate'
                      );
                    }
                  } catch (e) {
                    setOauthPromptProvider(null);
                    setError(
                      e instanceof ApiError
                        ? e.message
                        : 'Could not start OAuth sign-in.'
                    );
                  } finally {
                    setOauthRedirecting(false);
                  }
                }}
              >
                {oauthRedirecting
                  ? 'Connecting...'
                  : `Continue with ${oauthPromptProvider === 'google' ? 'Google' : 'GitHub'}`}
              </GradientButton>
            </div>
          </div>
        </div>
      )}
    </AuthSplitLayout>
  );
}

export default LoginPage;
