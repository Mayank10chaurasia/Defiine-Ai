import { Briefcase, ExternalLink, Github, Globe, Instagram, Link2, Linkedin, Plus, Trash2 } from 'lucide-react';
import type { ProfileLink } from '../../types/profile';

const linkFieldClass='profile-link-field grid grid-cols-[minmax(120px,0.8fr)_minmax(0,1.5fr)] gap-3 items-center @max-[480px]:grid-cols-[minmax(0,1fr)] @max-[480px]:gap-[6px] [&_svg]:flex-none';
const linkFieldLabelClass='flex items-center gap-[9px] text-[13px] font-[550] text-inherit';
const presets = [
  {key:'website', label:'Personal website / portfolio', Icon:Globe},
  {key:'linkedin', label:'LinkedIn', Icon:Linkedin},
  {key:'github', label:'GitHub', Icon:Github},
  {key:'x', label:'X / Twitter', Icon:Link2},
  {key:'instagram', label:'Instagram', Icon:Instagram},
];
const companyPresets = [
  {...presets[0],label:'Website'},presets[1],{key:'careers',label:'Careers page',Icon:Briefcase},
  presets[2],presets[4],presets[3],
];

export function safeProfileURL(value?: string) {
  if (!value) return undefined;
  try {
    const u = new URL(value);
    if (['https:','http:'].includes(u.protocol) && u.hostname && !u.username && !u.password) return u.href;
  } catch { /* Ignore unsafe legacy values. */ }
}

export function ProfileLinksList({ links = {}, customLinks = [], company = false }:
  {links?:Record<string,string>;customLinks?:ProfileLink[];company?:boolean}) {
  const fields = company ? companyPresets : presets;
  const ordered = [...fields.map(f=>({label:f.label,Icon:f.Icon,url:links[f.key],key:f.key})),
    ...Object.entries(links).filter(([key])=>!fields.some(f=>f.key===key)).map(([key,url])=>({label:key,Icon:Link2,url,key:'legacy-'+key})),
    ...customLinks.map((l,i)=>({label:l.label,Icon:Link2,url:l.url,key:'custom-'+i}))];
  const visible = ordered.flatMap(item => {
    const href=safeProfileURL(item.url);
    return href ? [{...item,href}] : [];
  });
  if (!visible.length) return <p className="profile-muted">No links added yet.</p>;
  return <div className="profile-social-links grid min-w-0">{visible.map(({key,label,Icon,href})=>
    <a key={key} className="profile-social-link grid grid-cols-[22px_minmax(0,1fr)_17px] gap-[10px] items-center py-[10px] px-3 border-b border-[var(--ws-border,#ddd)] last:border-b-0 text-inherit no-underline rounded-[6px] transition-[background-color] duration-150 hover:bg-[var(--identity-hover,var(--ws-subtle,#f5f5f5))] focus-visible:bg-[var(--identity-hover,var(--ws-subtle,#f5f5f5))] [&>svg]:flex-none" href={href} target="_blank" rel="noopener noreferrer">
      <Icon size={19} aria-hidden="true"/>
      <span className="grid gap-[3px] min-w-0"><strong className="text-[13px] font-semibold">{label}</strong><small className="text-[12px] leading-[1.4] [overflow-wrap:anywhere] text-[var(--ws-muted,#666)]">{href.replace(/^https?:\/\//,'')}</small></span>
      <ExternalLink size={15} aria-hidden="true"/>
    </a>
  )}</div>;
}

export function LinksEditor({ company=false, links={}, customLinks=[], onChange, shareLinks, onShare }:
 {company?:boolean;links?:Record<string,string>;customLinks?:ProfileLink[];onChange:(links:Record<string,string>,customLinks:ProfileLink[])=>void;shareLinks?:boolean;onShare?:(value:boolean)=>void}) {
 const fields=company?companyPresets:presets;
 const setCustom=(index:number, patch:Partial<ProfileLink>)=>onChange(links,customLinks.map((l,i)=>i===index?{...l,...patch}:l));
 return <div className="profile-links-editor @container grid gap-4 min-w-0 justify-items-start">
   <div className="profile-grid profile-link-inputs w-full grid grid-cols-[minmax(0,1fr)] gap-3">
     {fields.map(({key,label,Icon})=><label key={key} className={linkFieldClass}><span className={linkFieldLabelClass}><Icon size={18} aria-hidden="true"/>{label}</span><input aria-label={label} type="url" pattern="https?://.+" maxLength={240} placeholder="https://…" value={links[key]||''} onChange={e=>onChange({...links,[key]:e.target.value},customLinks)}/></label>)}
     {Object.entries(links).filter(([key])=>!fields.some(f=>f.key===key)).map(([key,value])=><label key={key} className={linkFieldClass}><span className={linkFieldLabelClass}><Link2 size={18}/>{key}</span><input type="url" pattern="https?://.+" maxLength={240} value={value} onChange={e=>onChange({...links,[key]:e.target.value},customLinks)}/></label>)}
     {customLinks.map((item,i)=><div className="profile-custom-link grid grid-cols-[minmax(80px,0.8fr)_minmax(0,1.5fr)_auto] gap-2 items-center @max-[480px]:grid-cols-[minmax(0,1fr)_auto] [&_button]:p-[9px]" key={i}>
       <input className="@max-[480px]:col-span-full" aria-label={'Link name '+(i+1)} placeholder="Link name" value={item.label} maxLength={40} required onChange={e=>setCustom(i,{label:e.target.value})}/>
       <input aria-label={'Link URL '+(i+1)} type="url" pattern="https?://.+" maxLength={240} required placeholder="https://…" value={item.url} onChange={e=>setCustom(i,{url:e.target.value})}/>
       <button type="button" className="profile-text-button" aria-label={'Remove link '+(i+1)} onClick={()=>onChange(links,customLinks.filter((_,j)=>i!==j))}><Trash2 size={17}/></button>
     </div>)}
   </div>
   <button type="button" className="profile-outline-button" disabled={customLinks.length>=10} onClick={()=>onChange(links,[...customLinks,{label:'',url:''}])}><Plus size={17}/> Add another link</button>
   {!company&&onShare&&<label className="profile-share-links flex items-start gap-[9px] text-[13px] py-[14px] px-0 border-t border-[var(--ws-border,#ddd)] w-full text-[var(--ws-text,#231a1b)] dark:text-[#f5f5f5] cursor-pointer"><input className="min-h-0! w-4! h-4! accent-[#aa2630] flex-none mt-[2px] cursor-pointer" type="checkbox" checked={shareLinks===true} onChange={e=>onShare(e.target.checked)}/><span className="grid gap-1"><strong>Include links when I share my career profile with hiring teams</strong><small className="text-[12px] text-[var(--ws-muted,#666)]">Only authorized hiring teams can view shared candidate information.</small></span></label>}
 </div>;
}
