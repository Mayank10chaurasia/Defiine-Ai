import { MobileTabSelect } from '../ui/MobileTabSelect';
import { WorkspacePageHeading } from '../dashboard/WorkspacePageHeading';
import { OwnResumeFile } from './ResumeFileRow';
import {CalendarField} from '../ui/CalendarField';
import { GoogleConnectedAccount } from "./GoogleConnectedAccount";
import { CustomSectionsEditor, CustomSectionContent, CustomSectionIconView, customIcons } from "./CustomProfileSections";
import { sampleCareer } from '../../data/sampleCareer';
import { CareerCertifications, CareerExperience, CertificationEditor, ExperienceEditor, RecordPencil } from './CareerSections';
import { SelectDropdown } from '../ui/SelectDropdown';
import {PhotoField,ImageFraming} from './ImageFraming';
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { BadgeCheck, Bell, Briefcase, Building2, CalendarClock, ChartNoAxesColumn, CheckCircle2, Circle, FileText, GraduationCap, School, BookOpen, Image as ImageIcon, Link2, Shield, SlidersHorizontal, UploadCloud, PanelLeft, Pencil, Plus, Trash2, UserRound, Video, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { GitHubConnectedAccount } from './GitHubConnectedAccount';
import { CreateGooglePasswordForm } from './CreateGooglePasswordForm';
import { LinksEditor, ProfileLinksList } from './ProfileLinks';
import { useProfile } from '../../context/ProfileContext';
import { emptyCandidate, emptyCompany, emptyResult, newDegree, formatBytes, formatResult, gradeLimit, type AcademicResult, type CandidateDetails, type CompanyDetails, type DegreeRecord, type DegreeStatus, type GradeUnit, type ProfileFileKind } from '../../types/profile';
import './profile.css';
import './profile-identity.css';
import candidatePlaceholder from '../../assets/editorial/lobby-voice-portrait.webp';
import { getAdaptiveArtPair } from '../../assets/themeAdaptiveArt';
import candidateSetupArt from '../../assets/editorial/signup-candidate.webp';
import recruiterSetupArt from '../../assets/editorial/signup-hiring.webp';
import { CoverField, ProfileImageDialog, ProfileMediaDialog, defaultCover, useProfileImage } from './ProfileCover';

const sampleCandidate = (): CandidateDetails => ({
  school: 'Westfield Secondary School', higherSecondarySchool: 'Westfield Junior College',
  college: 'Northbridge Institute of Technology', degree: 'B.E. Computer Engineering',
  dateOfBirth: '2003-09-18', address: 'Sample address, Mumbai, Maharashtra',
  grade10: {value: 89.4,unit:'percentage'}, grade12:{value:84.6,unit:'percentage'},
  graduation:{value:8.42,unit:'cgpa10'}, undergraduateStatus:'pursuing', undergraduateTotalSemesters:8, undergraduateCompletedSemesters:6,
  semesters: [8.1,8.38,8.55,8.42,8.64,8.71].map((value,i)=>({semester:i+1,value,unit:'cgpa10'})),
});
const errorMessage = (e:unknown) => e instanceof Error ? e.message : 'Unable to save. Please try again.';

function GradeField({label, value, onChange}:{label:string;value:AcademicResult;onChange:(value:AcademicResult)=>void}) {
  const id=useId();
  return <div className="profile-grade">
    <label htmlFor={id}>{label}</label>
    <div className="profile-grade-input">
      <input id={id} type="number" inputMode="decimal" min={0} max={gradeLimit(value.unit)} step="0.01"
        value={value.value ?? ''} placeholder="Not entered" onChange={e=>onChange({...value,value:e.target.value===''?null:Number(e.target.value)})} />
      <SelectDropdown ariaLabel={label+' grading scale'} value={value.unit} onChange={v=>onChange({...value,value:null,unit:v as GradeUnit})} options={[{value:'percentage',label:'Percentage'},{value:'cgpa10',label:'CGPA / 10'},{value:'cgpa4',label:'GPA / 4'}]}/>
    </div>
    <label className="grade-visibility"><input type="checkbox" checked={Boolean(value.hidden)} onChange={e=>onChange({...value,hidden:e.target.checked})}/> Hide this grade from profile and recruiters</label>
  </div>;
}

function DegreeEditor({title,record,onChange,onRemove}:{title:string;record:DegreeRecord;onChange:(d:DegreeRecord)=>void;onRemove?:()=>void}) {
  const [countError,setCountError]=useState("");
  const change=(patch:Partial<DegreeRecord>)=>{setCountError("");onChange({...record,...patch});};
  const setCounts=(total:number,completed:number,status=record.status)=>{
    total=Math.max(1,Math.min(12,total));completed=status==='completed'?total:Math.max(0,Math.min(total,completed));
    // Preserve entered grades until a user explicitly removes a semester; do not silently discard.
    if(record.semesters.some(s=>s.semester>completed&&s.value!==null)){setCountError("Clear the grades for semesters you want to remove first.");return;}
    change({status,totalSemesters:total,completedSemesters:completed,semesters:Array.from({length:completed},(_,i)=>record.semesters.find(s=>s.semester===i+1)??{semester:i+1,...emptyResult('cgpa10')})});
  };
  return <fieldset className="degree-record">
    <legend>{title}</legend>
    <div className="degree-heading"><label>Status<SelectDropdown ariaLabel="Status" value={record.status} onChange={v=>{const status=v as DegreeStatus;if(status==='not_started')change({status});else setCounts(record.totalSemesters,record.completedSemesters,status);}} options={[{value:'not_started',label:'Not applicable / not started'},{value:'pursuing',label:'Currently pursuing'},{value:'completed',label:'Completed'}]}/></label>{onRemove&&<button type="button" className="profile-text-button" onClick={onRemove}><Trash2 size={16}/> Remove degree</button>}</div>
    {record.status!=='not_started'&&<>
      <div className="profile-grid degree-fields"><label>College / university<input value={record.institution} maxLength={160} onChange={e=>change({institution:e.target.value})}/></label><label>Degree / programme<input value={record.name} maxLength={120} onChange={e=>change({name:e.target.value})}/></label>
      <label>Total semesters<SelectDropdown ariaLabel="Total semesters" value={String(record.totalSemesters)} onChange={v=>setCounts(Number(v),record.completedSemesters)} options={Array.from({length:12},(_,i)=>({value:String(i+1),label:String(i+1)}))}/></label>
      <label>Completed semesters<SelectDropdown ariaLabel="Completed semesters" disabled={record.status==='completed'} value={String(record.completedSemesters)} onChange={v=>setCounts(record.totalSemesters,Number(v))} options={Array.from({length:record.totalSemesters+1},(_,i)=>({value:String(i),label:String(i)}))}/></label>
      <GradeField label={record.status==='completed'?'Final overall result':'Current cumulative result'} value={record.overall} onChange={overall=>change({overall})}/></div>
      {countError&&<p className="profile-error" role="alert">{countError}</p>}
      <div className="profile-semester-header"><h3>Semester-wise marks</h3><span>{record.completedSemesters} of {record.totalSemesters} completed</span></div>
      <div className="profile-semesters">{record.semesters.filter(s=>s.semester<=record.completedSemesters).map(s=><div className="profile-semester-row" key={s.semester}><GradeField label={'Semester '+s.semester} value={s} onChange={v=>change({semesters:record.semesters.map(row=>row.semester===s.semester?{...row,...v}:row)})}/></div>)}</div>
      {record.completedSemesters===0&&<p className="profile-empty">No completed semesters yet.</p>}
    </>}
  </fieldset>;
}

export function CompanyLogo({className='', fallback='C'}:{className?:string;fallback?:string}) {
  const {profile,file}=useProfile();
  const [url,setUrl]=useState('');
  const meta=profile?.logo;
  useEffect(()=>{
    let cancelled=false;let objectUrl='';
    setUrl('');
    if(meta) file('logo').then(blob=>{
      if(!cancelled && blob){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}
    }).catch(()=>{});
    return ()=>{cancelled=true;if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[meta,file]);
  return <span className={'profile-logo-preview '+className}>{url?<img src={url} alt="Company logo" />:<span aria-hidden="true">{fallback}</span>}</span>;
}

function FileField({kind,disabled}:{kind:ProfileFileKind;disabled:boolean}) {
  const {profile,upload,remove,file,preview,sample}=useProfile();
  const id=useId();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [drag,setDrag]=useState(false);
  const meta=profile?.[kind];
  const isLogo=kind==='logo';
  const [source,setSource]=useState<Blob|null>(null);
  const choose=async (f:File|undefined)=>{
    if(!f||disabled||busy)return;
    if(isLogo){
      if(!['image/png','image/jpeg'].includes(f.type)||f.size>2097152){setError('Choose a PNG or JPEG up to 2 MB.');return;}
      setError('');setSource(f);return;
    }
    setBusy(true);setError('');
    try{await upload(kind,f);}catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  };
  const label = (meta ? 'Change ' : 'Upload ') + kind;
  if(isLogo)return <div className="profile-file company-logo-file">
    {meta&&<div className="file-line has-file">
      <CompanyLogo className="profile-logo-large" fallback="C"/>
      <div className="profile-file-text"><strong>{meta.name}</strong><span>{formatBytes(meta.size)} · {preview?'Preview only':'Saved privately'}</span></div>
      <div className="file-actions">
        <button type="button" className="profile-text-button" disabled={busy||disabled} onClick={async()=>{try{const blob=await file('logo');if(!blob)throw Error('Choose the original image again to adjust it.');setError('');setSource(blob);}catch(e){setError(errorMessage(e));}}}>Adjust</button>
        <button type="button" className="profile-text-button" disabled={disabled||busy} aria-label="Remove logo" onClick={async()=>{setBusy(true);setError('');try{await remove(kind);}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}}>Remove</button>
      </div>
    </div>}
    <div className={'profile-upload-zone'+(drag?' is-dragging':'')} onDragOver={e=>{e.preventDefault();if(!busy&&!disabled)setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);void choose(e.dataTransfer.files[0]);}}>
      <ImageIcon size={28} aria-hidden="true"/>
      <strong>{busy?'Saving…':drag?'Drop your image here':meta?'Replace company logo':'Choose a company logo'}</strong>
      <p>PNG or JPEG · Up to 2 MB</p>
      <input hidden id={id} type="file" aria-label={label} accept="image/png,image/jpeg" disabled={disabled||busy} onChange={e=>{void choose(e.target.files?.[0]);e.target.value='';}}/>
      <button type="button" className="profile-upload-button" disabled={busy||disabled} onClick={()=>document.getElementById(id)?.click()}>{meta?'Choose replacement':'Browse files'}</button>
      <p className="profile-file-hint">Or drag and drop a file here.</p>
    </div>
    {source&&<ImageFraming source={source} onCancel={()=>setSource(null)} onSave={f=>upload('logo',f)}/>}
    {error&&<p role="alert" className="profile-error">{error}</p>}
  </div>;
  return <div className="profile-file">
    <div className={'file-line'+(meta?' has-file resume-settings-saved':' is-empty')+(drag?' is-dragging':'')}
      onDragOver={e=>{e.preventDefault();if(!busy&&!disabled)setDrag(true);}}
      onDragLeave={()=>setDrag(false)}
      onDrop={e=>{e.preventDefault();setDrag(false);void choose(e.dataTransfer.files[0]);}}>
      {meta?<OwnResumeFile disabled={busy||disabled}/>:<><FileText size={25} aria-hidden="true"/><div className="profile-file-text"><strong>{busy?'Saving…':drag?'Drop file here':'Resume'}</strong><span>PDF, up to 10 MB</span><span className="file-drop-hint">Drag and drop here, or choose a file.</span></div></>}
      <div className="file-actions">
        <input hidden id={id} type="file" aria-label={label} accept={isLogo?'image/png,image/jpeg':'application/pdf,.pdf'} disabled={disabled||busy} onChange={e=>{void choose(e.target.files?.[0]);e.target.value='';}}/>
        <button type="button" className="profile-outline-button" disabled={busy||disabled} onClick={()=>document.getElementById(id)?.click()}><UploadCloud size={16} aria-hidden="true"/>{label}</button>
        {meta&&isLogo&&<button type="button" className="profile-text-button" disabled={busy||disabled} onClick={async()=>{try{const blob=await file('logo');if(!blob)throw Error('Choose the original image again to adjust it.');setError('');setSource(blob);}catch(e){setError(errorMessage(e));}}}>Adjust</button>}
        {meta&&<button type="button" className="profile-text-button" disabled={disabled||busy} aria-label={'Remove '+kind} onClick={async()=>{
          setBusy(true);setError('');try{await remove(kind);}catch(e){setError(errorMessage(e));}finally{setBusy(false);}
        }}>Remove</button>}
        {preview&&!meta&&<button type="button" className="profile-text-button" disabled={busy||disabled} onClick={()=>{setError('');sample(kind);}}>Use sample {kind}</button>}
      </div>
    </div>
    {source&&<ImageFraming source={source} onCancel={()=>setSource(null)} onSave={f=>upload('logo',f)}/>}
    {error && <p role="alert" className="profile-error">{error}</p>}
  </div>;
}

type EditorSection = 'custom-sections' | `custom:${string}` | 'experience' | 'certifications' | 'basic' | 'education' | 'resume' | 'photo' | 'company' | 'logo' | 'cover' | 'links';
export type SettingsSection = EditorSection | 'recruiter' | 'security' | 'interviews' | 'notifications' | 'preferences';

const candidateSections = [
  { id: 'basic', label: 'Basic information', Icon: UserRound },
  { id: 'education', label: 'Education', Icon: GraduationCap },
  { id: 'resume', label: 'Résumé', Icon: FileText },
  { id: 'photo', label: 'Profile photo', Icon: ImageIcon },
  { id: 'links', label: 'Links & socials', Icon: Link2 },
] as const;
const companySections = [
  { id: 'company', label: 'Company information', Icon: Building2 },
  { id: 'recruiter', label: 'Recruiter information', Icon: UserRound },
  { id: 'links', label: 'Links & socials', Icon: Link2 },
  { id: 'logo', label: 'Company logo', Icon: ImageIcon },
] as const;

const careerSections = [
  { id: 'experience', label: 'Work experience', Icon: Briefcase },
  { id: 'certifications', label: 'Certifications', Icon: BadgeCheck },
] as const;

export function AccountProfileEditor({ onboarding = false, section: settingsSection, initialRecordId, onSaved }: { onboarding?: boolean; section?: SettingsSection; initialRecordId?: string; onSaved?: () => void }) {
  const {user}=useAuth();
  const ctx=useProfile();
  const profile=ctx.profile;
  const [candidate,setCandidate]=useState<CandidateDetails>(()=>profile?.candidate??emptyCandidate());
  const [company,setCompany]=useState<CompanyDetails>(()=>profile?.company??emptyCompany());
  const [companyName,setCompanyName]=useState(()=>user?.company??'');
  const [recruiterName,setRecruiterName]=useState(()=>user?.name??'');
  const [step, setStep] = useState(0);
  const [furthestStep, setFurthestStep] = useState(0);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const setupForm = useRef<HTMLFormElement>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (onboarding && previousStep.current !== step) stepHeading.current?.focus();
    previousStep.current = step;
  }, [step, onboarding]);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [savedRevision,setSavedRevision]=useState(0);
  const [savedView,setSavedView]=useState(false);
  useEffect(()=>{ if(!message)return; const timeout=window.setTimeout(()=>setMessage(''),3500); return ()=>window.clearTimeout(timeout); },[message,savedRevision]);
  const [error,setError]=useState('');
  const [invalidFields,setInvalidFields]=useState<{id:string;label:string;message:string}[]>([]);
  if(!user||!profile)return null;
  const isCandidate=user.role==='candidate';
  const steps = isCandidate ? candidateSections : companySections;
  const currentStep = steps[step];
  const section = onboarding ? currentStep.id : settingsSection;
  const finalStep = step === steps.length - 1;
  const moveToStep = (next: number) => {
    setError('');
    setInvalidFields([]);
    setStep(next);
    setFurthestStep(previous => Math.max(previous, next));
  };
  const nextStep = () => {
    if (section === 'resume' && !profile.resume) {
      setError('Upload a résumé before continuing, or choose Set up later.');
      return;
    }
    moveToStep(step + 1);
  };
  const field=(key:'school'|'higherSecondarySchool'|'college'|'degree'|'address'|'dateOfBirth',value:string)=>setCandidate(prev=>({...prev,[key]:value}));
  const grade=(key:'grade10'|'grade12'|'graduation',value:AcademicResult)=>setCandidate(prev=>({...prev,[key]:value}));
  const collectInvalid = (form: HTMLFormElement) => {
    const controls = Array.from(form.elements).filter((el): el is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement);
    const invalid = controls.filter(el => el.willValidate && !el.validity.valid);
    const messages = invalid.map((el, index) => ({id: el.id || `profile-invalid-${index}`, label: el.labels?.[0]?.textContent?.trim() || el.getAttribute('aria-label') || 'Field ' + (index + 1), message: el.validationMessage}));
    invalid.forEach((el,index) => { if(!el.id) el.id = messages[index].id; el.setAttribute('aria-invalid','true'); });
    controls.filter(el => el.validity.valid).forEach(el => el.removeAttribute('aria-invalid'));
    setInvalidFields(messages);
    return invalid;
  };
  const submit=async(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    if(busy)return;
    const invalid = collectInvalid(e.currentTarget);
    if (invalid.length) { invalid[0].focus(); return; }
    if (onboarding && !finalStep) {
      nextStep();
      return;
    }
    if (!isCandidate && (onboarding || section==='company' || section==='recruiter') && ((onboarding||section==='company')&&!companyName.trim() || (onboarding||section==='recruiter')&&!recruiterName.trim())) {setError('Enter your recruiter name and company name.');return;}
    if (onboarding && !(isCandidate ? profile.resume : profile.logo)) {
      setError(isCandidate ? 'Upload a résumé before completing setup.' : 'Upload a company logo before completing setup.');
      return;
    }
    setBusy(true);setMessage('');setError('');
    try{
      // Completing requires a role-appropriate file. Settings can also save
      // a draft before the user is ready to provide that file.
      const savedCandidate = profile.candidate ?? emptyCandidate();
      let candidateDetails = candidate;
      if (!onboarding) {
        if(section==='custom-sections'||section?.startsWith('custom:')) candidateDetails={...savedCandidate,customSections:candidate.customSections};
        switch (section) {
          case 'basic':
            candidateDetails = { ...savedCandidate, headline: candidate.headline, about: candidate.about, location: candidate.location, shareCareerProfile: candidate.shareCareerProfile, shareDocuments: candidate.shareDocuments, address: candidate.address, dateOfBirth: candidate.dateOfBirth };
            break;
          case 'education': {
            const { school, higherSecondarySchool, college, degree, grade10, grade12, graduation, semesters, undergraduateStatus, undergraduateTotalSemesters, undergraduateCompletedSemesters, postgraduate, additionalDegrees } = candidate;
            candidateDetails = { ...savedCandidate, school, higherSecondarySchool, college, degree, grade10, grade12, graduation, semesters, undergraduateStatus, undergraduateTotalSemesters, undergraduateCompletedSemesters, postgraduate, additionalDegrees };
            break;
          }
          case 'experience': candidateDetails = { ...savedCandidate, experience: candidate.experience }; break;
          case 'certifications': candidateDetails = { ...savedCandidate, certifications: candidate.certifications }; break;
          case 'links': candidateDetails = { ...savedCandidate, links: candidate.links, customLinks: candidate.customLinks, shareLinks: candidate.shareLinks }; break;
        }
      }
      const savedCompany = profile.company ?? emptyCompany();
      const companyDetails = !onboarding && section === 'links' ? { ...savedCompany, website: company.website, links: company.links, customLinks: company.customLinks } : company;
      await ctx.save(isCandidate ? candidateDetails : undefined, onboarding || Boolean(isCandidate ? profile.resume : profile.logo), isCandidate ? undefined : section==='recruiter'&&!onboarding?undefined:companyDetails, !isCandidate&&!ctx.preview&&(onboarding||section==='company'||section==='recruiter')?{...(onboarding||section==='company'?{companyName:companyName.trim()}:{}),...(onboarding||section==='recruiter'?{recruiterName:recruiterName.trim()}: {})}:undefined);
      setCandidate(candidateDetails);
      setInvalidFields([]);
      setSavedRevision(n=>n+1);
      if(!onboarding && (section==='basic'||section==='education'||section==='company'))setSavedView(true);
      setMessage(ctx.preview?'Sample profile saved in this browser session.':'Your profile has been saved.');
      onSaved?.();
    }catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  };
  const customEditing = isCandidate && (section==='custom-sections'||section?.startsWith('custom:'));
  const editingDetails = Boolean(customEditing) || onboarding || section === 'basic' || section === 'education' || section === 'company' || section === 'recruiter' || section === 'experience' || section === 'certifications' || section === 'links';
  const editor = <form ref={setupForm} id={onboarding ? 'first-login-form' : undefined} hidden={!onboarding && !editingDetails && section !== 'resume' && section !== 'photo' && section !== 'logo' && section !== 'cover'} noValidate onSubmit={submit} onChange={event => { if(invalidFields.length) collectInvalid(event.currentTarget); }} className="profile-editor">
    {onboarding && <header className="setup-step-heading">
      <p>Step {step + 1} of {steps.length}</p>
      <h2 tabIndex={-1} ref={stepHeading}>{currentStep.label}</h2>
    </header>}
    {ctx.preview && (onboarding || editingDetails) && <aside className="profile-preview-notice"><strong>Design preview</strong><span>Use sample data only. Files stay in this browser session.</span>{isCandidate&&<button type="button" className="profile-text-button" onClick={()=>{setCandidate({ ...sampleCandidate(), ...sampleCareer, shareCareerProfile: true });ctx.sample('resume');}}>Fill sample profile</button>}</aside>}
    {section === 'cover' && <section className="profile-section"><header><h2>Cover banner</h2><p>Personalize the banner displayed at the top of your profile.</p></header><CoverField recruiter={!isCandidate}/></section>}
    {section === 'links' && <section className="profile-section">
      <header>{!onboarding && <h2>Links &amp; socials</h2>}<p>Add your professional website and social links. All fields are optional.</p></header>
      {isCandidate ? <LinksEditor links={candidate.links} customLinks={candidate.customLinks}
        onChange={(links,customLinks)=>setCandidate(prev=>({...prev,links,customLinks}))}
        shareLinks={candidate.shareLinks===true} onShare={shareLinks=>setCandidate(prev=>({...prev,shareLinks}))}/>
        : <LinksEditor company links={{...company.links,website:company.website}} customLinks={company.customLinks}
          onChange={(all,customLinks)=>{const {website='',...links}=all;setCompany(prev=>({...prev,website,links,customLinks}));}}/>}
    </section>}
    {isCandidate ? <>
      {section === 'photo' && <section className="profile-section">
        <header>{!onboarding && <h2>Profile photo</h2>}<p>Choose and crop the photo used in your candidate account.</p></header>
        <PhotoField/>
      </section>}
      {section === 'basic' && <section className="profile-section">
        <header><h2>Personal information</h2><p>Your name and email come from your account.</p></header>
        {!onboarding && <div className="profile-grid">
          <label className="profile-full">Professional headline<input maxLength={160} value={candidate.headline ?? ''} onChange={event => setCandidate(previous => ({ ...previous, headline: event.target.value }))} placeholder="Role or area of focus"/></label>
          <label>Location<input maxLength={120} value={candidate.location ?? ''} onChange={event => setCandidate(previous => ({ ...previous, location: event.target.value }))}/></label>
          <label className="profile-full">About<textarea rows={3} maxLength={1600} value={candidate.about ?? ''} onChange={event => setCandidate(previous => ({ ...previous, about: event.target.value }))}/></label>
          <label className="career-sharing profile-full">
            <input type="checkbox" checked={Boolean(candidate.shareCareerProfile)} onChange={event => setCandidate(previous => ({ ...previous, shareCareerProfile: event.target.checked }))}/>
            <span><strong>Share my career profile with hiring teams</strong><small>Hiring teams for your applications can see your headline, location, work experience, education summary, and certifications.</small></span>
          </label>
          <label className="career-sharing profile-full">
            <input type="checkbox" checked={Boolean(candidate.shareDocuments)} disabled={!candidate.shareCareerProfile} onChange={event=>setCandidate(previous=>({...previous,shareDocuments:event.target.checked}))}/>
            <span><strong>Share my profile photo and résumé</strong><small>Allow hiring teams for your applications to view your uploaded photo and PDF résumé. Career profile sharing must be enabled.</small></span>
          </label>
        </div>}
        <div className="profile-grid">
          <label>Full name<input value={user.name} readOnly/></label>
          <label>Email address<input value={user.email} readOnly/></label>
          <label>Date of birth <span>(optional)</span><CalendarField value={candidate.dateOfBirth} max={new Date().toISOString().slice(0,10)} min="1900-01-01" onChange={value=>field('dateOfBirth',value)}/></label>
          <label className="profile-full">Address <span>(optional)</span><textarea rows={2} maxLength={600} value={candidate.address} placeholder="City, state and address" onChange={e=>field('address',e.target.value)}/></label>
        </div>
      </section>}
      {section === 'education' && <>
      {(!initialRecordId||initialRecordId==='school10'||initialRecordId==='school12')&&<section className="profile-section">
        <header><h2>School education</h2><p>10th and 12th academic records. Leave non-applicable results blank.</p></header>
        <div className="profile-grid">
          {(!initialRecordId||initialRecordId==='school10')&&<><label>10th school<input value={candidate.school} maxLength={160} placeholder="School name" onChange={e=>field('school',e.target.value)}/></label>
          <GradeField label="10th marks" value={candidate.grade10} onChange={v=>grade('grade10',v)}/></>}
          {(!initialRecordId||initialRecordId==='school12')&&<><label>12th school / junior college<input value={candidate.higherSecondarySchool} maxLength={160} placeholder="School or junior college" onChange={e=>field('higherSecondarySchool',e.target.value)}/></label>
          <GradeField label="12th marks" value={candidate.grade12} onChange={v=>grade('grade12',v)}/></>}
        </div>
      </section>}
      {(!initialRecordId||!initialRecordId.startsWith('school'))&&<section className="profile-section degree-section">
        <header><h2>Higher education</h2><p>Record each qualification separately. Enter the official overall result, not an automatic average.</p></header>
        {(!initialRecordId||initialRecordId==='ug')&&<DegreeEditor title="Undergraduate / bachelor's" record={{id:'ug', institution:candidate.college,name:candidate.degree,status:candidate.undergraduateStatus??(candidate.college||candidate.degree?'pursuing':'not_started'),totalSemesters:candidate.undergraduateTotalSemesters??Math.max(8,...candidate.semesters.map(s=>s.semester)),completedSemesters:candidate.undergraduateCompletedSemesters??Math.max(0,...candidate.semesters.map(s=>s.semester)),overall:candidate.graduation,semesters:candidate.semesters}} onChange={d=>setCandidate(prev=>({...prev,college:d.institution,degree:d.name,undergraduateStatus:d.status,undergraduateTotalSemesters:d.totalSemesters,undergraduateCompletedSemesters:d.completedSemesters,graduation:d.overall,semesters:d.semesters}))}/>}
        {(!initialRecordId||initialRecordId===(candidate.postgraduate?.id??'pg'))&&<DegreeEditor title="Postgraduate / master's" record={candidate.postgraduate??newDegree('pg')} onChange={d=>setCandidate(prev=>({...prev,postgraduate:d}))}/>}
        {(candidate.additionalDegrees??[]).filter(d=>!initialRecordId||d.id===initialRecordId).map((d,i)=><DegreeEditor key={d.id} title={'Additional qualification '+(i+1)} record={d} onChange={updated=>setCandidate(prev=>({...prev,additionalDegrees:prev.additionalDegrees?.map(x=>x.id===d.id?updated:x)}))} onRemove={()=>setCandidate(prev=>({...prev,additionalDegrees:prev.additionalDegrees?.filter(x=>x.id!==d.id)}))}/>)}
        {!initialRecordId&&<button type="button" className="profile-outline-button" disabled={(candidate.additionalDegrees??[]).length>=8} onClick={()=>setCandidate(prev=>({...prev,additionalDegrees:[...(prev.additionalDegrees??[]),{...newDegree(crypto.randomUUID()),status:'pursuing'}]}))}><Plus size={16}/>Add another degree</button>}
      </section>}
      </>}
      {customEditing && <section className="profile-section"><header><h2>Custom sections</h2><p>Organize additional profile information. New sections are private until you choose to share them.</p></header><CustomSectionsEditor sections={candidate.customSections??[]} onChange={customSections=>setCandidate(prev=>({...prev,customSections}))} onlyId={section?.startsWith('custom:')?section.slice(7):undefined}/></section>}
    {section === 'experience' && <section className="profile-section">
        <header><h2>Work experience</h2><p>List your roles and describe what you worked on.</p></header>
        <ExperienceEditor key={savedRevision} initialRecordId={savedRevision ? undefined : initialRecordId} entries={candidate.experience ?? []} onChange={experience => setCandidate(previous => ({ ...previous, experience }))}/>
      </section>}
      {section === 'certifications' && <section className="profile-section">
        <header><h2>Certifications</h2><p>Add issuing organizations and credential links where available.</p></header>
        <CertificationEditor key={savedRevision} initialRecordId={savedRevision ? undefined : initialRecordId} entries={candidate.certifications ?? []} onChange={certifications => setCandidate(previous => ({ ...previous, certifications }))}/>
      </section>}
      {section === 'resume' && <section className="profile-section"><header>{!onboarding && <h2>Résumé</h2>}<p>Manage the PDF attached to your applications.</p></header><FileField kind="resume" disabled={busy}/></section>}
    </> : <>
      {section === 'recruiter' && <section className="profile-section">
        <header><h3>Recruiter information</h3><p>Manage your own recruiter account. Your verified sign-in email is managed in Security.</p></header>
        <div className="profile-grid"><label>Full name<input required maxLength={120} value={recruiterName} onChange={e=>setRecruiterName(e.target.value)}/></label><label>Verified email<input readOnly value={user.email}/></label><label>Organization<input readOnly value={companyName}/></label></div>
      </section>}
      {section === 'company' && <section className="profile-section company-setup-panel">
        <header>
          {!onboarding && <h2>Company details</h2>}
          <p>{onboarding ? 'These details are optional. You can edit them later in Settings.' : 'Your company information appears in your hiring workspace.'}</p>
        </header>
        <div className="profile-grid">
          <label>Company name<input required maxLength={120} placeholder="Your organization’s registered name" value={companyName} onChange={e=>setCompanyName(e.target.value)}/></label>
          <label>Industry<input value={company.industry} maxLength={120} onChange={e => setCompany({ ...company, industry: e.target.value })}/></label>
          <label>Company size<SelectDropdown ariaLabel="Company size" value={company.size} onChange={size => setCompany({ ...company, size })} options={['', '1–10', '11–50', '51–200', '201–500', '501–1,000', '1,001+'].map(value => ({ value, label: value || 'Select company size' }))}/></label>
          <label>Location<input value={company.location} maxLength={160} onChange={e => setCompany({ ...company, location: e.target.value })}/></label>
          <label className="profile-full">Street address<textarea rows={2} maxLength={600} value={company.address ?? ''} onChange={e => setCompany({ ...company, address: e.target.value })}/></label>
          <label className="profile-full">About the organization<textarea rows={3} value={company.description} maxLength={1200} onChange={e => setCompany({ ...company, description: e.target.value })}/></label>
        </div>
      </section>}
      {section === 'logo' && <section className="profile-section company-setup-panel">
        <header>
          {!onboarding && <h2>Company logo</h2>}
          <p>{onboarding ? 'Upload a logo to finish setup. You can crop it before applying it.' : 'Add a recognizable logo for your hiring workspace. You can change it later in Settings.'}</p>
        </header>
        <FileField kind="logo" disabled={busy}/>
      </section>}
    </>}
    {editingDetails && (error || invalidFields.length > 0) && <div className="profile-validation-summary" role="alert"><Shield size={19} aria-hidden="true"/><div><strong>{invalidFields.length > 0 ? 'Review the highlighted fields' : 'Unable to continue'}</strong><ul>{error && <li>{error}</li>}{invalidFields.map(item => <li key={item.id}><button type="button" onClick={()=>document.getElementById(item.id)?.focus()}>{item.label}: {item.message}</button></li>)}</ul></div></div>}
    
    {editingDetails && <div className={onboarding ? 'profile-actions setup-step-actions' : 'profile-actions'}>
      {onboarding && <div className="setup-step-secondary">
        {step > 0 && <button type="button" className="profile-outline-button" disabled={busy} onClick={() => moveToStep(step - 1)}>Back</button>}
        <button type="button" className="profile-outline-button" disabled={busy} onClick={ctx.defer}>Set up later</button>
      </div>}
      <button type="submit" className="hero-cta hero-cta-primary" disabled={busy}>
        {busy ? 'Saving…' : onboarding ? finalStep ? 'Complete setup' : 'Next' : 'Save changes'}
      </button>
    </div>}
  </form>;

  if (!onboarding) return <>{message&&<ProfileSavedToast message={message} onClose={()=>setMessage('')}/>}{savedView ? <div className="profile-section profile-saved-records"><header className="profile-saved-header"><div><h2>{section==='basic'?'Personal information':section==='company'?'Company details':'Education'}</h2><p>Saved information</p></div><RecordPencil label="Edit saved information" onClick={()=>setSavedView(false)}/></header>{section==='basic'?<DetailsList rows={[[ 'Full name',user.name ],['Email address',user.email],['Professional headline',candidate.headline],['Location',candidate.location],['About',candidate.about],['Date of birth',candidate.dateOfBirth],['Address',candidate.address],['Career profile sharing',candidate.shareCareerProfile?'Enabled':'Disabled'],['Document sharing',candidate.shareCareerProfile&&candidate.shareDocuments?'Enabled':'Disabled']]}/>:section==='company'?<DetailsList rows={[[ 'Company',companyName ],['Industry',company.industry],['Company size',company.size],['Location',company.location],['Address',company.address],['About',company.description]]}/>:<EducationContent candidate={candidate} expanded onEdit={()=>setSavedView(false)}/>}</div>:editor}</>;
  const setupArt = getAdaptiveArtPair(isCandidate?candidateSetupArt:recruiterSetupArt);
  return <div className="profile-settings-layout setup-wizard">
    <div className="setup-rail"><nav className="profile-settings-nav" aria-label="Setup steps">
      {steps.map(({ id, label, Icon }, index) => <button
        key={id}
        type="button"
        aria-current={step === index ? 'step' : undefined}
        aria-controls="first-login-form"
        disabled={busy || index > furthestStep}
        onClick={() => {
          if (index < step) moveToStep(index);
          if (index > step && setupForm.current?.reportValidity()) {
            if (section === 'resume' && !profile.resume) setError('Upload a résumé before continuing, or choose Set up later.');
            else moveToStep(index);
          }
        }}
      ><span className="settings-icon"><Icon size={19} aria-hidden="true"/></span><span>{label}</span></button>)}
    </nav>
    <aside className="setup-progress-panel"><div className="setup-progress-title"><strong>Setup progress</strong><span>Step {step + 1} of {steps.length}</span></div><progress value={step + 1} max={steps.length} aria-label="Current setup step"/><p>Move between the steps you have reached. You can return to Settings later.</p><div className="setup-account"><span className="profile-logo-preview">{user.name.charAt(0).toUpperCase()}</span><div><strong>{user.name}</strong><small>{user.email}</small></div></div><dl><div><dt>{isCandidate ? 'Résumé' : 'Company logo'}</dt><dd>{(isCandidate ? profile.resume : profile.logo) ? 'Uploaded' : 'Not uploaded'}</dd></div>{isCandidate && <div><dt>Profile photo</dt><dd>{profile.photo ? 'Uploaded' : 'Optional'}</dd></div>}</dl></aside></div>
    <div className="profile-settings-panel setup-illustrated-panel">
      <div className="setup-row-banner" data-adaptive-art={setupArt.hasDark} aria-hidden="true"><img className="adaptive-art-light" src={setupArt.light} alt="" decoding="async"/>{setupArt.hasDark&&<img className="adaptive-art-dark" src={setupArt.dark} alt="" decoding="async"/>}</div>
      {editor}
    </div>
  </div>;
}

