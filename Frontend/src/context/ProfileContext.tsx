import { sampleCareer } from '../data/sampleCareer';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { getAccountProfile, saveAccountProfile, uploadProfileFile, deleteProfileFile, fetchProfileFile } from '../api/client';
import { useAuth } from './AuthContext';
import { emptyProfile, type AccountProfile, type CandidateDetails, type CompanyDetails, type ProfileFileKind } from '../types/profile';

const PREVIEW = import.meta.env.VITE_APPROVED_PREVIEW === 'true';
type ProfileState = { identity: string; profile: AccountProfile | null; loading: boolean; error: string | null };
interface ProfileContextValue {
  profile: AccountProfile | null; loading: boolean; error: string | null;
  preview: boolean; deferred: boolean; defer: () => void; reload: () => void;
  save: (candidate: CandidateDetails | undefined, complete: boolean, company?:CompanyDetails, identity?:{recruiterName?:string;companyName?:string}) => Promise<void>;
  upload: (kind: ProfileFileKind, file: File) => Promise<void>;
  remove: (kind: ProfileFileKind) => Promise<void>;
  file: (kind: ProfileFileKind) => Promise<Blob | null>;
  sample: (kind: ProfileFileKind) => void;
}
const ProfileContext = createContext<ProfileContextValue | null>(null);
const message = (err: unknown) => err instanceof Error ? err.message : 'Unable to update the profile.';
const previewKey = (identity: string) => 'defineai_preview_profile_v2:' + identity;

export function ProfileProvider({children}: {children: ReactNode}) {
  const {user, token, isAuthLoading,refreshSession} = useAuth();
  const identity = user && token ? user.id + ':' + user.role : '';
  const role=user?.role;
  const verificationPending=user?.verificationPending;
  const preview = PREVIEW && (token === 'preview-recruiter' || token === 'preview-candidate');
  const active = useRef(identity);
  active.current = identity;
  const [state, setState] = useState<ProfileState>({identity:'', profile:null, loading:false, error:null});
  const [deferredIdentity,setDeferredIdentity] = useState(()=>sessionStorage.getItem('defineai_profile_deferred')||'');
  const [revision, setRevision] = useState(0);
  const previewFiles = useRef(new Map<string, Blob>());
  const current = state.identity === identity ? state.profile : null;
  const loading = Boolean(identity) && (state.identity !== identity || state.loading);
  const error = state.identity === identity ? state.error : null;

  useEffect(() => {
    if (!identity || !role || !token || isAuthLoading || verificationPending) {
      setState({identity:'',profile:null,loading:false,error:null});
      if(!isAuthLoading){setDeferredIdentity('');sessionStorage.removeItem('defineai_profile_deferred');}
      previewFiles.current.clear();
      return;
    }
    let cancelled = false;
    setState({identity,profile:null,loading:true,error:null});
    if (preview) {
      let data = emptyProfile(role);
      try {
        if (token === 'preview-candidate' && data.candidate) data.candidate = { ...data.candidate, ...sampleCareer, shareCareerProfile: true };
        const raw = sessionStorage.getItem(previewKey(identity));
        if (raw) { const saved = JSON.parse(raw) as AccountProfile; if (saved.role === role) data = saved; }
      } catch { /* optional demo persistence */ }
      setState({identity,profile:data,loading:false,error:null});
    } else {
      getAccountProfile(token).then(({profile}) => {
        if (!cancelled) setState({identity,profile,loading:false,error:null});
      }).catch(err => {
        if (!cancelled) setState({identity,profile:null,loading:false,error:message(err)});
      });
    }
    return () => { cancelled = true; };
  }, [identity, role, verificationPending, token, preview, isAuthLoading, revision]);

  const apply = (next: AccountProfile) => {
    if (active.current !== identity) return;
    if (preview) {
      try { sessionStorage.setItem(previewKey(identity), JSON.stringify(next)); } catch { /* demo remains usable */ }
    }
    setState({identity,profile:next,loading:false,error:null});
  };
  const save = async (candidate: CandidateDetails | undefined, complete: boolean, company?:CompanyDetails, accountIdentity?:{recruiterName?:string;companyName?:string}) => {
    if (!token || !current) throw new Error('Profile is not ready.');
    if (preview) {
      if (complete && !(current.role === 'candidate' ? current.resume : current.logo)) throw new Error('Upload the required file to complete setup.');
      apply({...current, candidate: candidate??current.candidate, company: company??current.company, completed: current.completed || complete, updatedAt:new Date().toISOString()});
    } else {
      apply((await saveAccountProfile(token,candidate,complete,company,accountIdentity)).profile);
      if(accountIdentity) await refreshSession();
    }
  };
  const upload = async (kind: ProfileFileKind, file: File) => {
    if (!current || !token || (kind === 'cover' ? !['candidate','recruiter'].includes(current.role) : kind === 'logo' ? current.role !== 'recruiter' : current.role !== 'candidate')) throw new Error('Incorrect account role.');
    const image = kind !== 'resume';
    const types = image ? ['image/png','image/jpeg'] : ['application/pdf'];
    if (!types.includes(file.type)) throw new Error(image ? 'Choose a PNG or JPEG image.' : 'Choose a PDF resume.');
    const max = (image ? 2 : 10) * 1024 * 1024;
    if (!file.size || file.size > max) throw new Error('File must be no larger than ' + (image ? '2 MB.' : '10 MB.'));
    if (preview) {
      if(image){
        const data=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(Error('Could not read logo.'));r.readAsDataURL(file);});
        sessionStorage.setItem(previewKey(identity)+':'+kind,data);
      }
      previewFiles.current.set(identity+':'+kind,file);
      apply({...current,[kind]:{ name:file.name, contentType:file.type, size:file.size, updatedAt:new Date().toISOString() }});
    } else apply((await uploadProfileFile(token,kind,file)).profile);
  };
  const remove = async (kind: ProfileFileKind) => {
    if (!current || !token) throw new Error('Profile is not ready.');
    if (preview) {
      sessionStorage.removeItem(previewKey(identity)+':'+kind);
      previewFiles.current.delete(identity+':'+kind);
      apply({...current, [kind]:undefined, completed:kind==='photo'||kind==='cover'?current.completed:false});
    } else apply((await deleteProfileFile(token,kind)).profile);
  };
  const file = useCallback(async (kind: ProfileFileKind) => {
    if (!token) return null;
    if (preview) {
      const memory=previewFiles.current.get(identity+':'+kind);
      if(memory)return memory;
      const data=sessionStorage.getItem(previewKey(identity)+':'+kind);
      return data?.startsWith('data:image/') ? (await fetch(data)).blob() : null;
    }
    return fetchProfileFile(token,kind);
  }, [identity, token, preview]);
  const sample = (kind: ProfileFileKind) => {
    if (!preview || !current || kind !== 'resume') return;
    previewFiles.current.delete(identity+':resume');
    apply({...current,resume:{name:'sample-resume.pdf',contentType:'application/pdf',size:186421,updatedAt:new Date().toISOString()}});
  };
  return <ProfileContext.Provider value={{profile:current,loading,error,preview,deferred:deferredIdentity===identity,
    defer:()=>{setDeferredIdentity(identity);sessionStorage.setItem('defineai_profile_deferred',identity);},reload:()=>setRevision(x=>x+1),save,upload,remove,file,sample}}>{children}</ProfileContext.Provider>;
}
export function useProfile() {
  const value = useContext(ProfileContext);
  if (!value) throw new Error('ProfileProvider is required.');
  return value;
}
