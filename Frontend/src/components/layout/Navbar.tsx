import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, LogOut, Menu, Sparkles, UserCheck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DefineLogo, GradientButton } from './BrandPrimitives';

interface NavItem {
  label: string;
  to: string;
  hash?: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Home', to: '/' },
  { label: 'Features', to: '/features' },
  { label: 'How it works', to: '/how-it-works' },
  { label: 'About us', to: '/about' },
  { label: 'Contact', to: '/contact' },
];

export function FormNavbar() {
  return (
    <header className="site-header sticky top-0 z-40 w-full">
      <nav aria-label="Form navigation" className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-3 min-h-[64px] px-4 py-2.5 sm:px-8 lg:min-h-[72px] lg:px-12 lg:py-3 xl:px-16">
        <Link to="/" className="shrink-0" aria-label="Define.ai Home">
          <DefineLogo size="md" />
        </Link>
        <Link
          to="/"
          className="form-home-link inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[8px] px-3 py-2 text-sm font-semibold transition-colors sm:px-4 sm:text-base"
        >
          <ArrowLeft size={18} aria-hidden="true" />
          Back to home
        </Link>
      </nav>
    </header>
  );
}

export function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();

  const [mobileOpen, setMobileOpen] = useState(false);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (mobileOpen) {
      wasOpenRef.current = true;
      closeBtnRef.current?.focus();

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          setMobileOpen(false);
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      toggleBtnRef.current?.focus();
    }
  }, [mobileOpen]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.hash]);

  const handleNavClick = (item: NavItem) => {
    setMobileOpen(false);
    const hash = item.hash ?? '';
    if (location.pathname === item.to && location.hash === hash) {
      if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    navigate(item.to + hash);
  };

  const isActive = (item: NavItem) =>
    location.pathname === item.to && (!item.hash || location.hash === item.hash);

  const workspaceRoute = user?.role === 'recruiter' ? '/company' : '/candidate';
  const workspaceLabel = 'Dashboard';

  return (
    <header className="site-header sticky top-0 z-40 w-full">
      <nav
        aria-label="Primary navigation"
        className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-3 min-h-[64px] px-4 py-2.5 sm:px-8 lg:min-h-[72px] lg:px-12 lg:py-3 xl:px-16"
      >
        <Link
          to="/"
          className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-[#aa2630]"
          aria-label="Define.ai Home"
        >
          <DefineLogo size="md" />
        </Link>

        {/* Desktop navigation */}
        <div className="hidden lg:flex items-center gap-1 lg:gap-1.5">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item)}
                className="primary-nav-item px-3 xl:px-4 py-2.5 text-sm xl:text-base font-medium whitespace-nowrap cursor-pointer"
                aria-current={active ? (item.hash ? 'location' : 'page') : undefined}
              >
                <span className="primary-nav-label">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Desktop Auth Actions */}
          <div className="hidden lg:flex items-center gap-2">
            {isAuthenticated && user ? (
              <>
                <Link
                  to={workspaceRoute}
                  className="rounded-[8px] bg-[#eee5e2] border border-[#c5a09b]/40 px-3.5 py-1.5 text-xs font-semibold text-[#281a1c] hover:bg-[#f8f2f0] transition-colors whitespace-nowrap"
                >
                  Dashboard
                </Link>
                <button
                  type="button"
                  data-testid="auth-user-badge"
                  onClick={() => navigate(workspaceRoute)}
                  className="inline-flex items-center gap-2 rounded-full border border-[#c5a09b]/45 bg-[#f8f2f0] px-3 py-1.5 text-xs font-semibold text-[#281a1c] hover:bg-[#eee5e2] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <UserCheck className="h-3.5 w-3.5 text-[#aa2630]" aria-hidden="true" />
                  <span>{user.name.split(' ')[0]}</span>
                  <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#514042] border border-[#c5a09b]/30">
                    {user.role}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  aria-label="Log out"
                  className="inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-semibold text-[#514042] hover:bg-[#f8f2f0] hover:text-[#281a1c] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Logout
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="nav-login rounded-[8px] px-4 py-2.5 min-h-11 text-sm font-semibold text-[#281a1c] hover:bg-[#f8f2f0] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Login
                </button>
                <GradientButton
                  size="md"
                  className="nav-signup min-h-11 whitespace-nowrap"
                  onClick={() => navigate('/signup')}
                >
                  Get Started
                </GradientButton>
              </>
            )}
          </div>

          {/* Mobile menu trigger */}
          <button
            ref={toggleBtnRef}
            type="button"
            className="nav-menu-toggle inline-flex lg:hidden items-center justify-center rounded-[8px] p-2.5 text-[#281a1c] hover:bg-[#eee5e2] transition-colors cursor-pointer"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </nav>

      {/* Mobile accessible modal drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-[#281a1c]/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div
            id="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="site-mobile-drawer fixed right-3 top-3 left-3 rounded-3xl border border-[#c5a09b]/40 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#eee5e2]">
              <DefineLogo size="sm" showSubtitle />
              <button
                ref={closeBtnRef}
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-[8px] p-2 text-[#281a1c] hover:bg-[#eee5e2] transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-1.5">
              {NAV_ITEMS.map((item) => {
                const active = isActive(item);
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleNavClick(item)}
                    className="primary-nav-item w-full text-left px-4 py-3 text-base font-medium cursor-pointer"
                    aria-current={active ? (item.hash ? 'location' : 'page') : undefined}
                  >
                    <span className="primary-nav-label">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-[#eee5e2] flex flex-col gap-3">
              {isAuthenticated && user ? (
                <>
                  <div className="rounded-2xl border border-[#c5a09b]/35 bg-[#f8f2f0] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#281a1c]">{user.name}</span>
                      <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#514042] border border-[#c5a09b]/30">
                        {user.role}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#514042]">{user.email}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <GradientButton
                      size="md"
                      onClick={() => {
                        setMobileOpen(false);
                        navigate(workspaceRoute);
                      }}
                    >
                      {workspaceLabel}
                    </GradientButton>
                    <GradientButton
                      variant="secondary"
                      size="md"
                      onClick={() => {
                        setMobileOpen(false);
                        void logout();
                      }}
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      Logout
                    </GradientButton>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-xs text-[#705b5d]">
                    <Sparkles className="h-4 w-4 text-[#ca4148]" aria-hidden="true" />
                    <span>AI Voice + Candidate Type-to-Speech Studio</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <GradientButton
                      variant="secondary"
                      size="md"
                      onClick={() => {
                        setMobileOpen(false);
                        navigate('/login');
                      }}
                    >
                      Login
                    </GradientButton>
                    <GradientButton
                      size="md"
                      onClick={() => {
                        setMobileOpen(false);
                        navigate('/signup');
                      }}
                    >
                      Get Started
                    </GradientButton>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