export function ProfileSettings({ children, notifications, appearance, initialSection }: {
  initialSection?: SettingsSection;
  children?: ReactNode;
  notifications?: ReactNode;
  appearance?: { dark: boolean; toggleTheme: () => void };
}) {
  const ctx = useProfile();
  const { user } = useAuth();
  const recruiter = user?.role === 'recruiter';
  const accountProvider = user?.authProvider;
  const hasPassword = user?.hasPassword ?? (accountProvider !== 'google' && accountProvider !== 'github');
  const [selectedSection, setSection] = useState<SettingsSection | undefined>(initialSection);
  const [menuPosition, setMenuPosition] = useState<{top:number;left:number}|null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuNav = useRef<HTMLElement>(null);
  const menuId = useId();
  const openMenu = () => {
    const rect = menuButton.current?.getBoundingClientRect();
    if (rect) setMenuPosition({top:Math.max(12,Math.min(rect.bottom+8,window.innerHeight-220)),left:Math.max(12,Math.min(rect.left,window.innerWidth-252))});
  };
  useEffect(() => {
    if (!menuPosition) return;
    const close = () => setMenuPosition(null);
    const outside = (event:PointerEvent) => {
      if (!menuNav.current?.contains(event.target as Node) && !menuButton.current?.contains(event.target as Node)) close();
    };
    const escape = (event:KeyboardEvent) => {
      if (event.key === 'Escape') { close(); menuButton.current?.focus(); }
    };
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    window.addEventListener('resize',close);
    // Close when the workspace scrolls, not while the menu itself scrolls.
    const scroll = (event:Event) => { if (!menuNav.current?.contains(event.target as Node)) close(); };
    document.addEventListener('scroll',scroll,true);
    menuNav.current?.querySelector<HTMLButtonElement>('[aria-current=true]')?.focus();
    return () => {
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('keydown',escape);
      window.removeEventListener('resize',close);
      document.removeEventListener('scroll',scroll,true);
    };
  },[menuPosition]);
  const sections = recruiter ? companySections : [...candidateSections.slice(0, 1), ...careerSections, ...candidateSections.slice(1)];
  const menu = [
    ...sections,
    ...(!recruiter?[{id:'custom-sections' as const,label:'Custom sections',Icon:Plus},...(ctx.profile?.candidate?.customSections??[]).map(section=>({id:`custom:${section.id}` as const,label:section.title,Icon:customIcons[section.icon]||FileText}))]:[]),
    { id: 'cover', label: 'Cover banner', Icon: ImageIcon } as const,
    ...(notifications ? [{ id: 'notifications', label: 'Notifications', Icon: Bell } as const] : []),
    ...(children ? [{ id: 'interviews', label: 'Interview settings', Icon: Video } as const] : []),
    { id: 'security', label: 'Security', Icon: Shield } as const,
    ...(appearance ? [{ id: 'preferences', label: 'Preferences', Icon: SlidersHorizontal } as const] : []),
  ];
  const requestedSection = selectedSection ?? sections[0].id;
  const section = menu.some(item=>item.id===requestedSection)?requestedSection:requestedSection.startsWith('custom:')?'custom-sections':sections[0].id;
  const active = menu.find(item => item.id === section);
  const profileSection = section === 'cover' || section==='custom-sections' || section.startsWith('custom:') || sections.some(item => item.id === section);
  const editing = profileSection;

  return <section className="profile-settings">
    <WorkspacePageHeading section="settings" title="Settings" titleLeading={<button ref={menuButton} type="button" className="settings-mobile-menu-button profile-outline-button" aria-label={menuPosition?'Close settings sidebar':'Open settings sidebar'} aria-expanded={!!menuPosition} aria-controls={menuId} onClick={()=>menuPosition?setMenuPosition(null):openMenu()}><PanelLeft size={21} aria-hidden="true"/></button>} description={recruiter ? 'Manage your company, recruiter account, and interview preferences.' : 'Manage your profile, documents, and interview preferences.'}/>
    <div className="profile-settings-layout">
      <nav id={menuId} ref={menuNav} className="profile-settings-nav settings-responsive-nav" data-mobile-open={!!menuPosition} style={menuPosition?{'--settings-menu-top':menuPosition.top+'px','--settings-menu-left':menuPosition.left+'px'} as CSSProperties:undefined} aria-label="Settings sections">
        {menu.map(({ id, label, Icon }) => <button
          key={id}
          type="button"
          aria-current={section === id ? 'true' : undefined}
          aria-controls="settings-panel"
          onClick={() => {setSection(id);if(menuPosition){setMenuPosition(null);menuButton.current?.focus();}}}
        ><span className="settings-icon"><Icon size={19} aria-hidden="true"/></span><span>{label}</span></button>)}
      </nav>
      <section id="settings-panel" className="profile-settings-panel" aria-label={active?.label}>
        {ctx.profile && <AccountProfileEditor key={section} section={section}/>}
        {editing && ctx.loading && <p role="status">Loading profile…</p>}
        {editing && ctx.error && <div><p role="alert">{ctx.error}</p><button type="button" className="profile-outline-button" onClick={ctx.reload}>Retry</button></div>}

        {section === 'notifications' && notifications}
        {section === 'security' && <div className="profile-settings-group">
          <header><h2>Security</h2><p>Manage access to your account.</p></header>
          <div className="profile-security-row">
            <div className="security-method"><Shield size={20} aria-hidden="true"/><div><strong>Sign-in method</strong><p>{[hasPassword?'Email and password':'', user?.googleConnected||accountProvider==='google'?'Google':'',user?.githubConnected||accountProvider==='github'?'GitHub':''].filter(Boolean).join(' · ')||'Account sign-in'}</p></div></div>
            {hasPassword && <Link
              to="/forgot-password"
              state={{ email: user?.email, returnTo: recruiter ? '/company?tab=settings' : '/candidate?tab=settings' }}
              className="profile-outline-button"
            >Reset password</Link>}
          </div>
          {accountProvider === 'google' && !hasPassword && <CreateGooglePasswordForm/>}
          <GitHubConnectedAccount/><GoogleConnectedAccount/>
        </div>}
        {section === 'interviews' && <div className="profile-settings-group">
          <header><h2>Interview settings</h2><p>Choose when interview prompts and responses are read aloud.</p></header>
          {children}
        </div>}
        {section === 'preferences' && appearance && <div className="profile-settings-group">
          <header><h2>Preferences</h2><p>Adjust how the workspace appears on this device.</p></header>
          <label className="profile-preference-row">
            <span><span className="profile-preference-label">Dark mode</span><span className="profile-preference-description">Use a darker palette throughout the workspace.</span></span>
            <input type="checkbox" checked={appearance.dark} onChange={appearance.toggleTheme} className="h-4 w-4 accent-[#aa2630]"/>
          </label>
        </div>}
      </section>
    </div>
  </section>;
}

