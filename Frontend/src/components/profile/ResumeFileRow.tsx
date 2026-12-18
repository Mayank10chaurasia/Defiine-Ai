import {useEffect,useRef,useState} from 'react';
import {Download,FileText} from 'lucide-react';
import {useProfile} from '../../context/ProfileContext';
import {formatBytes,type ProfileFile} from '../../types/profile';
import {ProfileMediaDialog} from './ProfileCover';
import './resume-file-row.css';

export function ResumeFileRow({file,detail='Uploaded',busy=false,onOpen,onDownload}:{file?:ProfileFile;detail?:string;busy?:boolean;onOpen?:()=>void;onDownload?:()=>void}) {
 const content=<><FileText size={22} aria-hidden="true"/><span className="resume-row-copy"><strong>{file?.name||'No résumé uploaded'}</strong><small>{file?`${formatBytes(file.size)} · ${detail}`:'PDF, up to 10 MB'}</small></span></>;
 return <div className="resume-file-row" data-interactive={Boolean(file&&onOpen)}>
  {file&&onOpen?<button type="button" className="resume-row-open" disabled={busy} aria-label={'View résumé '+file.name} onClick={onOpen}>{content}</button>:<div className="resume-row-open">{content}</div>}
  {file&&onDownload&&<button type="button" className="resume-row-download" disabled={busy} onClick={onDownload} aria-label="Download résumé" title="Download résumé"><Download size={19}/></button>}
 </div>;
}

// The file is always fetched through the existing authenticated profile API.
export function OwnResumeFile({disabled=false}:{disabled?:boolean}) {
 const {profile,file,preview}=useProfile();const meta=profile?.resume;
 const [pdf,setPdf]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const objectUrl=useRef(''),revision=useRef(0),pending=useRef(false);
 const close=()=>{if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);objectUrl.current='';setPdf('');};
 useEffect(()=>{revision.current++;pending.current=false;setPdf('');setError('');setBusy(false);return()=>{revision.current++;pending.current=false;if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);objectUrl.current='';};},[meta?.name,meta?.updatedAt]);
 async function open(download:boolean){if(!meta||disabled||pending.current)return;pending.current=true;const current=revision.current;setBusy(true);setError('');try{
  const blob=await file('resume');if(current!==revision.current)return;if(!blob)throw Error('The résumé file is unavailable. Upload a PDF to view it.');
  const url=URL.createObjectURL(new Blob([blob],{type:'application/pdf'}));
  if(download){const a=document.createElement('a');a.href=url;a.download=meta.name;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
  else{if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);objectUrl.current=url;setPdf(url);}
 }catch(e){if(current===revision.current)setError(e instanceof Error?e.message:'Could not open résumé.');}finally{if(current===revision.current){pending.current=false;setBusy(false);}}}
 return <><ResumeFileRow file={meta} detail={preview?'Sample file':'Uploaded'} busy={busy||disabled} onOpen={()=>void open(false)} onDownload={()=>void open(true)}/>{busy&&<p className="profile-muted" role="status">Opening file…</p>}{error&&<p className="profile-error" role="alert">{error}</p>}{pdf&&<ProfileMediaDialog title={meta?.name||'Résumé'} onClose={close}><iframe className="profile-resume-frame" title="Résumé PDF preview" src={pdf}/></ProfileMediaDialog>}</>;
}
