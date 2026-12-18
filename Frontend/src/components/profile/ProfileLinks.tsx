import { Briefcase, ExternalLink, Github, Globe, Instagram, Link2, Linkedin, Plus, Trash2 } from 'lucide-react';
import type { ProfileLink } from '../../types/profile';
import './profile-links.css';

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
  return <div className="profile-social-links">{visible.map(({key,label,Icon,href})=>
    <a key={key} className="profile-social-link" href={href} target="_blank" rel="noopener noreferrer">
      <Icon size={19} aria-hidden="true"/>
      <span><strong>{label}</strong><small>{href.replace(/^https?:\/\//,'')}</small></span>
      <ExternalLink size={15} aria-hidden="true"/>
    </a>
  )}</div>;
}

export function LinksEditor({ company=false, links={}, customLinks=[], onChange, shareLinks, onShare }:
 {company?:boolean;links?:Record<string,string>;customLinks?:ProfileLink[];onChange:(links:Record<string,string>,customLinks:ProfileLink[])=>void;shareLinks?:boolean;onShare?:(value:boolean)=>void}) {
 const fields=company?companyPresets:presets;
 const setCustom=(index:number, patch:Partial<ProfileLink>)=>onChange(links,customLinks.map((l,i)=>i===index?{...l,...patch}:l));
 return <div className="profile-links-editor">
   <div className="profile-grid profile-link-inputs">
     {fields.map(({key,label,Icon})=><label key={key} className="profile-link-field"><span><Icon size={18} aria-hidden="true"/>{label}</span><input aria-label={label} type="url" pattern="https?://.+" maxLength={240} placeholder="https://…" value={links[key]||''} onChange={e=>onChange({...links,[key]:e.target.value},customLinks)}/></label>)}
     {Object.entries(links).filter(([key])=>!fields.some(f=>f.key===key)).map(([key,value])=><label key={key} className="profile-link-field"><span><Link2 size={18}/>{key}</span><input type="url" pattern="https?://.+" maxLength={240} value={value} onChange={e=>onChange({...links,[key]:e.target.value},customLinks)}/></label>)}
     {customLinks.map((item,i)=><div className="profile-custom-link" key={i}>
       <input aria-label={'Link name '+(i+1)} placeholder="Link name" value={item.label} maxLength={40} required onChange={e=>setCustom(i,{label:e.target.value})}/>
       <input aria-label={'Link URL '+(i+1)} type="url" pattern="https?://.+" maxLength={240} required placeholder="https://…" value={item.url} onChange={e=>setCustom(i,{url:e.target.value})}/>
       <button type="button" className="profile-text-button" aria-label={'Remove link '+(i+1)} onClick={()=>onChange(links,customLinks.filter((_,j)=>i!==j))}><Trash2 size={17}/></button>
     </div>)}
   </div>
   <button type="button" className="profile-outline-button" disabled={customLinks.length>=10} onClick={()=>onChange(links,[...customLinks,{label:'',url:''}])}><Plus size={17}/> Add another link</button>
   {!company&&onShare&&<label className="profile-share-links"><input type="checkbox" checked={shareLinks===true} onChange={e=>onShare(e.target.checked)}/><span><strong>Include links when I share my career profile with hiring teams</strong><small>Only authorized hiring teams can view shared candidate information.</small></span></label>}
 </div>;
}
