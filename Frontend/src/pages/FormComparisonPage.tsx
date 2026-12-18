import { Link, useSearchParams } from 'react-router-dom';
import { authComparisonHref, type AuthReviewLayout, type AuthReviewSize } from '../components/auth/AuthSplitLayout';
import { LoginPage } from './LoginPage';
import { SignupPage } from './SignupPage';
import type { UserRole } from '../types/domain';

export function FormComparisonPage() {
  const [params, setParams] = useSearchParams();
  const form = params.get('form') === 'register' ? 'register' : 'login';
  const layout: AuthReviewLayout = params.get('layout') === 'boxed' ? 'boxed' : 'fullscreen';
  const size: AuthReviewSize = params.get('size') === 'original' ? 'original' : 'current';
  const role: UserRole = params.get('role') === 'candidate' ? 'candidate' : 'recruiter';
  const toolbar = (
    <section className="auth-review-toolbar" aria-label="Form design comparison">
      <div className="auth-review-description">
        <strong>Form comparison</strong>
        <p>Compare layout and size with the same form and artwork. Authentication is disabled in this preview.</p>
      </div>
      <nav className="auth-review-switches" aria-label="Choose a form and layout">
        <div className="auth-review-toggle" role="group" aria-label="Form">
          <Link to={authComparisonHref('login', layout, role, size)} aria-current={form === 'login' ? 'page' : undefined}>Login</Link>
          <Link to={authComparisonHref('register', layout, role, size)} aria-current={form === 'register' ? 'page' : undefined}>Register</Link>
        </div>
        <div className="auth-review-toggle" role="group" aria-label="Layout">
          <Link to={authComparisonHref(form, 'fullscreen', role, size)} aria-current={layout === 'fullscreen' ? 'page' : undefined}>Fullscreen</Link>
          <Link to={authComparisonHref(form, 'boxed', role, size)} aria-current={layout === 'boxed' ? 'page' : undefined}>Boxed</Link>
        </div>
        <div className="auth-review-toggle" role="group" aria-label="Form size">
          <Link to={authComparisonHref(form, layout, role, 'current')} aria-current={size === 'current' ? 'page' : undefined}>Current size</Link>
          <Link to={authComparisonHref(form, layout, role, 'original')} aria-current={size === 'original' ? 'page' : undefined}>Original size</Link>
        </div>
      </nav>
    </section>
  );
  const comparison = { layout, size, toolbar, onRoleChange: (next: UserRole) => {
    const updated = new URLSearchParams(params);
    updated.set('role', next === 'candidate' ? 'candidate' : 'company');
    setParams(updated, { replace: true });
  } };
  return form === 'register' ? <SignupPage comparison={comparison} /> : <LoginPage comparison={comparison} />;
}