function SummaryCard({title, description, children, action, icon}:{title:string;description?:string;children:ReactNode;action?:ReactNode;icon?:ReactNode}) {
  return <section className="profile-overview-card"><header><div className="profile-summary-title">{icon&&<span className="profile-summary-icon">{icon}</span>}<div><h2>{title}</h2>{description&&<p>{description}</p>}</div></div>{action}</header>{children}</section>;
}

function DetailsList({rows}:{rows:readonly (readonly [string,ReactNode])[]}) {
  return <dl className="profile-detail-list">{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||<span className="profile-muted">Not entered</span>}</dd></div>)}</dl>;
}

function DegreeSummary({title,record,onEdit}:{title:string;record:DegreeRecord;onEdit?:()=>void}) {
  const status = record.status==='completed'?'Completed':record.status==='pursuing'?'In progress':'Not started';
  return <article className="profile-degree-view">
    <header><div className="career-record-with-icon"><GraduationCap size={17} aria-hidden="true"/><div><p className="profile-muted profile-degree-label">{title}</p><h3>{record.name||'Degree not entered'}</h3><p className="profile-muted">{record.institution||'Institution not entered'}</p><p className="profile-muted">{status}</p></div></div><div className="education-result-tail">{!record.overall.hidden&&record.overall.value!=null&&<div><strong>{formatResult(record.overall)}</strong><small>Overall result</small></div>}{onEdit&&<RecordPencil label={"Edit "+title+" education"} onClick={onEdit}/>}</div></header>

  </article>;
}

