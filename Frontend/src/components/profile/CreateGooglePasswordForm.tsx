import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { createGooglePassword } from '../../api/client';

export function CreateGooglePasswordForm() {
  const { token, refreshSession } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!token || busy) return;
    setError('');
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    setBusy(true);
    try {
      await createGooglePassword(token, password);
      setPassword(''); setConfirm(''); setSaved(true);
      await refreshSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create password.');
    } finally { setBusy(false); }
  };
  return <form className="login-form mt-5" onSubmit={submit}>
    <h3>Create a password</h3>
    <p>You can continue using Google or sign in using your email and password. Your account and profile stay the same.</p>
    <div><label htmlFor="linked-password" className="login-label">New password</label><div className="login-password-wrap"><input id="linked-password" className="login-input" type={show?'text':'password'} autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" className="login-password-toggle" aria-label={show?'Hide passwords':'Show passwords'} onClick={()=>setShow(v=>!v)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button></div></div>
    <div><label htmlFor="linked-confirm-password" className="login-label">Confirm password</label><input id="linked-confirm-password" className="login-input" type={show?'text':'password'} autoComplete="new-password" minLength={8} maxLength={128} required value={confirm} onChange={e=>setConfirm(e.target.value)}/></div>
    {error && <p role="alert" className="profile-error">{error}</p>}
    {saved && <p role="status">Password saved. You can now sign in with Google or your password.</p>}
    <button className="hero-cta hero-cta-primary" type="submit" disabled={busy||!token||saved}>{busy?'Saving…':'Create password'}</button>
  </form>;
}
