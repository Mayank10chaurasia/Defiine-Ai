import {useEffect,useState} from 'react';
import {CheckCircle2} from 'lucide-react';
import {useNavigate,useSearchParams} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import {startGoogleLink,completeGoogleLink} from '../../api/client';
import {DefineLogo} from '../layout/BrandPrimitives';

function GoogleMark({size=22}:{size?:number}){return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.1 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.2-1.2 2.1-2.1 2.9l2.9 2.4c1.7-1.6 2.9-4 2.9-7.6z"/><path fill="#34A853" d="M12 21.5c2.5 0 4.6-.8 6.2-2.3l-2.9-2.4c-.8.5-1.8.9-3.3.9-2.5 0-4.6-1.7-5.4-4l-3.2 2.5c1.5 3 4.7 5.3 8.6 5.3z"/><path fill="#FBBC05" d="M3.6 7.5A9.5 9.5 0 0 0 3.6 16.5l3.2-2.5a5.9 5.9 0 0 1 0-4.2z"/><path fill="#EA4335" d="M3.6 7.5l3.2 2.3C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5c-3.7 0-6.9 2.1-8.4 5z"/></svg>}
const key='defineai_google_link_state';
const read=()=>{try{return sessionStorage.getItem(key)||'';}catch{return '';}};
const clear=()=>{try{sessionStorage.removeItem(key);}catch{}};
export function hasPendingGoogleLink(search:string){
 const q=new URLSearchParams(search);
 return Boolean(read()&&q.get('state')===read()&&(q.has('code')||q.has('error')));
}

export function GoogleConnectedAccount({compact=false}:{compact?:boolean}={}){
 const {user,token}=useAuth();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const preview=import.meta.env.VITE_APPROVED_PREVIEW==='true'&&token?.startsWith('preview-');
 const connect=async()=>{
  if(!token||busy||preview)return;
  setBusy(true);setError('');
  try{
   const data=await startGoogleLink(token);
   if(!data.configured||!data.authUrl)throw new Error('Google sign-in is not configured.');
   const url=new URL(data.authUrl);
   if(url.origin!=='https://accounts.google.com'||!['/o/oauth2/auth','/o/oauth2/v2/auth'].includes(url.pathname))throw new Error('Unexpected Google authorization URL.');
   const state=url.searchParams.get('state');
   if(!state)throw new Error('Unable to initialize the secure connection.');
   sessionStorage.removeItem('defineai_github_link_state');
   sessionStorage.setItem(key,state);
   window.location.assign(url.href);
  }catch(err){clear();setError(err instanceof Error?err.message:'Unable to connect Google.');setBusy(false);}
 };
 if(compact){if(!user||user.googleConnected)return null;return <section className="rounded-lg border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 py-3 text-[var(--ws-text)] hover:bg-[var(--ws-subtle)] transition-colors account-connection-card"><div className="flex items-center gap-3 flex-wrap"><span className="w-10 h-10 shrink-0 grid place-items-center rounded-md bg-white border border-[var(--ws-border)]"><GoogleMark size={24}/></span><div className="flex-1 min-w-[180px]"><h2 className="text-sm font-semibold">Connect your Google account</h2><p className="text-xs mt-1 text-[var(--ws-muted)]">Link Google to your existing Define-Ai account.</p></div><button type="button" className="profile-outline-button inline-flex items-center gap-2" disabled={!token||busy||Boolean(preview)} title={preview?'Account linking requires the live backend.':undefined} onClick={()=>void connect()}><GoogleMark size={16}/>{busy?'Connecting…':'Connect Google'}</button></div>{error&&<p className="profile-error" role="alert">{error}</p>}</section>;}
 return <section className="profile-settings-group">
  
  <div className="profile-security-row"><div className="security-method"><GoogleMark/><div><strong>Google</strong><p>{user?.googleConnected?'Connected':'Connect Google using the same verified email. Sign in again if your session is older than 15 minutes.'}</p></div></div>
   {user?.googleConnected?<span className="security-method" role="status"><CheckCircle2 size={17}/> Connected</span>:<button type="button" className="profile-outline-button" disabled={!token||busy||Boolean(preview)} onClick={()=>void connect()}>{busy?'Connecting…':'Connect Google'}</button>}
  </div>
  {preview&&<p>Account linking requires the live backend.</p>}
  {error&&<p className="profile-error" role="alert">{error}</p>}
 </section>;
}

const pending=new Map<string,Promise<void>>();
export function GoogleLinkCallback(){
 const {user,token,refreshSession}=useAuth();
 const [params]=useSearchParams();
 const navigate=useNavigate();
 const [error,setError]=useState('');
 const code=params.get('code')||'',state=params.get('state')||'',cancelled=params.has('error');
 const destination=user?(user.role==='recruiter'?'/company':'/candidate')+'?tab=settings&section=security':'/login';
 useEffect(()=>{
  if(cancelled||!code||!state||state!==read()||!token||!user||user.verificationPending){
   setError(cancelled?'Google connection was cancelled.':'The connection could not be verified. Start again from Settings.');
   return;
  }
  let active=true;
  let promise=pending.get(state);
  if(!promise){
   const accountID=user.id;
   promise=completeGoogleLink(token,code,state).then(async result=>{
    if(!result.linked||result.user.id!==accountID)throw new Error('The connection did not match your account.');
    const refreshed=await refreshSession();
    if(!refreshed||refreshed.id!==accountID||!refreshed.googleConnected)throw new Error('Unable to refresh the connected account.');
   });
   pending.set(state,promise);
  }
  promise.then(()=>{if(active){pending.delete(state);clear();navigate(destination,{replace:true});}}).catch(err=>{if(active){pending.delete(state);setError(err instanceof Error?err.message:'Unable to connect Google.');}});
  return()=>{active=false;};
 },[code,state,cancelled,token,user?.id,user?.verificationPending,refreshSession,navigate,destination]);
 return <div className="profile-setup-shell first-login-setup"><header className="site-header"><nav className="profile-setup-nav"><DefineLogo/></nav></header><main className="profile-setup-main"><div className="profile-section"><h1>Connecting Google</h1>{error?<><p role="alert">{error}</p><button type="button" className="profile-outline-button" onClick={()=>{clear();navigate(destination,{replace:true});}}>Return to account</button></>:<p role="status">Verifying the connection to your existing account…</p>}</div></main></div>;
}
