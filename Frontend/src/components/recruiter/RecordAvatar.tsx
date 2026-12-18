import { useEffect, useState } from 'react';
import { useOptionalAuth } from '../../context/AuthContext';
import { fetchRecruiterSharedFile } from '../../api/client';

export function RecordAvatar({name,applicationId}:{name:string;applicationId?:string}){
 const auth=useOptionalAuth();
 const token=auth?.user?.role==='recruiter'?auth.token:null;
 const identity=token&&applicationId?token+':'+applicationId:'';
 const [photo,setPhoto]=useState<{identity:string;url:string}|null>(null);
 useEffect(()=>{
   if(!token||!applicationId||token.startsWith('preview-'))return;
   const controller=new AbortController();
   let url='';
   fetchRecruiterSharedFile(token,applicationId,'photo',controller.signal).then(blob=>{
     if(!controller.signal.aborted){url=URL.createObjectURL(blob);setPhoto({identity,url});}
   }).catch(()=>{});
   return()=>{controller.abort();if(url)URL.revokeObjectURL(url);};
 },[token,applicationId,identity]);
 const src=photo?.identity===identity?photo.url:'';
 return <span className="record-avatar" aria-hidden="true">{src?<img src={src} alt="" style={{width:'100%',height:'100%',objectFit:'cover',borderRadius:'50%'}}/>:name.trim().split(/\s+/).slice(0,2).map(s=>s[0]?.toUpperCase()).join('')||'?'}</span>;
}
