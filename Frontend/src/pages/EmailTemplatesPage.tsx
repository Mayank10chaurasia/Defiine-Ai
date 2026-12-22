import { useEffect,useRef,useState } from 'react';
import { X, Maximize2 } from 'lucide-react';
import './email-preview-dialog.css';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FormNavbar } from '../components/layout/Navbar';
import { FormFooter } from '../components/layout/Footer';
import { EmailPreview } from '../components/email/EmailPreview';
import { emailGroups, emailTemplates } from '../data/emailTemplates';

export function EmailTemplatesPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const template = emailTemplates.find(t => t.id === params.get('email')) ?? emailTemplates[0];
  const [actionPreview, setActionPreview] = useState('');
  const [modal,setModal]=useState(false);const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(!modal)return;const node=dialog.current;node?.showModal();return()=>node?.close();},[modal]);
  function sampleAction() {
    if (template.verification) {
      navigate('/verification-preview/?mode=link');
    } else {
      setActionPreview(template.id);
    }
  }
  return (
    <div className="min-h-screen flex flex-col bg-white">
      <FormNavbar />
      <main className="email-library">
        <header className="email-library-intro">
          <div>
            <p className="verify-kicker">Design review / Notifications</p>
            <h1>Email templates</h1>
            <p>Account, application, interview and support messages. Select a message to review its full design.</p>
          </div>
          <Link className="verify-return" to="/verification-preview/">Verification screen</Link>
        </header>
        <div className="email-library-layout">
          <nav className="email-library-nav" aria-label="Email templates">
            <div className="email-library-nav-heading"><strong>All messages</strong><span>{emailTemplates.length} templates</span></div>
            {emailGroups.map(group => (
              <section key={group}>
                <h2>{group}</h2>
                {emailTemplates.filter(t => t.group === group).map(t => (
                  <Link key={t.id} to={'?email=' + t.id} aria-current={t.id === template.id ? 'page' : undefined} onClick={() => setActionPreview('')}>{t.label}</Link>
                ))}
              </section>
            ))}
          </nav>
          <section className="email-library-preview" aria-label="Selected email">
            <dl className="email-library-envelope" aria-label="Email message details">
              <div><dt>From</dt><dd>Define.ai</dd></div>
              <div><dt>To</dt><dd>alex@example.com</dd></div>
              <div><dt>Subject</dt><dd>{template.subject}</dd></div>
            </dl>
            <div className="email-preview-modal-actions"><button type="button" className="profile-outline-button" onClick={()=>setModal(true)}><Maximize2 size={16}/> Open email preview</button></div>
            <EmailPreview template={template} onAction={sampleAction} />
            {actionPreview === template.id && <p role="status" className="email-library-action-note">This is a sample email action. No account data was accessed and no email was sent.</p>}
            <p className="email-library-note">Design preview · Sample names, dates and details. Live delivery and account actions require the connected backend.</p>
          </section>
        </div>
      </main>
      {modal&&<dialog ref={dialog} className="email-preview-dialog" aria-label="Email template preview" onCancel={e=>{e.preventDefault();setModal(false);}} onClick={e=>{if(e.target===e.currentTarget)setModal(false);}}><div className="email-preview-dialog-inner"><header><div><h2>{template.label}</h2><p>{template.subject}</p></div><button type="button" aria-label="Close email preview" onClick={()=>setModal(false)}><X size={20}/></button></header><div className="email-preview-dialog-body"><EmailPreview template={template} onAction={()=>{if(template.verification)setModal(false);sampleAction();}}/>{actionPreview===template.id&&<p className="email-library-action-note" role="status">This is a sample email action. No account data was accessed and no email was sent.</p>}</div><footer><button type="button" className="profile-outline-button" onClick={()=>setModal(false)}>Close</button></footer></div></dialog>}
      <FormFooter />
    </div>
  );
}
