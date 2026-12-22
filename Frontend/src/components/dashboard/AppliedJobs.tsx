import { screeningLabel } from '../../utils/screening';
import { WorkspacePageHeading } from './WorkspacePageHeading';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Briefcase,CalendarClock,Clock,Search,X,ListFilter,FileText} from 'lucide-react';
import type {CandidateRecord,InterviewTemplate} from '../../types/domain';
import {useAuth} from '../../context/AuthContext';
import {applicationEvents,applicationEventLabel,eventDate} from '../../utils/applicationEvents';
import {JobCompanyLogo,useJobCompany} from './JobCompanyDetails';
import {ApplicationEventDetails, ApplicationJourney} from './ApplicationJourney';
import {SelectDropdown} from '../ui/SelectDropdown';
import './application-journey.css';
function lastUpdate(r?:CandidateRecord){return r?applicationEvents(r).map(e=>e.at).filter(a=>a&&Number.isFinite(Date.parse(a))).sort((a,b)=>Date.parse(b)-Date.parse(a))[0]||r.appliedAt:''}
export function applicationStatus(r?:CandidateRecord){
 const screening = screeningLabel(r);
 if (screening) return screening;
 if(!r)return 'Application submitted';if(r.status==='Rejected')return 'Not shortlisted';if(r.status==='Hired')return 'Hired';if(r.interviewTerminatedAt)return 'Interview ended';if(r.interviewSchedule&&!r.interviewedAt)return 'Interview scheduled';if(r.interviewedAt)return 'Interview completed';if(r.status==='Shortlisted')return 'Shortlisted';if(r.status==='Advanced')return 'Moved forward';const events=applicationEvents(r);return applicationEventLabel(events[events.length-1]||{kind:'applied',at:r.appliedAt})}
function message(r?:CandidateRecord){
 if (screeningLabel(r)) return 'Your application is saved. Screening will continue automatically.';
 if(r?.status==='Rejected')return 'Your application did not progress to the next stage for this role. Thank you for your interest.';if(r?.status==='Hired')return 'The hiring team has marked your application as hired.';if(r?.status==='Shortlisted'||r?.status==='Advanced')return 'Your application has progressed to the next stage. This is not a job offer.';return 'Your application is progressing through the employer’s recruitment process.'}
