import { useState } from 'react';
import { FileText, AudioLines, ListChecks, ArrowRight, Upload } from 'lucide-react';
import { analyzeResume, runAgentTurn, type ResumeAnalysis } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useProfile } from '../../context/ProfileContext';
import { usePlatform } from '../../context/PlatformContext';
import { GradientButton } from '../layout/BrandPrimitives';
type Mode='extract'|'ats'|'agent';
const modeInfo={extract:{title:'Resume extraction',detail:'Review the information parsed from a PDF before using it.'},ats:{title:'ATS match',detail:'Compare a resume against the requirements of a specific job.'},agent:{title:'Interview agent',detail:'Try a practice conversation before a scheduled interview.'}};
const sampleResult:ResumeAnalysis={name:'Anika Rao',summary:'Software engineering graduate with practical experience building REST APIs and data-driven web applications.',skills:['TypeScript','React','Go','SQL','REST APIs','Git'],education:['B.E. Computer Engineering'],experience:['Software engineering internship · 6 months']};
export function RecruitmentWorkbench({mode}:{mode:Mode}){
 const {token,user}=useAuth();const {profile,preview}=useProfile();const {templates}=usePlatform();
 const [file,setFile]=useState<File|null>(null);
 const [description,setDescription]=useState('');const [role,setRole]=useState('');
 const [result,setResult]=useState<ResumeAnalysis|null>(null);
 const [turns,setTurns]=useState<{speaker:'agent'|'user';text:string}[]>([]);
 const [answer,setAnswer]=useState('');const [complete,setComplete]=useState(false);
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 const run=async()=>{
  if(!token||mode==='agent')return;
  setBusy(true);setError('');setResult(null);
  try{
   if(preview)setResult(mode==='extract'?sampleResult:{...sampleResult,score:78,matchedSkills:['React','REST APIs','SQL'],missingSkills:['Automated integration testing','CI/CD'],recommendations:['Add concrete project outcomes and relevant test experience.']});
   else setResult(await analyzeResume(token,mode,file,description));
  }catch(e){setError(e instanceof Error?e.message:'Analysis could not be completed.');}finally{setBusy(false);}
 };
 const agent=async()=>{
  if(!token)return;
  setError('');setBusy(true);
  const next=turns.length?[...turns,{speaker:'user' as const,text:answer.trim()}]:[];
  try{
   if(preview){
    const responses=['Tell me about a project that demonstrates your experience with this role.','How did you handle a difficult technical problem in that project?','What would you improve if you built it again?','Practice completed. Review your responses and try again when you are ready.'];
    const idx=Math.floor(next.length/2);setTurns([...next,{speaker:'agent',text:responses[Math.min(idx,responses.length-1)]}]);setComplete(idx>=3);
   }else{const response=await runAgentTurn(token,role,next);setTurns([...next,{speaker:'agent',text:response.reply}]);setComplete(Boolean(response.completed));}
   setAnswer('');
  }catch(e){setError(e instanceof Error?e.message:'Agent unavailable.');}finally{setBusy(false);}
 };
 const Icon=mode==='agent'?AudioLines:mode==='ats'?ListChecks:FileText;
 return <section className="workbench">
 <header className="workbench-heading"><div><p>{user?.role==='recruiter'?'Hiring tools':'Career tools'}</p><h1>{modeInfo[mode].title}</h1><span>{modeInfo[mode].detail}</span></div><Icon size={26} aria-hidden="true"/></header>
 {preview&&<aside className="profile-preview-notice"><strong>Design preview</strong><span>Sample results and practice prompts only; no resume is uploaded or analyzed by a live model.</span></aside>}
 {mode==='agent'?<div className="workbench-grid">
  <section className="profile-section"><h2>Practice setup</h2><label>Job role<input value={role} maxLength={160} onChange={e=>setRole(e.target.value)} placeholder="e.g. Software engineer" disabled={!!turns.length}/></label><p>This practice session is separate from recruitment records and does not affect hiring decisions.</p><GradientButton disabled={busy||!role.trim()||!!turns.length} onClick={()=>void agent()}>Start practice <ArrowRight size={16}/></GradientButton>{turns.length>0&&<button type="button" className="profile-outline-button" disabled={busy} onClick={()=>{setTurns([]);setComplete(false);setAnswer('');}}>Restart</button>}</section>
  <section className="profile-section"><h2>Interview conversation</h2><div className="workbench-transcript" aria-live="polite">{turns.length===0?<p>Start a practice session to receive the first question.</p>:turns.map((t,i)=><article key={i} className="workbench-turn"><strong>{t.speaker==='agent'?'Interview agent':'You'}</strong><p>{t.text}</p></article>)}</div>{!!turns.length&&!complete&&<form onSubmit={e=>{e.preventDefault();void agent();}}><label>Your response<textarea rows={4} value={answer} onChange={e=>setAnswer(e.target.value)} maxLength={4000}/></label><GradientButton type="submit" disabled={busy||!answer.trim()}>{busy?'Waiting…':'Send response'}</GradientButton></form>}</section>
 </div>:<div className="workbench-grid">
 <section className="profile-section"><h2>Input document</h2>{user?.role==='candidate'&&profile?.resume&&<p>Saved resume: <strong>{profile.resume.name}</strong>. Select another PDF to analyze that document instead.</p>}<label className="workbench-upload"><Upload size={20}/><span>{file?.name||'Choose a PDF resume'}</span><input type="file" accept="application/pdf,.pdf" onChange={e=>{const f=e.target.files?.[0];if(f&&(f.size>10485760||f.type!=='application/pdf')){setError('Choose a PDF no larger than 10 MB.');return;}setFile(f??null);setError('');}}/></label>
 {mode==='ats'&&<><label>Job reference<select onChange={e=>{const job=templates.find(t=>t.id===e.target.value);setDescription(job?[job.roleTitle,job.description,...(job.requiredSkills??[]),...(job.requirements??[])].filter(Boolean).join('\n'):'');}} defaultValue=""><option value="">Enter a job description</option>{templates.map(t=><option key={t.id} value={t.id}>{t.roleTitle}</option>)}</select></label><label>Job description<textarea rows={6} maxLength={12000} value={description} placeholder="Paste the job's required skills and responsibilities" onChange={e=>setDescription(e.target.value)}/></label></>}
 <GradientButton disabled={busy||(!preview&&!file&&!(user?.role==='candidate'&&profile?.resume))||(mode==='ats'&&!description.trim()&&!preview)} onClick={()=>void run()}>{busy?'Analyzing…':mode==='ats'?'Calculate match':'Extract details'}</GradientButton></section>
 <section className="profile-section"><h2>{mode==='ats'?'Match report':'Parsed information'}</h2>{!result?<p className="workbench-empty">No analysis yet. Select a document to start.</p>:<div className="workbench-results">
 {mode==='ats'&&result.score!==undefined&&<div className="workbench-score"><strong>{result.score}%</strong><span>Match score · Advisory only</span><progress max={100} value={result.score}/></div>}
 {result.name&&<h3>{result.name}</h3>}{result.summary&&<p>{result.summary}</p>}
 {([['Skills',result.skills],['Education',result.education],['Experience',result.experience],['Matched skills',result.matchedSkills],['Missing skills',result.missingSkills],['Recommendations',result.recommendations]] as [string,string[]|undefined][]).filter(([,v])=>v?.length).map(([k,v])=><div className="workbench-result-row" key={k}><h3>{k}</h3><ul>{v?.map((item,i)=><li key={i}>{item}</li>)}</ul></div>)}
 </div>}</section>
 </div>}{error&&<p role="alert" className="profile-error">{error}</p>}
 </section>;
}
