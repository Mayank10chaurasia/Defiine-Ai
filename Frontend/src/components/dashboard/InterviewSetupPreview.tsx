import { passedScreening } from '../../utils/screening';
import {CalendarField} from '../ui/CalendarField';
import type {InvitationDelivery} from '../../api/client';
import { SelectDropdown } from '../ui/SelectDropdown';
import { useState, type FormEvent } from 'react';
import { CalendarClock, Video } from 'lucide-react';
import type { CandidateRecord, InterviewTemplate } from '../../types/domain';

interface Props {
  templates: InterviewTemplate[];
  candidates: CandidateRecord[];
  onSchedule: (id: string, startsAt: string, durationMinutes: number,nextRound?:boolean) => Promise<InvitationDelivery>;
  preview: boolean;
  onScheduled?: (message:string)=>void;
}

// Review-only UI: scheduling and agent orchestration remain separate backend services.
export function InterviewSetupPreview({ templates, candidates, onSchedule, preview, onScheduled }: Props) {
  const [roleId, setRoleId] = useState(templates[0]?.id ?? '');
  const [candidateId, setCandidateId] = useState('');
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const [duration, setDuration] = useState('35');
  const [date,setDate]=useState(''),[time,setTime]=useState('');
  const [draft, setDraft] = useState<{ name: string; title: string; date: string; time: string; duration: string;delivery:InvitationDelivery } | null>(null);
  const role = templates.find(t => t.id === roleId&&!t.draft);
  const eligible = candidates.filter(c => c.roleId === roleId && passedScreening(c) && c.status !== 'Rejected' && c.status !== 'Hired');
  const candidate = eligible.find(c => c.id === candidateId);
  const nextRound=Boolean(candidate?.interviewedAt||candidate?.interviewTerminatedAt);
  const round=(candidate?.interviewRound||1)+(nextRound?1:0);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const date = String(form.get('date') ?? '');
    const time = String(form.get('time') ?? '');
    if (!role || !candidate || !date || !time) return;
    const startsAt=new Date(`${date}T${time}`);
    if(!Number.isFinite(startsAt.getTime())||startsAt.getTime()<=Date.now()){setError('Choose a time in the future.');return;}
    setBusy(true);setError('');
    let delivery:InvitationDelivery;
    try{delivery=await onSchedule(candidate.id,startsAt.toISOString(),Number(duration),nextRound);}catch(e){setError(e instanceof Error?e.message:'Unable to schedule interview.');return;}finally{setBusy(false);}
    setDraft({ name: candidate.name, title: role.roleTitle, date, time, duration,delivery });
    onScheduled?.(delivery==='sent'?'Interview scheduled. Email accepted by mail service.':delivery==='failed'?'Interview scheduled. Email delivery failed.':'Interview scheduled.');
  };
  return <section className="profile-section interview-setup-preview" aria-label="Create video interview">
    <header><div className="interview-setup-label"><Video size={17} aria-hidden="true"/> Video interview{preview ? " · Design preview" : ""}</div><h2>Create an interview</h2><p>Choose a role, candidate and time for an AI-led video interview. Only candidates who scored at least 75% in ATS screening are eligible.</p></header>
    <form onSubmit={submit} className="profile-editor">
      <div className="profile-grid">
        <label>Job / interview template<SelectDropdown ariaLabel="Job / interview template" value={roleId} onChange={v=>{setRoleId(v);setCandidateId('');setDraft(null);}} placeholder="Choose a role" options={templates.filter(t=>!t.draft).map(t=>({value:t.id,label:t.roleTitle}))}/></label>
        <label>Candidate<SelectDropdown ariaLabel="Candidate" value={candidateId} onChange={v=>{setCandidateId(v);setDraft(null);}} placeholder={eligible.length?'Select a candidate':'No eligible candidates'} options={eligible.map(c=>({value:c.id,label:`${c.name} · ${c.status}`}))}/></label>
        <label>Interview date<CalendarField name="date" required value={date} onChange={value=>{setDate(value);setDraft(null)}}/></label>
        <label>Start time (local)<CalendarField kind="time" name="time" required value={time} onChange={value=>{setTime(value);setDraft(null)}}/></label>
        <label>Duration<SelectDropdown ariaLabel="Duration" value={duration} onChange={v=>{setDuration(v);setDraft(null);}} options={['20','35','45','60'].map(v=>({value:v,label:v+' minutes'}))}/></label>
        <label>Interview format<input readOnly value="AI-led video call" /></label>
        {candidate&&<label>Interview round<input readOnly value={'Round '+round+(nextRound?' · New round':candidate.interviewSchedule?' · Reschedule':'')}/></label>}
      </div>
      <div className="interview-setup-details"><CalendarClock size={18} aria-hidden="true"/><div><strong>Candidate room</strong><p>Camera and microphone check, fullscreen entry, interview prompts and attention warnings. Completed rounds are retained when another round is scheduled.</p></div></div>
      <div className="profile-actions"><button className="hero-cta hero-cta-primary" type="submit" disabled={!candidate||busy}>{busy?"Scheduling…":nextRound?"Schedule next round":"Schedule interview"}</button></div>
    </form>
    {error&&<p className="profile-error" role="alert">{error}</p>}
    {draft&&<section aria-live="polite" className="interview-invitation-draft"><h3>Interview scheduled</h3><p><strong>{draft.name}</strong> · {draft.title}</p><p>{draft.date} at {draft.time} · {draft.duration} minutes · Video interview</p><p className="profile-muted">{preview?"Saved to the shared demo. No email sent.":draft.delivery==="sent"?"In-app invitation saved. Email accepted by the mail service.":draft.delivery==="failed"?"In-app invitation saved, but email delivery failed. The interview remains scheduled.":"In-app invitation saved. Email delivery is unavailable."}</p></section>}
  </section>;
}