const past=(r?:CandidateRecord)=>r?.status==='Rejected'||r?.status==='Hired';
function ApplicationRow({job,record,date,token,preview,onCompany,onSelect}:{job:InterviewTemplate;record?:CandidateRecord;date?:string;token:string;preview:boolean;onCompany:(id:string,name:string)=>void;onSelect:()=>void}){const company=useJobCompany(job.id,token,preview);useEffect(()=>{if(!company.loading)onCompany(job.id,company.data?.name||'')},[company.loading,company.data?.name,job.id,onCompany]);return <article className="applied-row"><div className="applied-row-main"><div className="applied-top"><JobCompanyLogo logo={company.logo} name={company.data?.name}/><div className="applied-identity"><h3>{job.roleTitle}</h3><p>{[company.data?.name||'Hiring organization',job.location].filter(Boolean).join(' · ')}</p></div></div><p className="applied-message"><i data-tone={record?.status==='Rejected'?'bad':record?.status==='Shortlisted'||record?.status==='Advanced'||record?.status==='Hired'?'good':'neutral'}/>{message(record)}</p><div className="applied-dates"><span className="applied-date"><span>Applied</span> <strong>{eventDate(record?.appliedAt)||date||'—'}</strong></span><span className="applied-date"><span>Last update</span> <strong>{eventDate(lastUpdate(record))||'—'}</strong></span><span className="applied-status" data-stage={applicationStatus(record)===record?.status?record.status:undefined} data-tone={record?.status==='Rejected'?'bad':record?.interviewedAt||record?.status==='Shortlisted'||record?.status==='Advanced'||record?.status==='Hired'?'good':'neutral'}>{applicationStatus(record)}</span></div></div><div className="applied-row-action"><button type="button" className="profile-outline-button" onClick={onSelect}>View status</button></div></article>}
function StatusModal({job,record,date,token,preview,onClose}:{job:InterviewTemplate;record?:CandidateRecord;date?:string;token:string;preview:boolean;onClose:()=>void}) {
 const ref=useRef<HTMLDialogElement>(null);
 const company=useJobCompany(job.id,token,preview);
 useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close()},[]);
 const events=record?applicationEvents(record):[];
 const [selectedIdx,setSelectedIdx]=useState(()=>Math.max(0,events.length-1));
 const activeEvent=events[selectedIdx]??events[events.length-1];
 const isLatest=!events.length||selectedIdx===events.length-1;
 return <dialog ref={ref} className="applied-status-modal revised-application-status" onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===e.currentTarget)onClose()}} aria-label="Application status">
  <header><h2>Application status</h2><button type="button" onClick={onClose} aria-label="Close application status"><X size={21}/></button></header>
  <div className="applied-modal-body">
   <div className="applied-top"><JobCompanyLogo logo={company.logo} name={company.data?.name}/><div className="applied-identity"><h3>{job.roleTitle}</h3><p>{company.data?.name||'Hiring organization'}</p></div></div>
   {record?(
    <>
     <ApplicationEventDetails
      record={record}
      event={activeEvent}
      isLatest={isLatest}
      fallbackStatus={applicationStatus(record)}
      fallbackDate={lastUpdate(record)||date}
      audience="candidate"
     />
     <ApplicationJourney key={record.id} record={record} showCurrentStatus={false} selectedIndex={selectedIdx} onSelectEvent={(_,idx)=>setSelectedIdx(idx)}/>
    </>
   ):(
    <>
     <section className="application-status-summary"><div className="application-status-summary-head"><div><span>Current status</span><h3>{applicationStatus(record)}</h3></div>{date&&<time>{date}</time>}</div><p>{message(record)}</p></section>
     <p>Application timeline is not available yet.</p>
    </>
   )}
  </div>
  <footer><button type="button" className="profile-outline-button" onClick={onClose}>Close</button></footer>
 </dialog>
}
export function AppliedJobs({jobs,records,dates,selectedJob,onSelect,onBrowse}:{jobs:InterviewTemplate[];records:CandidateRecord[];dates:Record<string,string>;selectedJob:InterviewTemplate|null;onSelect:(job:InterviewTemplate|null)=>void;onBrowse:()=>void}){const {token}=useAuth();const preview=import.meta.env.VITE_APPROVED_PREVIEW==='true'&&token?.startsWith('preview-')===true;const [query,setQuery]=useState(''),[filter,setFilter]=useState('all');const [companyNames,setCompanyNames]=useState<Record<string,string>>({});const onCompany=useCallback((id:string,name:string)=>setCompanyNames(prev=>prev[id]===name?prev:{...prev,[id]:name}),[]);const record=(id:string)=>records.find(r=>r.roleId===id);const scheduled=(r?:CandidateRecord)=>!!r?.interviewSchedule&&!r.interviewedAt&&!r.interviewTerminatedAt&&!past(r);const stats=[{label:'Active applications',value:jobs.filter(j=>!past(record(j.id))).length,Icon:Briefcase},{label:'Interview scheduled',value:jobs.filter(j=>scheduled(record(j.id))).length,Icon:CalendarClock},{label:'Past applications',value:jobs.filter(j=>past(record(j.id))).length,Icon:Clock}];const visible=jobs.filter(j=>(filter==='all'||(filter==='active'&&!past(record(j.id)))||(filter==='scheduled'&&scheduled(record(j.id)))||(filter==='past'&&past(record(j.id))))&&(!query.trim()||[j.roleTitle,j.location,j.department,companyNames[j.id]].filter(Boolean).join(' ').toLowerCase().includes(query.trim().toLowerCase())||companyNames[j.id]===undefined));return <section className="applied-page"><WorkspacePageHeading section="applications" title="My applications" description="Follow every application, interview and decision in one place."/><div className="applied-stats">{stats.map(({label,value,Icon})=><div key={label}><p><Icon size={18}/>{label}</p><strong>{value}</strong></div>)}</div><div className="applied-filters"><label className="browse-search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search jobs, companies or locations" aria-label="Search applications"/></label><SelectDropdown ariaLabel="Application status filter" value={filter} options={[{value:'all',label:'All',icon:ListFilter},{value:'active',label:'Active',icon:Briefcase},{value:'scheduled',label:'Interview scheduled',icon:CalendarClock},{value:'past',label:'Past',icon:Clock}]} onChange={setFilter}/></div><div className="applied-list">{visible.length?visible.map(j=><ApplicationRow key={j.id} job={j} record={record(j.id)} date={dates[j.id]} token={token||''} preview={preview} onCompany={onCompany} onSelect={()=>onSelect(j)}/>):<div className="applied-empty"><FileText size={24}/><p>{jobs.length?'No applications in this view.':'You have not applied to any roles yet.'}</p>{!jobs.length&&<button type="button" className="profile-outline-button" onClick={onBrowse}>Browse jobs</button>}</div>}</div>{selectedJob&&<StatusModal job={selectedJob} record={record(selectedJob.id)} date={dates[selectedJob.id]} token={token||''} preview={preview} onClose={()=>onSelect(null)}/>}</section>}
