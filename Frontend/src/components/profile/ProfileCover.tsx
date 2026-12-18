import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Image as ImageIcon, UploadCloud, X } from 'lucide-react';
import { useProfile } from '../../context/ProfileContext';
import type { ProfileFileKind } from '../../types/profile';
import candidateCover from '../../assets/editorial/approach-context.webp';
import companyCover from '../../assets/editorial/hiring-workspace-network.webp';

export function useProfileImage(kind: ProfileFileKind, fallback = '') {
  const { profile, file } = useProfile();
  const meta = profile?.[kind];
  const [loaded, setLoaded] = useState<{meta: typeof meta; url: string} | null>(null);
  useEffect(() => {
    let cancelled = false;
    let url = '';
    if (meta) file(kind).then(blob => {
      if (!cancelled && blob) { url = URL.createObjectURL(blob); setLoaded({meta, url}); }
    }).catch(() => {});
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [meta, file, kind]);
  return meta && loaded && loaded.meta === meta ? loaded.url : fallback;
}

export function defaultCover(recruiter: boolean) { return recruiter ? companyCover : candidateCover; }

export function ProfileImageDialog({src, title, onClose}: {src:string; title:string; onClose:()=>void}) {
  return <ProfileMediaDialog title={title} onClose={onClose}><img className="profile-media-full" src={src} alt={title}/></ProfileMediaDialog>;
}

export function ProfileMediaDialog({title, onClose, children}: {title:string; onClose:()=>void; children:ReactNode}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const node = dialog.current; node?.showModal(); return () => { node?.close(); }; }, []);
  return <dialog ref={dialog} className="profile-media-dialog" aria-label={title} onCancel={e=>{e.preventDefault();e.stopPropagation();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
    <div className="profile-media-dialog-inner"><header><h2>{title}</h2><button className="profile-media-close" type="button" aria-label="Close" onClick={onClose}><X size={21}/></button></header>{children}</div>
  </dialog>;
}

export function CoverField({recruiter}: {recruiter:boolean}) {
  const {profile,upload,remove} = useProfile();
  const url = useProfileImage('cover',defaultCover(recruiter));
  const input=useRef<HTMLInputElement>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [view,setView]=useState(false);
  async function choose(f?:File) {
    if (!f || busy) return;
    if (!['image/png','image/jpeg'].includes(f.type) || !f.size || f.size>2*1024*1024) {setError('Choose a PNG or JPEG image up to 2 MB.');return;}
    setBusy(true);setError('');
    try {await upload('cover',f);} catch(e) {setError(e instanceof Error?e.message:'Unable to upload cover.');} finally {setBusy(false);}
  }
  async function reset() {
    setBusy(true);setError('');
    try {await remove('cover');} catch(e) {setError(e instanceof Error?e.message:'Unable to remove cover.');} finally {setBusy(false);}
  }
  return <div className="cover-field">
    <button className="cover-field-preview" type="button" aria-label="View cover banner" onClick={()=>setView(true)}><img src={url} alt="Current cover banner"/></button>
    <p>PNG or JPEG · up to 2 MB. A wide landscape image fits best. The original image remains available to view.</p>
    <div className="cover-field-actions">
      <input hidden type="file" accept="image/png,image/jpeg" ref={input} onChange={e=>{void choose(e.target.files?.[0]);e.target.value='';}}/>
      <button type="button" className="hero-cta hero-cta-primary" disabled={busy} onClick={()=>input.current?.click()}><UploadCloud size={17}/>{busy?'Saving…':profile?.cover?'Replace banner':'Upload banner'}</button>
      {profile?.cover&&<button type="button" className="profile-outline-button" disabled={busy} onClick={()=>void reset()}><ImageIcon size={17}/> Restore default</button>}
    </div>
    {error&&<p role="alert" className="profile-error">{error}</p>}
    {view&&<ProfileImageDialog src={url} title="Cover banner" onClose={()=>setView(false)}/>}
  </div>;
}
