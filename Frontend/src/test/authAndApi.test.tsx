import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { PlatformProvider } from '../context/PlatformContext';
import { Navbar } from '../components/layout/Navbar';
import { CompanyDashboardPage } from '../pages/CompanyDashboardPage';
import { LoginPage } from '../pages/LoginPage';
import { SignupPage } from '../pages/SignupPage';

function renderWithRoutes(initialRoute = '/') {
  return render(
    <AuthProvider>
      <PlatformProvider>
        <MemoryRouter initialEntries={[initialRoute]}>
          <Routes>
            <Route path="/" element={<Navbar />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/company" element={<CompanyDashboardPage />} />
          </Routes>
        </MemoryRouter>
      </PlatformProvider>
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
    });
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
      expect(screen.getAllByRole('button', { name: /Log out/i }).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Log out/i })[0]);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Login$/i })).toBeTruthy();
    });

    expect(fetchMock).toHaveBeenCalled();
  });
});
