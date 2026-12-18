import {FileText} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {useAuth} from '../../context/AuthContext';
import {fetchRecruiterSharedFile} from '../../api/client';
import type {ProfileFile} from '../../types/profile';
import {ResumeFileRow} from '../profile/ResumeFileRow';
import {ProfileMediaDialog} from '../profile/ProfileCover';

export function SharedCandidateResume({applicationId,file}:{applicationId:string;file:ProfileFile}){
 const {token}=useAuth();const [url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const active=useRef<AbortController|null>(null),objectURL=useRef('');
 const close=()=>{if(objectURL.current)URL.revokeObjectURL(objectURL.current);objectURL.current='';setUrl('');};
 useEffect(()=>{setUrl('');setBusy(false);setError('');return()=>{active.current?.abort();active.current=null;if(objectURL.current)URL.revokeObjectURL(objectURL.current);objectURL.current='';};},[token,applicationId,file.updatedAt,file.name]);
 async function open(download:boolean){if(!token||active.current)return;const controller=new AbortController();active.current=controller;setBusy(true);setError('');try{
  const blob=await fetchRecruiterSharedFile(token,applicationId,'resume',controller.signal);if(controller.signal.aborted)return;
  const next=URL.createObjectURL(blob);
  if(download){const a=document.createElement('a');a.href=next;a.download=file.name;a.click();window.setTimeout(()=>URL.revokeObjectURL(next),1000);}
  else{if(objectURL.current)URL.revokeObjectURL(objectURL.current);objectURL.current=next;setUrl(next);}
 }catch(err){if(!controller.signal.aborted)setError(err instanceof Error?err.message:'Unable to open résumé.');}
 finally{if(active.current===controller){active.current=null;setBusy(false);}}}
 return <section className="candidate-shared-resume"><h4><FileText size={18}/> Résumé</h4><ResumeFileRow file={file} detail="PDF" busy={busy||!token} onOpen={()=>void open(false)} onDownload={()=>void open(true)}/>{error&&<p role="alert" className="profile-error">{error}</p>}{url&&<ProfileMediaDialog title={file.name} onClose={close}><iframe className="profile-resume-frame" src={url} title="Shared candidate résumé" sandbox=""/></ProfileMediaDialog>}</section>;
}
