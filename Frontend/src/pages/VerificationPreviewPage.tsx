import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { VerificationEmail } from '../components/email/EmailPreview';
import { SAMPLE_VERIFICATION_CODE as SAMPLE_CODE } from '../data/emailTemplates';
import { FormNavbar } from '../components/layout/Navbar';
import { FormFooter } from '../components/layout/Footer';

type VerificationState = 'entry' | 'verifying' | 'verified' | 'expired';
type PreviewTab = 'screen' | 'email';
export function VerificationPreviewPage() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState<PreviewTab>(params.get('tab') === 'email' ? 'email' : 'screen');
  const [state, setState] = useState<VerificationState>(params.get('mode') === 'link' ? 'verifying' : 'entry');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (params.get('mode') === 'link') timer.current = setTimeout(() => setState('verified'), 1350);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, []);
  function chooseState(next: VerificationState) {
    if (timer.current) clearTimeout(timer.current);
    setState(next); setCode(''); setError(''); setNotice('');
  }
  function verify(e: React.FormEvent) {
    e.preventDefault();
    if (code !== SAMPLE_CODE) { setError('That code does not match the sample. Please try again.'); return; }
    startVerification();
  }
  function startVerification() {
    if (timer.current) clearTimeout(timer.current);
    setTab('screen');
    setError(''); setNotice(''); setState('verifying');
    timer.current = setTimeout(() => setState('verified'), 1350);
  }
  function resend() {
    chooseState('entry');
    setNotice('Resend preview. No email has been sent; use the sample code to test this design.');
    requestAnimationFrame(() => input.current?.focus());
  }

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <FormNavbar />
      <main className="verification-review">
        <div className="verification-review-header">
          <div><p className="verify-kicker">Account setup / Design preview</p><h1>Email verification</h1><p>Review the verification experience and email template. This preview does not send email or verify a real account. <Link to="/email-templates/" className="verify-return">Browse all email templates</Link></p></div>
          <div className="verify-preview-tabs" role="group" aria-label="Verification preview type">
            <button type="button" aria-pressed={tab === 'screen'} onClick={() => setTab('screen')}>Verification screen</button>
            <button type="button" aria-pressed={tab === 'email'} onClick={() => setTab('email')}>Verification email</button>
          </div>
        </div>
        {tab === 'screen' ? (
          <div className="verification-layout">
            <aside className="verification-context">
              <div className="verification-context-top">
                <h2>Confirm your email.</h2>
                <p>Complete this step to finish creating your Define.ai account.</p>
              </div>
              <div className="verification-art" aria-hidden="true">
                <svg viewBox="0 0 420 270" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="60" y="95" width="280" height="145" rx="9" fill="#f8f8f7" stroke="#171717" strokeWidth="3"/>
                  <path d="M61 102 200 198 339 102M61 234 158 165M339 234 242 165" stroke="#171717" strokeWidth="2.5" strokeLinejoin="round"/>
                  <rect x="123" y="30" width="160" height="135" rx="7" fill="#fff" stroke="#171717" strokeWidth="3"/>
                  <path d="M147 64h112M147 78h80M147 111h112M147 126h70" stroke="#a5a2a1" strokeWidth="5" strokeLinecap="round"/>
                  <circle cx="280" cy="140" r="39" fill="#aa2630"/><path d="m262 140 12 12 23-26" stroke="white" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M42 55h32M58 39v32M347 46h29M361 32v29M360 202h25" stroke="#aa2630" strokeWidth="2.5" strokeLinecap="round"/>
                </svg>
              </div>
              <div className="verification-context-note"><p>Use the six-digit code or the link in your email. <strong>Both expire after two hours.</strong></p></div>
            </aside>
            <section className="verification-form-panel">
              <div className="verify-state-control" role="group" aria-label="Preview verification state">
                {(['entry', 'verifying', 'verified', 'expired'] as const).map(next => <button key={next} type="button" aria-pressed={state === next} onClick={() => chooseState(next)}>{next === 'entry' ? 'Enter code' : next === 'verified' ? 'Verified' : next === 'expired' ? 'Expired' : 'Verifying'}</button>)}
              </div>
              <div className="verification-form-content" aria-live="polite">
                {state === 'entry' && (
                  <form onSubmit={verify} className="verification-form">
                    <h2>Check your email.</h2>
                    <p>Enter the six-digit code sent to your email address.</p>
                    <label className="login-label" htmlFor="verification-code">Verification code</label>
                    <div className="verify-code-field">
                      <div className="verify-code-cells" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <span key={i} className={i === code.length ? 'verify-code-next' : ''}>{code[i] || '–'}</span>)}</div>
                      <input ref={input} id="verification-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0,6)); setError(''); }} aria-describedby="verification-code-hint" required />
                    </div>
                    <p id="verification-code-hint" className="verify-form-hint">Preview code: {SAMPLE_CODE}. Your real code would be delivered by email.</p>
                    {error && <div className="login-error" role="alert">{error}</div>}
                    <button className="login-submit" type="submit" disabled={code.length !== 6}>Verify email</button>
                    <p className="verify-resend">Didn't receive the email? <button type="button" onClick={resend}>Resend code</button></p>
                    {notice && <p className="verify-form-hint" role="status">{notice}</p>}
                    <Link to="/signup" className="verify-return">Back to registration</Link>
                  </form>
                )}
                {state === 'verifying' && <div className="verify-result"><div className="verify-spinner" aria-hidden="true" /><h2>Verifying your email.</h2><p>Checking the verification request. Please wait a moment.</p><p className="verify-form-hint">This is an animation preview only.</p><button type="button" className="login-submit" onClick={() => chooseState('verified')}>Preview verified state</button></div>}
                {state === 'verified' && <div className="verify-result"><h2>Email verified.</h2><p>Your email is confirmed. You can now continue to your workspace after signing in.</p><p className="verify-form-hint">Demo success state — no real account was verified.</p><Link to="/login" className="hero-cta hero-cta-primary">Continue to login</Link><button type="button" className="verify-return" onClick={() => chooseState('entry')}>Preview again</button></div>}
                {state === 'expired' && <div className="verify-result"><h2>Verification expired.</h2><p>Your code or link is past its two-hour validity. Request a fresh code if your pending account is still available, or register again.</p><button className="login-submit" type="button" onClick={resend}>Request a new code</button><Link to="/signup" className="verify-return">Back to registration</Link></div>}
              </div>
            </section>
          </div>
        ) : (
          <div className="verify-email-preview">
            <div className="verify-email-preview-info"><div><strong>Subject: Verify your Define.ai email address</strong><p>Sample email. The button demonstrates the verification flow without sending an email or verifying a real account.</p></div></div>
            <VerificationEmail onVerifyLink={startVerification} />
          </div>
        )}
      </main>
      <FormFooter />
    </div>
  );
}
