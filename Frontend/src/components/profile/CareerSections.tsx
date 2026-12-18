import {CalendarField} from '../ui/CalendarField';
import { CustomSectionContent, CustomSectionIconView } from "./CustomProfileSections";
import { formatResult } from "../../types/profile";
import { Plus, Pencil, GraduationCap, School, BookOpen, UserRound, Briefcase, Award, Link2, FileText } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Certification, SharedCareerProfile, WorkExperience } from '../../types/profile';
import './career-profile.css';
import { ProfileLinksList } from './ProfileLinks';

const monthLabel = (value?: string) => {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return '';
  return new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(value + '-01T00:00:00Z'));
};

function credentialURL(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* hide invalid links from old or incomplete data */ }
}

export function RecordPencil({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="profile-record-pencil" aria-label={label} title={label} onClick={onClick}><Pencil size={17} aria-hidden="true"/></button>;
}

export function CareerExperience({ entries = [], onEdit }: { entries?: WorkExperience[]; onEdit?: (id: string) => void }) {
  if (!entries.length) return <p className="career-empty">No work experience added yet.</p>;
  const sorted = [...entries].sort((a, b) => b.startMonth.localeCompare(a.startMonth));
  return <ul className="career-entries">{sorted.map(entry => <li key={entry.id}>
    <div className="career-record-copy career-record-with-icon"><Briefcase size={16} aria-hidden="true"/><div><h3>{entry.title}</h3><p>{entry.company}</p>
      {entry.description && <p className="career-entry-description">{entry.description}</p>}
    </div></div>
    <div className="career-record-tail"><span className="career-entry-meta">{monthLabel(entry.startMonth)} – {monthLabel(entry.endMonth) || 'Present'}</span>{onEdit && <RecordPencil label={'Edit '+entry.title} onClick={()=>onEdit(entry.id)}/>}</div>
  </li>)}</ul>;
}

export function CareerCertifications({ entries = [], onEdit }: { entries?: Certification[]; onEdit?: (id: string) => void }) {
  if (!entries.length) return <p className="career-empty">No certifications added yet.</p>;
  return <ul className="career-entries">{entries.map(entry => {
    const href = credentialURL(entry.url);
    return <li key={entry.id}>
      <div className="career-record-copy career-record-with-icon"><Award size={16} aria-hidden="true"/><div><h3>{entry.name}</h3><p>{entry.issuer}</p>
        {href && <a className="career-link" href={href} target="_blank" rel="noopener noreferrer">View credential</a>}
      </div></div>
      <div className="career-record-tail">{entry.issuedMonth && <span className="career-entry-meta">Issued {monthLabel(entry.issuedMonth)}</span>}{onEdit && <RecordPencil label={'Edit '+entry.name} onClick={()=>onEdit(entry.id)}/>}</div>
    </li>;
  })}</ul>;
}

export function SharedCareerDetails({ profile, resume, ownPreview=false }: { profile: SharedCareerProfile; resume?:ReactNode; ownPreview?:boolean }) {
  const sections=(profile.customSections??[]).filter(section=>ownPreview||!section.private);
  const hasLinks=Boolean(profile.links||profile.customLinks?.length);
  return <div className="shared-career-details"><div className="shared-profile-columns" data-aside="true"><div className="shared-career-main">
    <section><h4><UserRound size={18} aria-hidden="true"/> About</h4><p className="shared-about">{profile.about||profile.headline||'No introduction shared.'}</p></section>
    <section><h4><Briefcase size={18} aria-hidden="true"/> Work experience</h4><CareerExperience entries={profile.experience}/></section>
    <section><h4><GraduationCap size={18} aria-hidden="true"/> Education</h4>{profile.education?.length?<div className="shared-education-rows">{profile.education.map(record=>{const Icon=/class\s*10/i.test(record.title)?School:/class\s*12/i.test(record.title)?BookOpen:GraduationCap;return <article key={record.id}><div className="career-record-copy career-record-with-icon"><Icon size={16} aria-hidden="true"/><div><h5>{record.title}</h5><p>{record.institution}</p>{record.status&&<small className="career-entry-meta">{record.status==='completed'?'Completed':record.status==='pursuing'?'In progress':record.status}</small>}</div></div>{record.result&&!record.result.hidden&&record.result.value!=null&&<span className="career-entry-meta">{formatResult(record.result)}</span>}</article>})}</div>:profile.college||profile.degree?<div className="career-education career-record-with-icon"><GraduationCap size={16}/><div><strong>{profile.degree}</strong><p>{profile.college}</p></div></div>:<p className="career-empty">No education shared.</p>}</section>
    <section><h4><Award size={18} aria-hidden="true"/> Certifications</h4><CareerCertifications entries={profile.certifications}/></section>
    {sections.map(section=><section key={section.id}><h4><CustomSectionIconView icon={section.icon} size={18}/>{section.title}</h4><CustomSectionContent section={section}/>{ownPreview&&section.private&&<p className="career-entry-meta">Private · not shared</p>}</section>)}
  </div><aside className="shared-career-aside">{resume??<section><h4><FileText size={18}/> Résumé</h4><p className="career-empty">No résumé shared.</p></section>}<section className="shared-career-links"><h4><Link2 size={18}/> Links &amp; socials</h4>{hasLinks?<ProfileLinksList links={profile.links} customLinks={profile.customLinks}/>:<p className="career-empty">No links shared.</p>}</section></aside></div></div>;
}

export function ExperienceEditor({ entries, onChange, initialRecordId }: { entries: WorkExperience[]; onChange: (entries: WorkExperience[]) => void; initialRecordId?: string }) {
  const [openIds, setOpenIds] = useState<string[]>(() => initialRecordId ? [initialRecordId] : []);
  const open = (id:string) => setOpenIds(ids=>ids.includes(id)?ids:[...ids,id]);
  const add = () => { const entry:WorkExperience = { id: crypto.randomUUID(), title: '', company: '', startMonth: '', endMonth: '', description: '' }; open(entry.id); onChange([...entries,entry]); };
  return <div className="career-editor">
    {!entries.length && <p className="career-empty">Add a job, internship, or contract role.</p>}
    {entries.map((entry, index) => {
      if (!openIds.includes(entry.id)) return <CareerExperience key={entry.id} entries={[entry]} onEdit={open}/>;
      const update = (change: Partial<WorkExperience>) => onChange(entries.map(row => row.id === entry.id ? { ...row, ...change } : row));
      return <fieldset className="career-edit-record" key={entry.id}>
        <legend>{entry.title || 'Position ' + (index + 1)}</legend>
        <div className="profile-grid">
          <label>Job title<input required maxLength={120} value={entry.title} onChange={event => update({ title: event.target.value })}/></label>
          <label>Company<input required maxLength={120} value={entry.company} onChange={event => update({ company: event.target.value })}/></label>
          <label>Start month <span aria-hidden="true">&nbsp;</span><CalendarField required kind="month" min="1900-01" max={entry.endMonth || '2100-12'} value={entry.startMonth} onChange={value=>update({startMonth:value})}/></label>
          <label>End month <span>Leave blank for a current role</span><CalendarField kind="month" min={entry.startMonth || '1900-01'} max="2100-12" value={entry.endMonth ?? ''} onChange={value=>update({endMonth:value})}/></label>
          <label className="profile-full">Description<textarea rows={3} maxLength={1000} value={entry.description ?? ''} onChange={event => update({ description: event.target.value })}/></label>
        </div>
        <button type="button" className="profile-text-button" onClick={() => onChange(entries.filter(row => row.id !== entry.id))}>Remove position</button>
      </fieldset>;
    })}
    <button type="button" className="profile-outline-button" disabled={entries.length >= 20} onClick={add}><Plus size={16} aria-hidden="true"/> Add position</button>
  </div>;
}

export function CertificationEditor({ entries, onChange, initialRecordId }: { entries: Certification[]; onChange: (entries: Certification[]) => void; initialRecordId?: string }) {
  const [openIds, setOpenIds] = useState<string[]>(() => initialRecordId ? [initialRecordId] : []);
  const open = (id:string) => setOpenIds(ids=>ids.includes(id)?ids:[...ids,id]);
  const add = () => { const entry:Certification = { id: crypto.randomUUID(), name: '', issuer: '', issuedMonth: '', url: '' }; open(entry.id); onChange([...entries,entry]); };
  return <div className="career-editor">
    {!entries.length && <p className="career-empty">Add a license or certification you’ve earned.</p>}
    {entries.map((entry, index) => {
      if (!openIds.includes(entry.id)) return <CareerCertifications key={entry.id} entries={[entry]} onEdit={open}/>;
      const update = (change: Partial<Certification>) => onChange(entries.map(row => row.id === entry.id ? { ...row, ...change } : row));
      return <fieldset className="career-edit-record" key={entry.id}>
        <legend>{entry.name || 'Credential ' + (index + 1)}</legend>
        <div className="profile-grid">
          <label>Credential name<input required maxLength={140} value={entry.name} onChange={event => update({ name: event.target.value })}/></label>
          <label>Issuing organization<input required maxLength={120} value={entry.issuer} onChange={event => update({ issuer: event.target.value })}/></label>
          <label>Issued month<CalendarField kind="month" min="1900-01" max="2100-12" value={entry.issuedMonth ?? ''} onChange={value=>update({issuedMonth:value})}/></label>
          <label>Verification URL<input type="url" maxLength={300} value={entry.url ?? ''} onChange={event => update({ url: event.target.value })}/></label>
        </div>
        <button type="button" className="profile-text-button" onClick={() => onChange(entries.filter(row => row.id !== entry.id))}>Remove credential</button>
      </fieldset>;
    })}
    <button type="button" className="profile-outline-button" disabled={entries.length >= 20} onClick={add}><Plus size={16} aria-hidden="true"/> Add certification</button>
  </div>;
}