function ProfileSavedToast({message,onClose}:{message:string;onClose:()=>void}) {
  return <div className="profile-saved-toast" role="status"><CheckCircle2 size={21} aria-hidden="true"/><span>{message}</span><button type="button" aria-label="Dismiss confirmation" onClick={onClose}><X size={17}/></button></div>;
}

function EducationContent({candidate:c,expanded=false,onEdit,onEditRecord}:{candidate?:CandidateDetails;expanded?:boolean;onEdit:()=>void;onEditRecord?:(id:string)=>void}) {
  const undergraduate:DegreeRecord|undefined=c&&{id:'ug',institution:c.college,name:c.degree,status:c.undergraduateStatus??(c.college||c.degree?'pursuing':'not_started'),totalSemesters:c.undergraduateTotalSemesters??Math.max(8,...c.semesters.map(s=>s.semester)),completedSemesters:c.undergraduateCompletedSemesters??Math.max(0,...c.semesters.map(s=>s.semester)),overall:c.graduation,semesters:c.semesters};
  const degrees=[...(undergraduate&&undergraduate.status!=='not_started'?[{title:'Undergraduate',record:undergraduate}]:[]),...(c?.postgraduate&&c.postgraduate.status!=='not_started'?[{title:'Postgraduate',record:c.postgraduate}]:[]),...(c?.additionalDegrees??[]).filter(d=>d.status!=='not_started').map((record,i)=>({title:'Additional qualification '+(i+1),record}))];
  const schoolRows=[{label:'Class 10',school:c?.school,result:c?.grade10},{label:'Class 12',school:c?.higherSecondarySchool,result:c?.grade12}].filter(row=>expanded||row.school||row.result?.value!=null);
  if(!expanded&&!schoolRows.length&&!degrees.length)return <p className="profile-muted">No education added yet.</p>;
  return <div className="profile-education-content">{(expanded||schoolRows.length>0)&&<><h3>School education</h3><div className="profile-school-records">{schoolRows.map(({label,school,result})=><article key={label}><div className="career-record-with-icon">{label==='Class 10'?<School size={17} aria-hidden="true"/>:<BookOpen size={17} aria-hidden="true"/>}<div><small>{label}</small><h3>{school||'School not entered'}</h3></div></div><div className="education-result-tail">{result&&!result.hidden&&result.value!=null&&<strong className="profile-school-result">{formatResult(result)}</strong>}<RecordPencil label={'Edit '+label} onClick={()=>onEditRecord?onEditRecord(label==='Class 10'?'school10':'school12'):onEdit()}/></div></article>)}</div></>}{(expanded||degrees.length>0)&&<><h3>Higher education</h3>{degrees.length?degrees.map(({title,record})=><DegreeSummary key={record.id} title={title} record={record} onEdit={()=>onEditRecord?onEditRecord(record.id):onEdit()}/>):<p className="profile-muted">No degrees recorded yet.</p>}</>}</div>;
}

