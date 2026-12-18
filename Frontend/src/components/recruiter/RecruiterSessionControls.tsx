import {useEffect,useState} from 'react';
import {useAuth} from '../../context/AuthContext';
import {usePlatform} from '../../context/PlatformContext';
import {fetchRecruiterSessionControl,controlRecruiterSession,type InterviewControlStatus} from '../../api/client';

export function RecruiterSessionControls({applicationId}:{applicationId:string}){
 const {token}=useAuth();const {refreshFromBackend}=usePlatform();
 const [open,setOpen]=useState(false);
 const [session,setSession]=useState<InterviewControlStatus|null>(null);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const preview=import.meta.env.VITE_APPROVED_PREVIEW==='true'&&token?.startsWith('preview-');
 useEffect(()=>{
  if(!open||!token||preview||busy)return;
  const controller=new AbortController();let pending=false;
  const poll=async()=>{if(pending||controller.signal.aborted)return;pending=true;try{
   const data=await fetchRecruiterSessionControl(token,applicationId,controller.signal);
   if(!controller.signal.aborted){setSession(data.session);setError('');setLoading(false);}
  }catch(err){if(!controller.signal.aborted){setError(err instanceof Error?err.message:'Unable to load session.');setLoading(false);}}finally{pending=false;}};
  void poll();const interval=window.setInterval(()=>void poll(),3000);
  return()=>{controller.abort();window.clearInterval(interval);};
 },[open,token,applicationId,preview,busy]);
 const act=async(action:'pause'|'resume'|'terminate')=>{
  if(!token||!session||busy||preview)return;
  if(action==='terminate'&&!window.confirm('End this interview round permanently? The candidate cannot rejoin it. A new round requires a new invitation.'))return;
  setBusy(true);setError('');
  try{const result=await controlRecruiterSession(token,applicationId,session.id,action);setSession(result.session);if(action==='terminate')await refreshFromBackend();}
  catch(err){setError(err instanceof Error?err.message:'Unable to update interview.');}finally{setBusy(false);}
 };
 return <section className="career-review-panel"><header className="flex items-center justify-between gap-3"><h3>Recruiter session controls</h3><button type="button" className="profile-outline-button" onClick={()=>setOpen(v=>!v)}>{open?'Close':'Open controls'}</button></header>
 {open&&<div className="mt-3 space-y-3">
 {preview?<p>Session controls require a connected interview service.</p>:loading?<p role="status">Checking session…</p>:!session?<p>No session has started for this round.</p>:<>
 <p>Round {session.round} · {session.status==='in_progress'?'In progress':session.status==='paused'?'Paused':session.status==='terminated'?'Ended by recruiter':'Completed'}</p>
 <div className="flex flex-wrap gap-2">{session.status==='in_progress'&&<button type="button" className="profile-outline-button" disabled={busy||Boolean(error)} onClick={()=>void act('pause')}>Pause</button>}{session.status==='paused'&&<button type="button" className="profile-outline-button" disabled={busy||Boolean(error)} onClick={()=>void act('resume')}>Resume</button>}{['in_progress','paused'].includes(session.status)&&<button type="button" className="profile-outline-button" disabled={busy||Boolean(error)} onClick={()=>void act('terminate')}>End round permanently</button>}</div></>}
 {error&&<p role="alert" className="profile-error">{error}</p>}
 <div className="profile-security-row"><div><strong>Live participation</strong><p className="career-empty">Remote video and audio require the interview media service. Session controls remain available without joining a video call.</p></div><button type="button" className="profile-outline-button" disabled>Join video</button></div>
 </div>}
 </section>;
}
