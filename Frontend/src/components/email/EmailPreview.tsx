import { DefineLogo } from '../layout/BrandPrimitives';
import { emailTemplates, SAMPLE_VERIFICATION_CODE, type EmailTemplate } from '../../data/emailTemplates';

export function EmailPreview({ template, onAction }: { template: EmailTemplate; onAction: () => void }) {
  return (
    <article className="verify-email-shell" aria-label={template.verification ? 'Verification email preview' : template.label + ' email preview'}>
      <header className="verify-email-header"><DefineLogo size="md" /></header>
      <div className="verify-email-body">
        <h2>{template.title}</h2>
        <p>{template.body}</p>
        {template.verification && (
          <div className="verify-email-code">
            <span className="verify-email-code-label">One-time verification code</span>
            <strong aria-label="Sample verification code">{SAMPLE_VERIFICATION_CODE.slice(0, 3)} {SAMPLE_VERIFICATION_CODE.slice(3)}</strong>
          </div>
        )}
        {template.details && (
          <dl className="email-detail-list">
            {template.details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        )}
        <div className="verify-email-action">
          {template.verification && <p className="verify-email-alt">Alternatively, verify your email using the link below.</p>}
          <button type="button" className="verify-email-link-button" onClick={onAction}>{template.action}</button>
        </div>
        {template.notice && <p className="verify-email-expiry">{template.verification ? <>Both the code and link expire in <strong>2 hours.</strong> Do not share them with anyone.</> : template.notice}</p>}
        <div className="verify-email-signature">Thanks,<br /><strong>The Define.ai team</strong></div>
      </div>
      <footer className="verify-email-footer"><p>{template.footer}</p><span>© 2026 Define.ai</span></footer>
    </article>
  );
}

export function VerificationEmail({ onVerifyLink }: { onVerifyLink: () => void }) {
  return <EmailPreview template={emailTemplates[0]} onAction={onVerifyLink} />;
}
