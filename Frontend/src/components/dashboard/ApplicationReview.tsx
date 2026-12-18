import {OwnResumeFile} from '../profile/ResumeFileRow';
import { ReviewProfileIdentity } from "../profile/ReviewProfileIdentity";
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X, FileText } from 'lucide-react';
import { useProfile } from '../../context/ProfileContext';
import { useAuth } from '../../context/AuthContext';
import type { InterviewTemplate } from '../../types/domain';
import type { SettingsSection } from '../profile/AccountProfileEditor';
import { jobPostingState } from '../../utils/jobPosting';
import { defaultCover,useProfileImage } from '../profile/ProfileCover';
import { SharedCareerDetails } from '../profile/CareerSections';
import {type CandidateDetails,type SharedCareerProfile,type SharedEducationRecord} from '../../types/profile';
import {JobCompanyLogo,JobCompanyPanel,useJobCompany} from './JobCompanyDetails';
import './browse-jobs.css';
function ownCareer(c?:CandidateDetails):SharedCareerProfile {
 if(!c)return {};
 const education:SharedEducationRecord[]=[{id:'school10',title:'Class 10',institution:c.school,result:c.grade10},{id:'school12',title:'Class 12',institution:c.higherSecondarySchool,result:c.grade12},{id:'ug',title:c.degree||'Undergraduate',institution:c.college,status:c.undergraduateStatus,result:c.graduation}].filter(r=>Boolean(r.institution)||(!r.result?.hidden&&r.result?.value!=null));
 for(const degree of [c.postgraduate,...(c.additionalDegrees??[])])if(degree&&degree.status!=='not_started'&&(degree.name||degree.institution||degree.overall.value!=null))education.push({id:degree.id,title:degree.name||'Degree',institution:degree.institution,status:degree.status,result:degree.overall});
 return {headline:c.headline,about:c.about,location:c.location,experience:c.experience,certifications:c.certifications,customSections:c.customSections,education,links:c.links,customLinks:c.customLinks};
}

export function ApplicationReview({job,name,email,busy,error,onBack,onEdit,onSubmit,onClose}:{job:InterviewTemplate;name:string;email:string;busy:boolean;error:string;onBack:()=>void;onEdit:(section:SettingsSection)=>void;onSubmit:()=>void;inline?:boolean;onClose?:()=>void}){
 const {profile,loading,error:profileError,preview}=useProfile();const {token}=useAuth();const c=profile?.candidate;
 const cover=useProfileImage('cover',defaultCover(false));const photo=useProfileImage('photo');const company=useJobCompany(job.id,token||'',preview);
 const [companyView,setCompanyView]=useState(false);
 const contentRef=useRef<HTMLDivElement>(null);const dialogRef=useRef<HTMLDialogElement>(null);const [confirm,setConfirm]=useState(false);const confirmRef=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(!confirm)return;const node=confirmRef.current;node?.showModal();return()=>node?.close();},[confirm]);
 useEffect(()=>{const node=dialogRef.current;node?.showModal();return()=>{node?.close();};},[]);
 useLayoutEffect(()=>{if(contentRef.current)contentRef.current.scrollTop=0;},[job.id,companyView]);
 const initials=name.trim().split(/\s+/).slice(0,2).map(n=>n[0]?.toUpperCase()).join('');
 return <dialog className="application-review-dialog" ref={dialogRef} aria-label="Review application" onCancel={e=>{e.preventDefault();if(!busy){if(confirm)setConfirm(false);else (onClose||onBack)();}}} onClick={e=>{if(e.target===e.currentTarget&&!busy)(onClose||onBack)();}}><div className="application-review-card"><header className="browse-panel-heading"><div><button type="button" onClick={onBack} disabled={busy}>← Back to role</button><strong>Review application</strong></div><button className="browse-panel-close" aria-label="Close review" type="button" onClick={onClose||onBack} disabled={busy}><X size={18}/></button></header><header className="application-review-company"><JobCompanyLogo logo={company.logo} name={company.data?.name}/><div><strong>{job.roleTitle}</strong><p>{company.data?.name||'Hiring organization'}</p></div><button className="profile-outline-button" type="button" onClick={()=>setCompanyView(v=>!v)}>{companyView?'Back to profile':'View company'} </button></header>
 <div className="application-review-content" ref={contentRef}>{companyView?<JobCompanyPanel company={company}/>:loading?<p role="status">Loading profile…</p>:profileError?<p role="alert">{profileError}</p>:<>
 <ReviewProfileIdentity name={name} subtitle={[c?.headline,c?.location].filter(Boolean).join(' · ')||email} cover={cover} avatar={photo?<img src={photo} alt="Profile photo"/>:initials}/>
 <p className="application-review-privacy">Your profile preview. Only information permitted by your sharing settings is available to the employer.</p>
 <SharedCareerDetails ownPreview profile={ownCareer(c)} resume={<section className="candidate-shared-resume"><h4><FileText size={18}/> Résumé</h4><OwnResumeFile/>{!c?.shareDocuments&&<p className="career-entry-meta">Private · not shared</p>}</section>}/>
 </>}{error&&<p role="alert" className="profile-error">{error}</p>}</div>
 <footer className="application-review-footer"><button type="button" className="profile-outline-button" disabled={busy} onClick={()=>onEdit('basic')}>Edit profile</button><button type="button" className="browse-apply-button" disabled={busy||loading||Boolean(profileError)||jobPostingState(job)!=='active'} onClick={()=>setConfirm(true)}>{jobPostingState(job)==='active'?'Submit application':'Applications closed'}</button></footer></div>
 {confirm&&<dialog ref={confirmRef} className="application-submit-confirmation" aria-label="Submit application?" onCancel={e=>{e.preventDefault();e.stopPropagation();if(!busy)setConfirm(false);}} onClick={e=>{if(e.target===e.currentTarget&&!busy)setConfirm(false);}}><div><h3>Submit application?</h3><p>Submit your application for <strong>{job.roleTitle}</strong>? Your shared profile will be available to the hiring team.</p>{error&&<p role="alert" className="profile-error">{error}</p>}<footer><button type="button" className="profile-outline-button" disabled={busy} onClick={()=>setConfirm(false)}>Back to review</button><button type="button" className="browse-apply-button" disabled={busy||jobPostingState(job)!=='active'} onClick={onSubmit}>{busy?'Submitting…':'Confirm submission'}</button></footer></div></dialog>}
 </dialog>;
}
