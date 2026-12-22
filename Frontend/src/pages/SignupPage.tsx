import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Briefcase, Eye, EyeOff, User as UserIcon } from 'lucide-react';
import { ApiError } from '../api/client';
import { AuthSplitLayout, getAuthShowcaseConfig, authComparisonHref, type AuthComparisonOptions } from '../components/auth/AuthSplitLayout';
import { OAuthButtons } from '../components/auth/OAuthButtons';
import { useAuth } from '../context/AuthContext';
import type { AuthUser, UserRole } from '../types/domain';

const pendingOAuthCallbacks = new Map<string, Promise<AuthUser>>();

export function SignupPage({ comparison }: { comparison?: AuthComparisonOptions } = {}) {
  const { register, completeGoogleOAuth, completeGitHubOAuth } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialRole: UserRole =
    searchParams.get('role') === 'candidate' ? 'candidate' : 'recruiter';

  const [role, setRole] = useState<UserRole>(initialRole);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewNotice, setPreviewNotice] = useState('');
  const showPreviewNotice = () => setPreviewNotice('Design comparison only. No account details were submitted.');
  const [submitting, setSubmitting] = useState(false);

  const isCompany = role === 'recruiter';
  const showcase = getAuthShowcaseConfig(role, 'signup');

  useEffect(() => {
    if (comparison) return;
    const oauthError = searchParams.get('error');
    const code = searchParams.get('code');
    const state = searchParams.get('state');

    let provider: 'google' | 'github' = 'google';
    try {
      const storedProvider = window.sessionStorage.getItem('defineai_oauth_provider');
      if (storedProvider === 'github' || storedProvider === 'google') {
        provider = storedProvider;
      } else if (state && state.includes('.')) {
        const encoded = state.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
        const parsed = JSON.parse(atob(encoded)) as { provider?: string };
        if (parsed.provider === 'github') {
          provider = 'github';
        }
      }
    } catch {
      // Ignore storage or state decode errors
    }

    if (oauthError) {
      try {
        window.sessionStorage.removeItem('defineai_oauth_provider');
      } catch {
        // Ignore
      }
      setError(`${provider === 'github' ? 'GitHub' : 'Google'} sign-in was cancelled or denied.`);
      setSearchParams({}, { replace: true });
      return;
    }

    if (!code || !state) {
      return;
    }
    const callbackKey = `${provider}:${code}:${state}`;
    let activePromise = pendingOAuthCallbacks.get(callbackKey);
    if (!activePromise) {
      activePromise =
        provider === 'github'
          ? completeGitHubOAuth(code, state)
          : completeGoogleOAuth(code, state);
      pendingOAuthCallbacks.set(callbackKey, activePromise);
    }

    let cancelled = false;
    setError(null);
    setSubmitting(true);

    activePromise
      .then((signedInUser) => {
        try {
          window.sessionStorage.removeItem('defineai_oauth_provider');
        } catch {
          // Ignore
        }
        if (cancelled) return;
        navigate(
          signedInUser.role === 'recruiter' ? '/company' : '/candidate',
          { replace: true }
        );
      })
      .catch((err) => {
        pendingOAuthCallbacks.delete(callbackKey);
        try {
          window.sessionStorage.removeItem('defineai_oauth_provider');
        } catch {
          // Ignore
        }
        if (cancelled) return;
        if (err instanceof ApiError) {
          setError(
            err.status === 0
              ? 'Go backend is not reachable on port 8080 right now.'
              : err.message
          );
        } else {
          setError(
            `Could not complete ${provider === 'github' ? 'GitHub' : 'Google'} sign-in. Please try again.`
          );
        }
        setSearchParams({}, { replace: true });
        setSubmitting(false);
      });

    return () => {
      cancelled = true;
    };
  }, [comparison, completeGitHubOAuth, completeGoogleOAuth, navigate, searchParams, setSearchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (comparison) { showPreviewNotice(); return; }
    setError(null);

    if (!name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Your passwords do not match. Please check them.');
      return;
    }

    setSubmitting(true);
    try {
      const createdUser = await register({
        name: name.trim(),
        email: trimmedEmail,
        password,
        role,
        company: isCompany ? company.trim() : '',
      });
      navigate(createdUser.role === 'recruiter' ? '/company' : '/candidate', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.status === 0
            ? 'Go backend is not reachable on port 8080 right now.'
            : err.message
        );
      } else {
        setError('Could not create account. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout {...showcase} variant="signup" comparison={comparison}>
      <div className="login-form signup-form">
        <div className="login-intro">
          <h1>{isCompany ? 'Create your team account' : 'Create your account'}</h1>
          <p>{isCompany ? 'Start building your hiring workspace.' : 'Take the next step towards your next role.'}</p>
        </div>

        <div className="login-role-section">
          <p id="signup-role-label" className="login-label">Choose your workspace</p>
          <div role="radiogroup" aria-labelledby="signup-role-label" className="login-roles"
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
            <button type="button" role="radio" data-role="recruiter" aria-label="Company / HR"
              aria-checked={isCompany} tabIndex={isCompany ? 0 : -1}
              onClick={() => { setRole('recruiter'); comparison?.onRoleChange?.('recruiter'); setError(null); }} className="login-role-option">
              <Briefcase size={23} strokeWidth={1.65} aria-hidden="true" />
              <span><strong>Hiring team</strong><small>Find great talent</small></span><span className="login-radio" aria-hidden="true" />
            </button>
            <button type="button" role="radio" data-role="candidate" aria-label="Candidate"
              aria-checked={!isCompany} tabIndex={!isCompany ? 0 : -1}
              onClick={() => { setRole('candidate'); comparison?.onRoleChange?.('candidate'); setError(null); }} className="login-role-option">
              <UserIcon size={23} strokeWidth={1.65} aria-hidden="true" />
              <span><strong>Job seeker</strong><small>Find your next role</small></span><span className="login-radio" aria-hidden="true" />
            </button>
          </div>
        </div>

        <form className="login-fields signup-fields" onSubmit={handleSubmit} noValidate={Boolean(comparison)}>
          <div className={isCompany ? 'signup-two-col' : ''}>
            <div>
              <label htmlFor="signup-name" className="login-label">Full name</label>
              <input id="signup-name" type="text" autoComplete="name" value={name} onChange={e => { setName(e.target.value); setError(null); }}
                placeholder="Your full name" required className="login-input" />
            </div>
            {isCompany && (
              <div>
                <label htmlFor="signup-company" className="login-label">Company name <span className="form-optional">(optional)</span></label>
                <input id="signup-company" type="text" autoComplete="organization" value={company} onChange={e => { setCompany(e.target.value); setError(null); }}
                  placeholder="Your company" className="login-input" />
              </div>
            )}
          </div>
          <div>
            <label htmlFor="signup-email" className="login-label">{isCompany ? 'Work email' : 'Email'}</label>
            <input id="signup-email" type="email" autoComplete="email" value={email} onChange={e => { setEmail(e.target.value); setError(null); }}
              placeholder={isCompany ? 'you@company.com' : 'you@example.com'} required className="login-input" />
          </div>
          <div className="signup-two-col">
            <div>
              <label htmlFor="signup-password" className="login-label">Create password</label>
              <div className="login-password-wrap">
                <input id="signup-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password"
                  value={password} onChange={e => { setPassword(e.target.value); setError(null); }}
                  placeholder="8+ characters" minLength={8} required className="login-input" />
                <button type="button" className="login-password-toggle" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>
                  {showPassword ? <EyeOff size={20} strokeWidth={1.7} aria-hidden="true" /> : <Eye size={20} strokeWidth={1.7} aria-hidden="true" />}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="signup-confirm-password" className="login-label">Confirm password</label>
              <div className="login-password-wrap">
                <input id="signup-confirm-password" type={showConfirmPassword ? 'text' : 'password'} autoComplete="new-password"
                  value={confirmPassword} onChange={e => { setConfirmPassword(e.target.value); setError(null); }}
                  placeholder="Repeat password" minLength={8} required className="login-input" />
                <button type="button" className="login-password-toggle" onClick={() => setShowConfirmPassword(v => !v)} aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'} aria-pressed={showConfirmPassword}>
                  {showConfirmPassword ? <EyeOff size={20} strokeWidth={1.7} aria-hidden="true" /> : <Eye size={20} strokeWidth={1.7} aria-hidden="true" />}
                </button>
              </div>
            </div>
          </div>
          {error && <div role="alert" className="login-error">{error}</div>}
          <button type="submit" disabled={submitting} className="login-submit">{submitting ? 'Creating account…' : 'Create account'}</button>
        </form>

        <div className="login-oauth">
          <OAuthButtons role={role} onPreview={comparison ? showPreviewNotice : undefined} onSuccess={u => navigate(u.role === 'recruiter' ? '/company' : '/candidate', { replace: true })} onError={msg => setError(msg || null)} />
        </div>
        {previewNotice && <p className="auth-review-notice" role="status">{previewNotice}</p>}
        <p className="login-create-account">Already have an account?{' '}<Link to={comparison ? authComparisonHref('login', comparison.layout, role, comparison.size) : `/login?role=${isCompany ? 'company' : 'candidate'}`}>Sign in</Link></p>
      </div>
    </AuthSplitLayout>
  );
}

export default SignupPage;
