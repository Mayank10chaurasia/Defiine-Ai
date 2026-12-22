import { WorkspacePageHeading } from './WorkspacePageHeading';
import { SelectDropdown } from '../ui/SelectDropdown';
import { useState, type FormEvent } from 'react';
import { CheckCircle2, LifeBuoy } from 'lucide-react';
import { ApiError, submitContactMessage } from '../../api/client';
import contactSupport from '../../assets/editorial/contact-support.webp';

export function WorkspaceSupport({name,email,preview}:{name:string;email:string;preview:boolean}) {
  const [topic,setTopic]=useState('Account and access');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [sent,setSent]=useState(false);
  const [error,setError]=useState('');
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!message.trim()||busy)return;
    setBusy(true);setError('');
    try {
      if(!preview) await submitContactMessage({name,email,message:`Topic: ${topic}\n\n${message.trim()}`});
      setSent(true);setMessage('');
    } catch(err) {
      setError(err instanceof ApiError?err.message:'Unable to submit your request. Please try again.');
    } finally {setBusy(false);}
  }
  return <section className="workspace-support" aria-label="Help and support">
    <WorkspacePageHeading section="support" title="How can we help?" description="Get help with your account, applications or hiring workspace."/>
    <article className="workspace-support-card">
      <div className="workspace-support-intro"><h2><LifeBuoy size={19} aria-hidden="true"/>Contact support</h2><p>Share the details of your issue. Your account information is included so our team can assist you.</p><img src={contactSupport} alt=""/><p className="workspace-support-note">Never include passwords or verification codes.</p></div>
      {sent?<div className="workspace-support-confirm" role="status"><CheckCircle2 size={26}/><h3>{preview?'Preview request complete':'Support request received'}</h3><p>{preview?'No real message was sent.':'Your request has been saved for the support team.'}</p><button type="button" className="profile-outline-button" onClick={()=>setSent(false)}>Send another request</button></div>:
      <form onSubmit={submit} className="workspace-support-fields">
        <label>Account email<input value={email} readOnly type="email"/></label>
        <label>Topic<SelectDropdown ariaLabel="Topic" value={topic} onChange={setTopic} options={['Account and access','Job applications','Recruitment workspace','Technical issue','Other'].map(v=>({value:v,label:v}))}/></label>
        <label>How can we help?<textarea value={message} onChange={e=>setMessage(e.target.value)} required maxLength={4000} rows={6} placeholder="Describe what happened and what you need help with."/></label>
        {error&&<p role="alert" className="workspace-support-error">{error}</p>}
        {preview&&<p className="workspace-support-note">Design preview only. No message is sent.</p>}
        <button type="submit" className="workspace-support-submit" disabled={busy||!message.trim()}>{busy?'Sending…':'Send support request'}</button>
      </form>}
    </article>
  </section>;
}