export function getProfileCompletion(candidate: CandidateDetails | undefined, hasResume: boolean, hasPhoto: boolean) {
  const c = candidate;
  const items: { label: string; done: boolean; section: SettingsSection }[] = [
    { label: 'Basic information', done: Boolean(c?.headline?.trim() && c?.location?.trim() && c?.about?.trim()), section: 'basic' },
    { label: 'Work experience', done: Boolean(c?.experience?.length), section: 'experience' },
    { label: 'Education', done: Boolean(c?.school || c?.higherSecondarySchool || c?.college || c?.postgraduate?.institution || c?.additionalDegrees?.some(d => d.institution)), section: 'education' },
    { label: 'Certifications', done: Boolean(c?.certifications?.length), section: 'certifications' },
    { label: 'Résumé', done: hasResume, section: 'resume' },
    { label: 'Profile photo', done: hasPhoto, section: 'photo' },
  ];
  const completedCount = items.filter(item => item.done).length;
  const percentage = Math.round(100 * completedCount / items.length);
  return { items, completedCount, totalCount: items.length, percentage };
}

export function ProfileCompletion({ candidate, hasResume, hasPhoto, onEdit }: { candidate?: CandidateDetails; hasResume: boolean; hasPhoto: boolean; onEdit: (section: SettingsSection) => void }) {
  const { items, completedCount, totalCount, percentage } = getProfileCompletion(candidate, hasResume, hasPhoto);
  return <SummaryCard title="Profile completion" icon={<CheckCircle2 size={19} aria-hidden="true"/>} action={<strong className="profile-completion-percentage">{percentage}%</strong>}><progress className="profile-progress" value={percentage} max={100} aria-label="Profile completion"/><p className="profile-muted">{completedCount} of {totalCount} profile sections complete</p><ul className="profile-completion-list">{items.map(item=><li key={item.section}><button type="button" onClick={()=>onEdit(item.section)}>{item.done?<CheckCircle2 size={17}/>:<Circle size={17}/>}<span>{item.label}</span>{!item.done&&<small>{item.section==='experience'||item.section==='certifications'||item.section==='photo'?'Optional':'Add details'}</small>}</button></li>)}</ul><p className="profile-muted">Optional items are not required to apply.</p>{percentage<100&&<button type="button" className="hero-cta hero-cta-primary profile-complete-action" onClick={()=>{const next=items.find(i=>!i.done);if(next)onEdit(next.section);}}>Complete profile</button>}</SummaryCard>;
}

