import { WorkspacePageHeading } from './WorkspacePageHeading';
import {useState} from 'react';
import {CalendarClock,CalendarDays,Clock,History,Search} from 'lucide-react';
import type {CandidateRecord,InterviewTemplate} from '../../types/domain';
import {JobCompanyLogo,useJobCompany} from './JobCompanyDetails';
import './candidate-interviews.css';
type Filter='all'|'upcoming'|'history';
type Completed={id:string;roleId:string;roleTitle:string;round:number;overallScore:number;completedAt:string;summary:string;duration?:number};
type Row={id:string;roleId:string;roleTitle:string;department?:string;round:number;at:string;duration?:number;status:string;summary?:string;score?:number;job?:InterviewTemplate};
const dateParts=(value:string)=>{const d=new Date(value);if(!Number.isFinite(d.getTime()))return {day:'—',month:'',label:'Date unavailable',time:''};return {day:d.toLocaleDateString('en-IN',{day:'2-digit',timeZone:'Asia/Kolkata'}),month:d.toLocaleDateString('en-IN',{month:'short',timeZone:'Asia/Kolkata'}),label:d.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}),time:d.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'})+' IST'};};
function InterviewRow({row,token,preview,onJoin,query}:{row:Row;token:string;preview:boolean;onJoin:(job:InterviewTemplate)=>void;query:string}){
 const company=useJobCompany(row.roleId,token,preview);const dates=dateParts(row.at);
 if(query&&!company.loading&&![row.roleTitle,row.department,company.data?.name,row.status,String(row.round),dates.label].filter(Boolean).join(' ').toLowerCase().includes(query))return null;
 return <article className="candidate-interview-row">
  <div className="candidate-interview-main"><div className="candidate-interview-identity"><JobCompanyLogo logo={company.logo} name={company.data?.name}/><div><h3>{row.roleTitle}</h3><p>{[company.data?.name||'Hiring organization',row.department].filter(Boolean).join(' · ')}</p></div></div><p className="candidate-interview-round">Round {row.round} · Video interview</p><p className="candidate-interview-round candidate-interview-status">{row.status}{row.duration!=null&&<> · <Clock size={14} aria-hidden="true"/> {row.duration} min</>}</p>{row.summary&&<p className="candidate-interview-summary">{row.summary}</p>}</div>
  <div className="candidate-interview-timing"><CalendarDays size={15} aria-hidden="true"/>{dates.label} {dates.time&&'· '+dates.time}</div><div className="candidate-interview-actions">{row.job?<button type="button" className="browse-apply-button" onClick={()=>onJoin(row.job!)}>Join interview</button>:row.score!=null?<strong className="candidate-interview-score">{row.score}%</strong>:null}</div>
 </article>;
}
export function CandidateInterviews({filter,onFilter,jobs,records,completed,token,onJoin}:{filter:Filter;onFilter:(filter:Filter)=>void;jobs:InterviewTemplate[];records:CandidateRecord[];completed:Completed[];token:string;onJoin:(job:InterviewTemplate)=>void}){
 const [search,setSearch]=useState('');const preview=import.meta.env.VITE_APPROVED_PREVIEW==='true'&&token.startsWith('preview-');
 const upcoming:Row[]=jobs.flatMap(job=>{const rec=records.find(r=>r.roleId===job.id);if(!rec?.interviewSchedule)return [];return [{id:'upcoming:'+rec.id,roleId:job.id,roleTitle:job.roleTitle,department:job.department,round:rec.interviewRound||1,at:rec.interviewSchedule.startsAt,duration:rec.interviewSchedule.durationMinutes,status:'Interview scheduled',job}];}).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 const history:Row[]=completed.map(rec=>({id:'history:'+rec.id,roleId:rec.roleId,roleTitle:rec.roleTitle,round:rec.round,at:rec.completedAt,status:'Interview completed',duration:rec.duration,summary:rec.summary,score:rec.overallScore}));
 const rows=filter==='all'?[...upcoming,...history]:filter==='upcoming'?upcoming:history;
 const query=search.trim().toLowerCase();
 return <section className="candidate-interviews-page"><WorkspacePageHeading section="interviews" title="Interviews" description="Manage upcoming interviews and view your completed interview history."/>
  <div className="applied-stats candidate-interviews-stats">{[{label:'All interviews',count:upcoming.length+history.length,Icon:CalendarDays},{label:'Upcoming',count:upcoming.length,Icon:CalendarClock},{label:'History',count:history.length,Icon:History}].map(({label,count,Icon})=><div key={label}><p><Icon size={18} aria-hidden="true"/>{label}</p><strong>{count}</strong></div>)}</div>
  <nav className="browse-collection-tabs" aria-label="Interview filters">{([['all','All',upcoming.length+history.length],['upcoming','Upcoming',upcoming.length],['history','History',history.length]] as const).map(([value,label,count])=><button type="button" key={value} aria-pressed={filter===value} onClick={()=>onFilter(value)}>{label}<small>{count}</small></button>)}</nav>
  <label className="browse-search"><Search size={18} aria-hidden="true"/><input type="search" aria-label="Search interviews" placeholder="Search interviews" value={search} onChange={e=>setSearch(e.target.value)}/></label>
  <div className="candidate-interview-list">{rows.length?rows.map(row=><InterviewRow key={row.id} row={row} token={token} preview={preview} onJoin={onJoin} query={query}/>):<p className="candidate-interviews-empty">No interviews in this view.</p>}</div>
 </section>;
}
