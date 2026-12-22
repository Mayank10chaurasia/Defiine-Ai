import {useEffect,useState} from 'react';
import {CheckCircle2} from 'lucide-react';
import {useNavigate,useSearchParams} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import {startGitHubLink,completeGitHubLink} from '../../api/client';
import {DefineLogo} from '../layout/BrandPrimitives';

function GitHubMark({size=22}:{size?:number}){return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.36 6.84 9.71.5.09.68-.22.68-.49 0-.24-.01-.89-.01-1.75-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.05 1.53 1.05.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.31.1-2.72 0 0 .84-.27 2.75 1.05a9.3 9.3 0 0 1 5 0c1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.25 10.25 0 0 0 22 12.23C22 6.58 17.52 2 12 2z"/></svg>}
const key='defineai_github_link_state';
const read=()=>{try{return sessionStorage.getItem(key)||'';}catch{return '';}};
const clear=()=>{try{sessionStorage.removeItem(key);}catch{}};
export function hasPendingGitHubLink(search:string){
 const q=new URLSearchParams(search);
 return Boolean(read()&&q.get('state')===read()&&(q.has('code')||q.has('error')));
}

export function GitHubConnectedAccount({compact=false}:{compact?:boolean}={}){
 const {user,token}=useAuth();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const preview=import.meta.env.VITE_APPROVED_PREVIEW==='true'&&token?.startsWith('preview-');
 const connect=async()=>{
  if(!token||busy||preview)return;
  setBusy(true);setError('');
  try{
   const data=await startGitHubLink(token);
   if(!data.configured||!data.authUrl)throw new Error('GitHub sign-in is not configured.');
   const url=new URL(data.authUrl);
   if(url.origin!=='https://github.com'||url.pathname!=='/login/oauth/authorize')throw new Error('Unexpected GitHub authorization URL.');
   const state=url.searchParams.get('state');
   if(!state)throw new Error('Unable to initialize the secure connection.');
   sessionStorage.removeItem('defineai_google_link_state');
   sessionStorage.setItem(key,state);
   window.location.assign(url.href);
  }catch(err){clear();setError(err instanceof Error?err.message:'Unable to connect GitHub.');setBusy(false);}
 };
 if(compact){if(!user||user.githubConnected)return null;return <section className="rounded-lg border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 py-3 text-[var(--ws-text)] hover:bg-[var(--ws-subtle)] transition-colors account-connection-card"><div className="flex items-center gap-3 flex-wrap"><span className="w-10 h-10 shrink-0 grid place-items-center rounded-md bg-[#24292f] text-white"><GitHubMark size={24}/></span><div className="flex-1 min-w-[180px]"><h2 className="text-sm font-semibold">Connect your GitHub account</h2><p className="text-xs mt-1 text-[var(--ws-muted)]">Link GitHub to your existing Define-Ai account.</p></div><button type="button" className="profile-outline-button inline-flex items-center gap-2" disabled={!token||busy||Boolean(preview)} title={preview?'Account linking requires the live backend.':undefined} onClick={()=>void connect()}><GitHubMark size={16}/>{busy?'Connecting…':'Connect GitHub'}</button></div>{error&&<p className="profile-error" role="alert">{error}</p>}</section>;}
 return <section className="profile-settings-group">
  <header><h2>Connected accounts</h2><p>Use a connected GitHub account to sign in to your existing workspace.</p></header>
  <div className="profile-security-row"><div className="security-method"><GitHubMark/><div><strong>GitHub</strong><p>{user?.githubConnected?'Connected':'Connect a GitHub account with your verified account email.'}</p></div></div>
   {user?.githubConnected?<span className="security-method" role="status"><CheckCircle2 size={17}/> Connected</span>:<button type="button" className="profile-outline-button" disabled={!token||busy||Boolean(preview)} onClick={()=>void connect()}>{busy?'Connecting…':'Connect GitHub'}</button>}
  </div>
  {preview&&<p>Account linking requires the live backend.</p>}
  {error&&<p className="profile-error" role="alert">{error}</p>}
 </section>;
}

const pending=new Map<string,Promise<void>>();
export function GitHubLinkCallback(){
 const {user,token,refreshSession}=useAuth();
 const [params]=useSearchParams();
 const navigate=useNavigate();
 const [error,setError]=useState('');
 const code=params.get('code')||'',state=params.get('state')||'',cancelled=params.has('error');
 const destination=user?(user.role==='recruiter'?'/company':'/candidate')+'?tab=settings&section=security':'/login';
 useEffect(()=>{
  if(cancelled||!code||!state||state!==read()||!token||!user||user.verificationPending){
   setError(cancelled?'GitHub connection was cancelled.':'The connection could not be verified. Start again from Settings.');
   return;
  }
  let active=true;
  let promise=pending.get(state);
  if(!promise){
   const accountID=user.id;
   promise=completeGitHubLink(token,code,state).then(async result=>{
    if(!result.linked||result.user.id!==accountID)throw new Error('The connection did not match your account.');
    const refreshed=await refreshSession();
    if(!refreshed||refreshed.id!==accountID||!refreshed.githubConnected)throw new Error('Unable to refresh the connected account.');
   });
   pending.set(state,promise);
  }
  promise.then(()=>{if(active){pending.delete(state);clear();navigate(destination,{replace:true});}}).catch(err=>{if(active){pending.delete(state);setError(err instanceof Error?err.message:'Unable to connect GitHub.');}});
  return()=>{active=false;};
 },[code,state,cancelled,token,user?.id,user?.verificationPending,refreshSession,navigate,destination]);
 return <div className="profile-setup-shell first-login-setup"><header className="site-header"><nav className="profile-setup-nav"><DefineLogo/></nav></header><main className="profile-setup-main"><div className="profile-section"><h1>Connecting GitHub</h1>{error?<><p role="alert">{error}</p><button type="button" className="profile-outline-button" onClick={()=>{clear();navigate(destination,{replace:true});}}>Return to account</button></>:<p role="status">Verifying the connection to your existing account…</p>}</div></main></div>;
}
