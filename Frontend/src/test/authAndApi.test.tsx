import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { PlatformProvider } from '../context/PlatformContext';
import { ProfileProvider } from '../context/ProfileContext';
import { Navbar } from '../components/layout/Navbar';
import { CompanyDashboardPage } from '../pages/CompanyDashboardPage';
import { FormComparisonPage } from '../pages/FormComparisonPage';
import { LoginPage } from '../pages/LoginPage';
import { SignupPage } from '../pages/SignupPage';
import { FeaturesPage } from '../pages/FeaturesPage';
import App from '../App';

function renderWithRoutes(initialRoute = '/') {
  return render(
    <AuthProvider>
      <ProfileProvider>
      <PlatformProvider>
        <MemoryRouter initialEntries={[initialRoute]}>
          <Routes>
            <Route path="/" element={<Navbar />} />
            <Route path="/features" element={<FeaturesPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/form-comparison" element={<FormComparisonPage />} />
            <Route path="/company" element={<CompanyDashboardPage />} />
          </Routes>
        </MemoryRouter>
      </PlatformProvider>
      </ProfileProvider>
    </AuthProvider>
  );
}

describe('Navbar, LoginPage & SignupPage integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it('renders Login and Get Started in Navbar and navigates to SignupPage', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));

    renderWithRoutes('/');

    const loginBtn = screen.getByRole('button', { name: /^Login$/i });
    const getStartedBtn = screen.getByRole('button', { name: /Get Started/i });
    expect(loginBtn).toBeTruthy();
    expect(getStartedBtn).toBeTruthy();

    fireEvent.click(getStartedBtn);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Create your.*account/i })).toBeTruthy();
      expect(screen.getByRole('navigation', { name: 'Form navigation' })).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
      expect(screen.queryByRole('navigation', { name: 'Primary navigation' })).toBeNull();
      expect(screen.queryByText('Connected recruitment workspace', { exact: true })).toBeNull();
    });
  });

  it('selects Home, Features, and Home again without two active navigation items', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    renderWithRoutes('/');
    const home = screen.getByRole('button', { name: 'Home', exact: true });
    const features = screen.getByRole('button', { name: 'Features', exact: true });
    expect(home).toHaveAttribute('aria-current', 'page');
    expect(features).not.toHaveAttribute('aria-current');
    fireEvent.click(features);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Every part of hiring, connected.' })).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Features', exact: true })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Home', exact: true })).not.toHaveAttribute('aria-current');
    fireEvent.click(screen.getByRole('button', { name: 'Home', exact: true }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'page'));
    expect(screen.getByRole('button', { name: 'Features', exact: true })).not.toHaveAttribute('aria-current');
  });

  it('compares boxed and fullscreen layouts with the same role, without submitting credentials', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    renderWithRoutes('/form-comparison');
    expect(screen.getByRole('main')).toHaveAttribute('data-auth-layout', 'fullscreen');
    fireEvent.click(screen.getByRole('link', { name: 'Original size', exact: true }));
    expect(screen.getByRole('main')).toHaveAttribute('data-auth-size', 'original');
    fireEvent.click(screen.getByRole('radio', { name: 'Candidate' }));
    fireEvent.click(screen.getByRole('link', { name: 'Boxed', exact: true }));
    expect(screen.getByRole('main')).toHaveAttribute('data-auth-layout', 'boxed');
    expect(screen.getByRole('radio', { name: 'Candidate' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.submit(screen.getByLabelText('Email').closest('form')!);
    expect(screen.getByText('Design comparison only. No account details were submitted.')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Register', exact: true }));
    expect(screen.getByRole('radio', { name: 'Candidate' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('main')).toHaveAttribute('data-auth-layout', 'boxed');
    fireEvent.click(screen.getByRole('link', { name: 'Fullscreen', exact: true }));
    expect(screen.getByRole('main')).toHaveAttribute('data-auth-layout', 'fullscreen');
    expect(screen.getByRole('main')).toHaveAttribute('data-auth-size', 'original');
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/auth/login'))).toBe(false);
  });

  it('signs in with demo credentials on LoginPage and transitions Navbar to authenticated badge + Logout', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/login')) {
        return new Response(
          JSON.stringify({
            token: 'test-token-123',
            user: {
              id: 'usr-demo-recruiter',
              name: 'Maya Sterling',
              email: 'recruiter@define.ai',
              role: 'recruiter',
              company: 'Define.ai Talent',
              createdAt: '2026-12-01T08:00:00Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/auth/logout')) {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ error: { code: 'offline', message: 'mock' } }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderWithRoutes('/');

    fireEvent.click(screen.getByRole('button', { name: /^Login$/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Welcome back/i })).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: 'recruiter@define.ai' },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'DefineRecruiter2026!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign in$/i }));

    await waitFor(() => {
      expect(screen.getByTestId('auth-user-badge')).toBeTruthy();
    });
    expect(screen.getByTestId('auth-user-badge').textContent).toContain('Maya');
    fireEvent.click(screen.getByTestId('auth-user-badge'));
    expect(screen.getAllByRole('button', { name: /Log out/i }).length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole('button', { name: /Log out/i })[0]);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Login$/i })).toBeTruthy();
    });

    expect(fetchMock).toHaveBeenCalled();
  });

  it('renders /verify-email without redirect loops or unauthorized profile/application requests for pending users', async () => {
    window.localStorage.setItem('defineai_auth_token_v1', 'pending-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/me')) {
        return new Response(
          JSON.stringify({
            user: {
              id: 'usr-pending',
              name: 'Pending User',
              email: 'pending@example.com',
              role: 'candidate',
              verificationPending: true,
              createdAt: '2026-12-10T00:00:00Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ templates: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(
      <AuthProvider>
        <ProfileProvider>
          <PlatformProvider>
            <MemoryRouter initialEntries={['/verify-email']}>
              <App />
            </MemoryRouter>
          </PlatformProvider>
        </ProfileProvider>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Verify your email\./i })).toBeTruthy();
    });
    const calledUrls = fetchMock.mock.calls.map(([u]) => String(u));
    expect(calledUrls.some((u) => u.includes('/api/profile'))).toBe(false);
    expect(calledUrls.some((u) => u.includes('/api/candidate/applications'))).toBe(false);
  });
});
