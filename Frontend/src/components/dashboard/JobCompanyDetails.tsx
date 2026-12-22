import { MobileTabSelect } from '../ui/MobileTabSelect';
import {useEffect,useState} from 'react';
import {Building2,Info,Link2} from 'lucide-react';
import {fetchJobCompany,fetchJobCompanyLogo,type JobCompanyProfile} from '../../api/client';
import type {InterviewTemplate} from '../../types/domain';
import {ProfileLinksList} from '../profile/ProfileLinks';
import {defaultCover} from '../profile/ProfileCover';

type CompanyData={data:JobCompanyProfile|null;logo:string;loading:boolean;error:string;retry:()=>void};
export function useJobCompany(jobId:string,token:string,preview:boolean):CompanyData {
 const [state,setState]=useState<{key:string;data:JobCompanyProfile|null;logo:string;loading:boolean;error:string}>({key:'',data:null,logo:'',loading:true,error:''});
 const [retry,setRetry]=useState(0);
 const key=token+':'+jobId+':'+preview;
 useEffect(()=>{
  const controller=new AbortController();let objectURL='';
  setState({key,data:null,logo:'',loading:!!token&&!preview,error:''});
  if(token&&!preview)fetchJobCompany(token,jobId,controller.signal).then(async data=>{
   if(controller.signal.aborted)return;
   setState({key,data,logo:'',loading:false,error:''});
   if(data.hasLogo)try{
    const blob=await fetchJobCompanyLogo(token,jobId,controller.signal);
    if(!controller.signal.aborted){objectURL=URL.createObjectURL(blob);setState(prev=>prev.key===key?{...prev,logo:objectURL}:prev);}
   }catch{/* The real organization name remains visible if its image is unavailable. */}
  }).catch(err=>{if(!controller.signal.aborted)setState({key,data:null,logo:'',loading:false,error:err instanceof Error?err.message:'Company profile unavailable.'});});
  return()=>{controller.abort();if(objectURL)URL.revokeObjectURL(objectURL);};
 },[jobId,token,preview,key,retry]);
 const retryLoad=()=>setRetry(v=>v+1);
 return state.key===key?{...state,retry:retryLoad}:{data:null,logo:'',loading:!!token&&!preview,error:'',retry:retryLoad};
}
export function JobCompanyLogo({logo,name}:{logo:string;name?:string}) {
 const initials=name?.trim().split(/\s+/).slice(0,2).map(s=>s[0]?.toUpperCase()).join('');
 return <span className="job-company-logo">{logo?<img src={logo} alt=""/>:initials||<Building2 size={22} aria-hidden="true"/>}</span>;
}
export function JobCompanyPanel({company}:{company:CompanyData}) {
 const [tab,setTab]=useState<'overview'|'organization'|'links'>('overview');
 const details=company.data?.company;
 return <div className="job-company-content">
  {company.loading?<p role="status">Loading company profile…</p>:company.error?<><p role="alert">{company.error}</p><button type="button" className="profile-outline-button" onClick={company.retry}>Try again</button></>:!details?<p>Company profile is not available for this posting.</p>:<>
   <div className="job-company-identity"><img className="job-company-cover" src={defaultCover(true)} alt=""/><div className="job-company-identity-row"><JobCompanyLogo logo={company.logo} name={company.data?.name}/><div><h2>{company.data?.name||'Hiring organization'}</h2><p>{[details.industry,details.location].filter(Boolean).join(' · ')}</p></div></div></div>
   <MobileTabSelect label="Company profile sections" value={tab} options={([['overview','Overview'],['organization','Organization'],['links','Links & socials']] as const).map(([value,label])=>({value,label}))} onChange={setTab}/>
   <nav className="browse-collection-tabs responsive-desktop-tabs" aria-label="Company profile sections">{([['overview','Overview',Info],['organization','Organization',Building2],['links','Links & socials',Link2]] as const).map(([id,label,Icon])=><button type="button" key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}><Icon size={15}/>{label}</button>)}</nav>
   {tab==='overview'&&<section><h3>About the organization</h3><p>{details.description||'No organization description provided.'}</p></section>}
   {tab!=='links'&&<section><h3>Organization details</h3><dl className="job-company-facts">{[['Industry',details.industry],['Team size',details.size],['Location',details.location],['Address',details.address]].filter(([,value])=>value).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>}
   {tab==='links'&&<section><h3>Links &amp; socials</h3><ProfileLinksList company links={{...details.links,website:details.website}} customLinks={details.customLinks}/></section>}
  </>}
 </div>;
}
// Retain the original public component contract for existing callers.
export function JobCompanyDetails({job,token,preview}:{job:InterviewTemplate;token:string;preview:boolean}){
 const company=useJobCompany(job.id,token,preview);const [expanded,setExpanded]=useState(false);
 return <div className="job-company-profile"><button type="button" className="job-company-toggle" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}><JobCompanyLogo logo={company.logo} name={company.data?.name}/><span><strong>{company.data?.name||'Hiring organization'}</strong><small>View company profile</small></span></button>{expanded&&<JobCompanyPanel company={company}/>}</div>;
}
