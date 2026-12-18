import { Link } from 'react-router-dom';
import { DefineLogo } from './BrandPrimitives';

export function Footer() {
  return (
    <footer className="site-footer mt-0">
      <div className="mx-auto w-full max-w-[1600px] px-5 py-14 sm:px-8 lg:px-12 xl:px-16">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-4">
            <Link
              to="/"
              className="inline-flex items-center rounded-full focus-visible:outline-2 focus-visible:outline-[#aa2630]"
              aria-label="Define.ai Home"
            >
              <DefineLogo size="sm" />
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-[#514042]">
              A connected recruitment workspace for hiring teams and job
              seekers. Built around people, structured AI interviews, and
              clearer hiring decisions.
            </p>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="font-sans text-xs font-bold uppercase tracking-[0.08em] text-[#705b5d]">
              Platform
            </h3>
            <ul className="space-y-2.5 text-sm font-medium text-[#514042]">
              <li>
                <Link
                  to="/features"
                  className="hover:text-[#aa2630] transition-colors"
                >
                  Features
                </Link>
              </li>
              <li>
                <Link
                  to="/how-it-works"
                  className="hover:text-[#aa2630] transition-colors"
                >
                  How it works
                </Link>
              </li>
              <li>
                <Link
                  to="/about"
                  className="hover:text-[#aa2630] transition-colors"
                >
                  About us
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="font-sans text-xs font-bold uppercase tracking-[0.08em] text-[#705b5d]">
              Account
            </h3>
            <ul className="space-y-2.5 text-sm font-medium text-[#514042]">
              <li>
                <Link
                  to="/login"
                  className="hover:text-[#aa2630] transition-colors"
                >
                  Login
                </Link>
              </li>
              <li>
                <Link
                  to="/signup"
                  className="hover:text-[#aa2630] transition-colors"
                >
                  Get started
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="font-sans text-xs font-bold uppercase tracking-[0.08em] text-[#705b5d]">
              Contact
            </h3>
            <ul className="space-y-2.5 text-sm font-medium text-[#514042]">
              <li>
                <Link
                  to="/contact"
                  className="footer-contact-link"
                >
                  Get in touch
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-[#c5a09b]/25 pt-6 text-xs font-medium text-[#705b5d] sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Define.ai</p>
          <div className="footer-legal"><Link to="/privacy">Privacy notice</Link><Link to="/terms">Terms of use</Link><Link to="/contact">Support</Link></div>
        </div>
      </div>
    </footer>
  );
}

export function FormFooter() {
  return (
    <footer className="site-footer form-footer">
      <div className="form-footer-inner">
        <Link to="/" className="form-footer-brand" aria-label="Define.ai Home">
          <DefineLogo size="sm" />
        </Link>
        <p>© 2026 Define.ai</p>
        <div className="footer-legal"><Link to="/privacy">Privacy notice</Link><Link to="/terms">Terms of use</Link></div>
      </div>
    </footer>
  );
}