function ResumeSummary({onEdit}:{onEdit:()=>void}) {
  const {profile}=useProfile();const meta=profile?.resume;
  return <SummaryCard title="Résumé" icon={<FileText size={19} aria-hidden="true"/>}><OwnResumeFile/><button type="button" className="profile-outline-button profile-manage-file" onClick={onEdit}>{meta?'Manage file':'Upload résumé'}</button>{!meta&&<p className="profile-muted">A résumé is required to complete setup.</p>}</SummaryCard>;
}

export function ProfileSummary({ onEdit, activity }: {
  onEdit: (section?: SettingsSection) => void;
  activity?: { applications: number; invites: number; completed: number; avgScore: number };
}) {
  const {profile,loading,error,reload,preview}=useProfile();
  const {user}=useAuth();
  const [view, setView] = useState<`custom:${string}` | 'overview' | 'experience' | 'education' | 'certifications' | 'links' | 'organization' | 'recruiter'>('overview');
  const [recordEdit,setRecordEdit]=useState<{section:'experience'|'certifications'|'education';id:string}|null>(null);
  const [savedNotice,setSavedNotice]=useState(false);
  useEffect(()=>{if(!savedNotice)return;const t=window.setTimeout(()=>setSavedNotice(false),3500);return()=>window.clearTimeout(t);},[savedNotice]);
  const [media, setMedia] = useState<'cover'|'avatar'|'edit'|null>(null);
  const isRecruiter = user?.role === 'recruiter';
  const coverUrl = useProfileImage('cover', defaultCover(isRecruiter));
  const avatarUrl = useProfileImage(isRecruiter ? 'logo' : 'photo', isRecruiter ? '' : candidatePlaceholder);
  if(!user)return null;
  const recruiter=user.role==='recruiter';
  const c=profile?.candidate;
  const company=profile?.company;
  const name=recruiter?(user.company||'Your organization'):user.name;
  const fileMeta=recruiter?profile?.logo:profile?.resume;
  return <div className="profile-overview">
    <header className="profile-overview-heading career-profile-header identity-hero" data-profile-role={user.role}>
      <div className="identity-cover">
        <button type="button" className="identity-cover-view" aria-label="View cover banner" onClick={()=>setMedia('cover')}><img src={coverUrl} alt="Profile cover banner" /></button>
        <button type="button" className="identity-cover-edit" aria-label="Edit cover banner" onClick={()=>setMedia('edit')}><Pencil size={17}/><span>Edit cover</span></button>
      </div>
      <div className="profile-identity-main">
        <div className="identity-avatar-wrap">
          <button type="button" className="profile-identity-avatar identity-avatar-button" aria-label={avatarUrl?'View '+(recruiter?'company logo':'profile photo'):(recruiter?'Upload company logo':'Upload profile photo')} onClick={()=>avatarUrl?setMedia('avatar'):onEdit(recruiter?'logo':'photo')}>{avatarUrl?<img src={avatarUrl} alt={recruiter?'Company logo':profile?.photo?'Profile photo':'Illustrated profile placeholder'}/>:name.charAt(0).toUpperCase()}</button>
        </div>
        <div className="identity-copy">
          <p className="identity-context">{recruiter ? 'Company profile' : 'Candidate profile'}</p>
          <h1>{name}</h1>
          <p className="career-profile-headline">{recruiter ? company?.industry || 'Hiring workspace' : c?.headline || 'Candidate account'}</p>
          <div className="identity-meta">
            {(recruiter ? company?.location : c?.location) && <span>{recruiter ? company?.location : c?.location}</span>}
            {!recruiter && c?.college && <span><GraduationCap size={16} aria-hidden="true"/>{c.college}</span>}
            {recruiter && company?.size && <span><Building2 size={16} aria-hidden="true"/>{company.size}</span>}
          </div>
      <div className="profile-heading-actions">
        <button type="button" className="hero-cta hero-cta-primary" onClick={() => onEdit(recruiter ? 'company' : 'basic')}><Pencil size={17} aria-hidden="true"/> Edit profile</button>
        <button type="button" className="profile-outline-button" onClick={() => onEdit(recruiter ? 'logo' : 'photo')}><ImageIcon size={17} aria-hidden="true"/> {recruiter ? 'Change logo' : 'Change photo'}</button>
      </div></div></div>
      {media==='cover'&&<ProfileImageDialog src={coverUrl} title="Cover banner" onClose={()=>setMedia(null)}/>}
      {media==='avatar'&&avatarUrl&&<ProfileImageDialog src={avatarUrl} title={recruiter?'Company logo':'Profile photo'} onClose={()=>setMedia(null)}/>}
      {media==='edit'&&<ProfileMediaDialog title="Edit cover banner" onClose={()=>setMedia(null)}><CoverField recruiter={recruiter}/></ProfileMediaDialog>}
      <MobileTabSelect className="mobile-profile-tabs" label="Profile sections" value={view} options={[...(recruiter ? ([['overview','Overview'],['organization','Organization'],['recruiter','Recruiter information'],['links','Links & socials']] as const) : ([['overview','Overview'],['experience','Work experience'],['education','Education'],['certifications','Certifications'],['links','Links & socials']] as const)).map(([value,label])=>({value,label})),...(!recruiter?(c?.customSections??[]).map(section=>({value:`custom:${section.id}` as const,label:section.title})):[])]} onChange={setView}/>
      <nav className="career-profile-tabs responsive-desktop-tabs" aria-label="Profile sections">
        {(recruiter ? ([['overview','Overview'],['organization','Organization'],['recruiter','Recruiter information'],['links','Links & socials']] as const) : ([['overview','Overview'],['experience','Work experience'],['education','Education'],['certifications','Certifications'],['links','Links & socials']] as const)).map(([id,label]) =>
          <button key={id} type="button" aria-current={view === id ? 'true' : undefined} onClick={() => setView(id)}>{label}</button>
        )}
        {!recruiter&&(c?.customSections??[]).map(section=><button key={section.id} type="button" aria-current={view===`custom:${section.id}`?'true':undefined} onClick={()=>setView(`custom:${section.id}`)}><CustomSectionIconView icon={section.icon} size={16}/>{section.title}</button>)}
      </nav>
    </header>
    {!recruiter&&(c?.customSections??[]).filter(section=>view===`custom:${section.id}`).map(section=><SummaryCard key={section.id} title={section.title} icon={<CustomSectionIconView icon={section.icon}/>} action={<RecordPencil label={'Edit '+section.title} onClick={()=>onEdit(`custom:${section.id}`)}/>}><CustomSectionContent section={section}/></SummaryCard>)}
    {!recruiter && view === 'experience' && <SummaryCard title="Work experience" icon={<Briefcase size={19} aria-hidden="true"/>}
      action={<RecordPencil label="Edit work experience" onClick={()=>onEdit('experience')}/>}>
      <CareerExperience entries={c?.experience} onEdit={id=>setRecordEdit({section:'experience',id})}/>
    </SummaryCard>}
    {!recruiter && view === 'certifications' && <SummaryCard title="Certifications" icon={<BadgeCheck size={19} aria-hidden="true"/>}
      action={<RecordPencil label="Edit certifications" onClick={()=>onEdit('certifications')}/>}>
      <CareerCertifications entries={c?.certifications} onEdit={id=>setRecordEdit({section:'certifications',id})}/>
    </SummaryCard>}
    {!recruiter && view==='education' && <SummaryCard title="Education" icon={<GraduationCap size={19} aria-hidden="true"/>} action={<RecordPencil label="Edit education" onClick={()=>onEdit('education')}/>}><EducationContent candidate={c} expanded onEdit={()=>onEdit('education')} onEditRecord={id=>setRecordEdit({section:'education',id})}/></SummaryCard>}
    {view === 'links' && <SummaryCard title="Links &amp; socials" icon={<Link2 size={19} aria-hidden="true"/>} action={<RecordPencil label="Edit links and socials" onClick={()=>onEdit('links')}/>}>
      <ProfileLinksList links={recruiter?{...company?.links,website:company?.website||''}:c?.links} customLinks={recruiter?company?.customLinks:c?.customLinks} company={recruiter}/>
    </SummaryCard>}
    {recruiter && view==='organization' && <><SummaryCard title="Organization details" icon={<Building2 size={19}/>} action={<RecordPencil label="Edit organization details" onClick={()=>onEdit('company')}/>}><DetailsList rows={[[ 'Industry',company?.industry ],[ 'Company size',company?.size ],[ 'Location',company?.location ],[ 'Street address',company?.address ]]}/></SummaryCard><SummaryCard title="About the organization" action={<RecordPencil label="Edit organization description" onClick={()=>onEdit('company')}/>}><p className="profile-about">{company?.description||'No organization description added yet.'}</p></SummaryCard></>}
    {recruiter && view==='recruiter' && <SummaryCard title="Recruiter information" icon={<UserRound size={19}/>} action={<RecordPencil label="View recruiter settings" onClick={()=>onEdit('recruiter')}/>}><DetailsList rows={[[ 'Recruiter',user.name ],[ 'Account email',user.email ],[ 'Company',user.company ]]}/></SummaryCard>}
    {recordEdit&&<ProfileMediaDialog title={recordEdit.section==='experience'?'Edit work experience':recordEdit.section==='education'?'Edit education':'Edit certification'} onClose={()=>setRecordEdit(null)}><AccountProfileEditor section={recordEdit.section} initialRecordId={recordEdit.id} onSaved={()=>{setRecordEdit(null);setSavedNotice(true);}}/></ProfileMediaDialog>}
    {savedNotice&&<ProfileSavedToast message="Your profile has been saved." onClose={()=>setSavedNotice(false)}/>}
    {view === 'overview' && activity && <dl className="profile-activity" aria-label="Application activity">
      <div><Briefcase size={21} aria-hidden="true"/><dt>Applications</dt><dd>{activity.applications}</dd></div>
      <div><CalendarClock size={21} aria-hidden="true"/><dt>Upcoming interviews</dt><dd>{activity.invites}</dd></div>
      <div><CheckCircle2 size={21} aria-hidden="true"/><dt>Completed interviews</dt><dd>{activity.completed}</dd></div>
      <div><ChartNoAxesColumn size={21} aria-hidden="true"/><dt>Average score</dt><dd>{activity.avgScore > 0 ? activity.avgScore + '%' : '—'}</dd></div>
    </dl>}
    {view === 'overview' && <div className="profile-overview-layout">
      <div className="profile-overview-main">
        {loading?<SummaryCard title="Loading profile"><p role="status" className="profile-muted">Retrieving your account details…</p></SummaryCard>:error?<SummaryCard title="Profile unavailable"><p role="alert">{error}</p><button className="profile-outline-button" onClick={reload}>Retry</button></SummaryCard>:recruiter?
          <><SummaryCard title="Organization details" icon={<Building2 size={19} aria-hidden="true"/>} description="Information used in your hiring workspace." action={<RecordPencil label="Edit organization details" onClick={()=>onEdit('company')}/>} ><DetailsList rows={[['Industry',company?.industry],['Company size',company?.size],['Location',company?.location],['Street address',company?.address]]}/></SummaryCard>
          <SummaryCard title="About the organization" icon={<Building2 size={19} aria-hidden="true"/>} action={<RecordPencil label="Edit about the organization" onClick={()=>onEdit('company')}/>}><p className="profile-about">{company?.description||'No organization description added yet.'}</p></SummaryCard></>:
          <><SummaryCard title="About" icon={<UserRound size={19} aria-hidden="true"/>} action={<RecordPencil label="Edit about" onClick={()=>onEdit('basic')}/>}>
            <p className="profile-about">{c?.about || 'Add a short introduction to your profile.'}</p>
          </SummaryCard>
          <SummaryCard title="Work experience" icon={<Briefcase size={19} aria-hidden="true"/>} action={<RecordPencil label="Edit work experience" onClick={()=>onEdit('experience')}/>}><CareerExperience entries={(c?.experience ?? []).slice().sort((a,b)=>b.startMonth.localeCompare(a.startMonth)).slice(0,2)} onEdit={id=>setRecordEdit({section:'experience',id})}/></SummaryCard>
          <SummaryCard title="Education" icon={<GraduationCap size={19} aria-hidden="true"/>} action={<RecordPencil label="Edit education" onClick={()=>onEdit('education')}/>}><EducationContent candidate={c} onEdit={()=>onEdit('education')} onEditRecord={id=>setRecordEdit({section:'education',id})}/></SummaryCard>
          <SummaryCard title="Certifications" icon={<BadgeCheck size={19} aria-hidden="true"/>} action={<RecordPencil label="Edit certifications" onClick={()=>onEdit('certifications')}/>}><CareerCertifications entries={(c?.certifications ?? []).slice(0,2)} onEdit={id=>setRecordEdit({section:'certifications',id})}/></SummaryCard>{(c?.customSections??[]).map(section=><SummaryCard key={section.id} title={section.title} icon={<CustomSectionIconView icon={section.icon}/>} action={<RecordPencil label={'Edit '+section.title} onClick={()=>onEdit(`custom:${section.id}`)}/>}><CustomSectionContent section={section}/></SummaryCard>)}</>}
      </div>
      <aside className="profile-overview-aside" aria-label="Account identity">
        {profile && <SummaryCard title="Links &amp; socials" icon={<Link2 size={19}/>} action={<RecordPencil label="Edit links and socials" onClick={()=>onEdit('links')}/>}><ProfileLinksList links={recruiter?{...company?.links,website:company?.website||''}:c?.links} customLinks={recruiter?company?.customLinks:c?.customLinks} company={recruiter}/></SummaryCard>}
        {recruiter && <SummaryCard title="Recruiter account" icon={<UserRound size={19} aria-hidden="true"/>} action={<button type="button" className="profile-text-button" onClick={() => onEdit('recruiter')}>View account</button>}>
          <DetailsList rows={[[ 'Recruiter', user.name ], [ 'Account email', user.email ]]}/>
        </SummaryCard>}
        {profile&&!recruiter&&<ResumeSummary onEdit={()=>onEdit('resume')}/>}
        {profile&&!recruiter&&<ProfileCompletion candidate={c} hasResume={Boolean(profile.resume)} hasPhoto={Boolean(profile.photo)} onEdit={onEdit}/>}
        {profile&&recruiter&&<SummaryCard title="Company logo" icon={<ImageIcon size={19} aria-hidden="true"/>}>
          <div className="profile-document"><span className="profile-document-icon">{recruiter?<Building2 size={22} aria-hidden="true"/>:<FileText size={22} aria-hidden="true"/>}</span><div><strong>{fileMeta?.name??(recruiter?'No logo uploaded':'No résumé uploaded')}</strong><p>{fileMeta?formatBytes(fileMeta.size)+(preview?' · Sample file':' · Uploaded'):recruiter ? 'PNG or JPEG, up to 2 MB' : 'PDF, up to 10 MB'}</p></div></div>
          <button type="button" className="profile-outline-button profile-manage-file" onClick={() => onEdit(recruiter ? 'logo' : 'resume')}>{fileMeta?'Manage file':recruiter?'Upload logo':'Upload résumé'}</button>
          {!profile.completed && <p className="profile-muted">{recruiter ? 'A company logo is required to complete setup.' : 'A résumé is required to complete setup.'}</p>}
        </SummaryCard>}
      </aside>
    </div>}
  </div>;
}
