import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Menu, Sparkles, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DefineLogo, GradientButton } from './BrandPrimitives';

interface NavItem {
  label: string;
  to: string;
  hash?: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Features', to: '/', hash: '#how-it-works' },
  { label: 'How it works', to: '/how-it-works' },
  { label: 'About us', to: '/about' },
  { label: 'Contact', to: '/contact' },
];

export function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();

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
    if (item.hash) {
      if (location.pathname !== '/') {
        navigate(`/${item.hash}`);
        setTimeout(() => {
          const el = document.querySelector(item.hash!);
          el?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      } else {
        const el = document.querySelector(item.hash);
        el?.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }
    navigate(item.to);
  };

  const isActive = (item: NavItem) => {
    if (item.hash) {
      return location.pathname === '/' && location.hash === item.hash;
    }
    return location.pathname === item.to;
  };

  const workspaceRoute = user?.role === 'recruiter' ? '/company' : '/candidate';
  const workspaceLabel = 'Home';

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#bb8dc1]/30 bg-white/95 backdrop-blur-xl shadow-[0_6px_24px_-18px_rgba(27,20,28,0.18)]">
      <nav
        aria-label="Primary navigation"
        className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-3 px-4 py-3 sm:px-8 lg:px-12 xl:px-16"
      >
        <Link
          to="/"
          className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-[#c81e1e]"
          aria-label="Define.ai Home"
        >
          <DefineLogo size="sm" />
        </Link>

        {/* Desktop navigation */}
        <div className="hidden md:flex items-center gap-1 lg:gap-1.5">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item)}
                className={`rounded-full px-3 lg:px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#ece5eb] text-[#1b141c] font-semibold border border-[#bb8dc1]/40'
                    : 'text-[#4c3f4e] hover:bg-[#f7f3f7] hover:text-[#1b141c] border border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Desktop Auth Actions */}
          <div className="hidden md:flex items-center gap-2">
            {isAuthenticated && user ? (
              <Link
                to={workspaceRoute}
                className="rounded-full bg-[#ece5eb] border border-[#bb8dc1]/40 px-3.5 py-1.5 text-xs font-semibold text-[#1b141c] hover:bg-[#f7f3f7] transition-colors whitespace-nowrap"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="rounded-full px-3.5 py-2 text-sm font-semibold text-[#1b141c] hover:bg-[#f7f3f7] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Login
                </button>
                <GradientButton
                  size="sm"
                  className="whitespace-nowrap"
                  onClick={() => navigate('/signup')}
                >
                  Get Started
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </GradientButton>
              </>
            )}
          </div>

          {/* Mobile menu trigger */}
          <button
            ref={toggleBtnRef}
            type="button"
            className="inline-flex md:hidden items-center justify-center rounded-full p-2 text-[#1b141c] hover:bg-[#ece5eb] transition-colors cursor-pointer"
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
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-[#1b141c]/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div
            id="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="fixed right-3 top-3 left-3 rounded-3xl border border-[#bb8dc1]/40 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#ece5eb]">
              <DefineLogo size="sm" showSubtitle />
              <button
                ref={closeBtnRef}
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-full p-2 text-[#1b141c] hover:bg-[#ece5eb] transition-colors cursor-pointer"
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
                    className={`w-full text-left rounded-2xl px-4 py-3 text-base font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#ece5eb] text-[#1b141c] font-semibold'
                        : 'text-[#4c3f4e] hover:bg-[#f7f3f7]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-[#ece5eb] flex flex-col gap-3">
              {isAuthenticated && user ? (
                <GradientButton
                  size="md"
                  onClick={() => {
                    setMobileOpen(false);
                    navigate(workspaceRoute);
                  }}
                >
                  {workspaceLabel}
                </GradientButton>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-xs text-[#68586a]">
                    <Sparkles className="h-4 w-4 text-[#f03737]" aria-hidden="true" />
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
