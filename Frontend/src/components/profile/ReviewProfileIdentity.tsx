import {useState,type ReactNode} from 'react';
import {ProfileImageDialog} from './ProfileCover';
export function ReviewProfileIdentity({name,subtitle,cover,avatar,status}:{name:string;subtitle:string;cover:string;avatar:ReactNode;status?:ReactNode}){
 const [showCover,setShowCover]=useState(false);
 return <div className="review-profile-identity"><button type="button" className="review-profile-cover" onClick={()=>setShowCover(true)} aria-label="View full profile banner"><img src={cover} alt="Profile banner"/></button><div className="review-profile-identity-main"><div className="review-profile-avatar">{avatar}</div><div className="review-profile-copy"><small>Candidate profile</small><div className="review-profile-name-line"><div><h2>{name}</h2><p>{subtitle}</p></div>{status}</div></div></div>{showCover&&<ProfileImageDialog src={cover} title="Profile banner" onClose={()=>setShowCover(false)}/>}</div>;
}
