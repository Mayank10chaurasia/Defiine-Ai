import { useEffect, useState } from 'react';
import { useOptionalAuth } from '../../context/AuthContext';
import { fetchRecruiterAvatar } from '../../api/client';

export function RecordAvatar({name,applicationId}:{name:string;applicationId?:string}){
 const auth=useOptionalAuth();
 const token=auth?.user?.role==='recruiter'?auth.token:null;
 const identity=token&&applicationId?token+':'+applicationId:'';
 const [photo,setPhoto]=useState<{identity:string;url:string}|null>(null);
 useEffect(()=>{
   setPhoto(null);
   if(!token||!applicationId||token.startsWith('preview-'))return;
   let active=true;
   let url='';
   fetchRecruiterAvatar(token,applicationId).then(blob=>{
     if(active&&blob){url=URL.createObjectURL(blob);setPhoto({identity,url});}
   }).catch(()=>{});
   return()=>{active=false;if(url)URL.revokeObjectURL(url);};
 },[token,applicationId,identity]);
 const src=photo?.identity===identity?photo.url:'';
 return <span className="record-avatar" aria-hidden="true">{src?<img src={src} alt="" style={{width:'100%',height:'100%',objectFit:'cover',borderRadius:'50%'}}/>:name.trim().split(/\s+/).slice(0,2).map(s=>s[0]?.toUpperCase()).join('')||'?'}</span>;
}
