import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Briefcase, Eye, EyeOff, User as UserIcon, X } from 'lucide-react';
import { ApiError } from '../api/client';
import { AuthSplitLayout, getAuthShowcaseConfig, authComparisonHref, type AuthComparisonOptions } from '../components/auth/AuthSplitLayout';
import { OAuthButtons } from '../components/auth/OAuthButtons';
import { GradientButton } from '../components/layout/BrandPrimitives';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/domain';

export function LoginPage({ comparison }: { comparison?: AuthComparisonOptions } = {}) {
  const { login, loginWithOAuth, user, isAuthenticated, isAuthLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    if (!comparison && !isAuthLoading && isAuthenticated && user) {
      navigate(user.role === 'recruiter' ? '/company' : '/candidate', {
        replace: true,
      });
    }
  }, [comparison, isAuthLoading, isAuthenticated, user, navigate]);

  const initialRole: UserRole =
    searchParams.get('role') === 'candidate' ? 'candidate' : 'recruiter';

  const [role, setRole] = useState<UserRole>(initialRole);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewNotice, setPreviewNotice] = useState('');
  const showPreviewNotice = () => setPreviewNotice('Design comparison only. No account details were submitted.');
  const [submitting, setSubmitting] = useState(false);
  const [oauthPromptProvider, setOauthPromptProvider] = useState<'google' | 'github' | null>(null);
  const [oauthRedirecting, setOauthRedirecting] = useState(false);

  const isCompany = role === 'recruiter';
  const showcase = comparison?getAuthShowcaseConfig(role):{...getAuthShowcaseConfig('recruiter'),eyebrow:'Define.ai',headline:'Your next step starts here.',subheadline:'Sign in to manage your applications or hiring workspace.',highlights:[]};

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (comparison) { showPreviewNotice(); return; }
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
      const signedInUser = await login(trimmedEmail, password);
      navigate(signedInUser.role === 'recruiter' ? '/company' : '/candidate', { replace: true });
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
    <AuthSplitLayout {...showcase} variant="login" comparison={comparison}>
      <div className="login-form">
        <div className="login-intro">
          <h1>Welcome back!</h1>
          <p>Sign in to your workspace and pick up where you left off.</p>
        </div>

        {comparison&&<div className="login-role-section">
          <p className="login-label" id="login-role-label">Choose your workspace</p>
          <div
            role="radiogroup"
            aria-labelledby="login-role-label"
            className="login-roles"
            onKeyDown={(event) => {
              if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
                event.preventDefault();
                const next = isCompany ? 'candidate' : 'recruiter';
                setRole(next);
                comparison?.onRoleChange?.(next);
                setError(null);
                event.currentTarget.querySelector<HTMLButtonElement>(`[data-role="${next}"]`)?.focus();
              }
            }}
          >
            <button
              type="button"
              role="radio"
              data-role="recruiter"
              aria-label="Company / HR"
              aria-checked={isCompany}
              tabIndex={isCompany ? 0 : -1}
              onClick={() => { setRole('recruiter'); comparison?.onRoleChange?.('recruiter'); setError(null); }}
              className="login-role-option"
            >
              <Briefcase size={23} strokeWidth={1.65} aria-hidden="true" />
              <span><strong>Hiring team</strong><small>Find great talent</small></span>
              <span className="login-radio" aria-hidden="true" />
            </button>
            <button
              type="button"
              role="radio"
              data-role="candidate"
              aria-label="Candidate"
              aria-checked={!isCompany}
              tabIndex={!isCompany ? 0 : -1}
              onClick={() => { setRole('candidate'); comparison?.onRoleChange?.('candidate'); setError(null); }}
              className="login-role-option"
            >
              <UserIcon size={23} strokeWidth={1.65} aria-hidden="true" />
              <span><strong>Job seeker</strong><small>Find your next role</small></span>
              <span className="login-radio" aria-hidden="true" />
            </button>
          </div>
        </div>}

        <form onSubmit={handleSubmit} className="login-fields" noValidate={Boolean(comparison)}>
          <div>
            <label htmlFor="login-email" className="login-label">Email</label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(null); }}
              placeholder="you@example.com"
              required
              className="login-input"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="login-label">Password</label>
            <div className="login-password-wrap">
              <input
                id="login-password"
                autoComplete="current-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => { setPassword(e.target.value); setError(null); }}
                placeholder="Enter your password"
                minLength={8}
                required
                className="login-input"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="login-password-toggle"
              >
                {showPassword ? <EyeOff size={21} strokeWidth={1.7} aria-hidden="true" /> : <Eye size={21} strokeWidth={1.7} aria-hidden="true" />}
              </button>
            </div>
            <Link className="login-forgot-password" to="/forgot-password">Forgot password?</Link>
          </div>

          {error && <div role="alert" className="login-error">{error}</div>}

          <button type="submit" disabled={submitting} className="login-submit">
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="login-oauth">
          <OAuthButtons
            role="existing"
            onPreview={comparison ? showPreviewNotice : undefined}
            onSuccess={(u) => navigate(u.role === 'recruiter' ? '/company' : '/candidate', { replace: true })}
            onError={(msg) => setError(msg || null)}
          />
        </div>

        {previewNotice && <p className="auth-review-notice" role="status">{previewNotice}</p>}
        <p className="login-create-account">
          New to Define.ai?{' '}
          <Link to={comparison ? authComparisonHref('register', comparison.layout, role, comparison.size) : '/signup'}>Create an account</Link>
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
            className="fixed inset-0 bg-[#281a1c]/40 backdrop-blur-xs"
            onClick={() => setOauthPromptProvider(null)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-2xl border border-[#e8dcd7] bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="oauth-account-popup-title"
                  className="font-display text-lg font-bold text-[#281a1c]"
                >
                  Use {oauthPromptProvider === 'google' ? 'Google' : 'GitHub'} to sign in
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#514042]">
                  This account was created using{' '}
                  <span className="font-semibold text-[#281a1c]">
                    {oauthPromptProvider === 'google' ? 'Google' : 'GitHub'}
                  </span>{' '}
                  login. Continue with{' '}
                  {oauthPromptProvider === 'google' ? 'Google' : 'GitHub'} to open your workspace.{oauthPromptProvider === 'google' && ' Then open Settings → Security to create a password for the same account.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOauthPromptProvider(null)}
                aria-label="Close popup"
                className="rounded-lg p-1 text-[#705b5d] hover:bg-[#f8f2f0] hover:text-[#281a1c] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setOauthPromptProvider(null)}
                className="rounded-lg border border-[#e5d9d4] bg-white px-3.5 py-2 text-xs font-semibold text-[#514042] hover:bg-[#fcf9f7] cursor-pointer"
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
                    const signedIn = await loginWithOAuth(oauthPromptProvider, 'existing');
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
