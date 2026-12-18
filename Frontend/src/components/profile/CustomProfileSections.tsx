import { FileText, Briefcase, Award, BookOpen, Code2, Heart, Star, Globe, GraduationCap, Plus, Trash2 } from 'lucide-react';
import type { CustomProfileSection, CustomSectionIcon } from '../../types/profile';
import { SelectDropdown } from '../ui/SelectDropdown';
import './custom-profile-sections.css';
export const customIcons = {file:FileText,briefcase:Briefcase,award:Award,book:BookOpen,code:Code2,heart:Heart,star:Star,globe:Globe,graduation:GraduationCap};
export function CustomSectionIconView({icon,size=19}:{icon:CustomSectionIcon;size?:number}){const Icon=customIcons[icon]||FileText;return <Icon size={size} aria-hidden="true"/>;}
export function CustomSectionContent({section}:{section:CustomProfileSection}){return <div className="custom-section-content">{(section.entries??[]).length?(section.entries??[]).map(entry=><article key={entry.id}><h4>{entry.title}</h4>{entry.description&&<p>{entry.description}</p>}</article>):<p className="career-empty">No entries added yet.</p>}</div>}
export function CustomSectionsEditor({sections,onChange,onlyId}:{sections:CustomProfileSection[];onChange:(sections:CustomProfileSection[])=>void;onlyId?:string}){
 const update=(id:string,change:Partial<CustomProfileSection>)=>onChange(sections.map(s=>s.id===id?{...s,...change}:s));
 const visible=onlyId?sections.filter(s=>s.id===onlyId):sections;
 return <div className="custom-sections-editor">
 {!visible.length&&<p className="profile-muted">No custom sections yet. Add a section to organize additional profile information.</p>}
 {visible.map(section=><fieldset key={section.id} className="custom-section-editor"><legend><CustomSectionIconView icon={section.icon}/> {section.title||'New section'}</legend>
 <div className="profile-grid"><label>Section name<input required maxLength={80} value={section.title} onChange={e=>update(section.id,{title:e.target.value})}/></label>
 <label>Section icon<SelectDropdown ariaLabel={'Icon for '+(section.title||'section')} value={section.icon} options={Object.entries(customIcons).map(([value,icon])=>({value,label:value.charAt(0).toUpperCase()+value.slice(1),icon}))} onChange={v=>update(section.id,{icon:v as CustomSectionIcon})}/></label></div>
 <label className="custom-section-sharing"><input type="checkbox" checked={!section.private} onChange={e=>update(section.id,{private:!e.target.checked})}/> Share this section when career profile sharing is enabled</label>
 {section.entries.map(entry=><div key={entry.id} className="custom-section-entry"><div className="profile-grid"><label className="profile-full">Subsection name<input required maxLength={120} value={entry.title} onChange={e=>update(section.id,{entries:section.entries.map(x=>x.id===entry.id?{...x,title:e.target.value}:x)})}/></label><label className="profile-full">Details<textarea rows={3} maxLength={1000} value={entry.description} onChange={e=>update(section.id,{entries:section.entries.map(x=>x.id===entry.id?{...x,description:e.target.value}:x)})}/></label></div><button type="button" className="profile-text-button" onClick={()=>update(section.id,{entries:section.entries.filter(x=>x.id!==entry.id)})}><Trash2 size={15}/> Remove subsection</button></div>)}
 <div className="custom-section-actions"><button type="button" className="profile-outline-button" disabled={section.entries.length>=12} onClick={()=>update(section.id,{entries:[...section.entries,{id:crypto.randomUUID(),title:'',description:''}]})}><Plus size={16}/> Add subsection</button><button type="button" className="profile-text-button" onClick={()=>{if(window.confirm('Remove this entire section? Save changes to confirm.'))onChange(sections.filter(s=>s.id!==section.id));}}><Trash2 size={15}/> Remove section</button></div>
 </fieldset>)}
 {!onlyId&&<button type="button" className="profile-outline-button" disabled={sections.length>=12} onClick={()=>onChange([...sections,{id:crypto.randomUUID(),title:'',icon:'file',private:true,entries:[]}])}><Plus size={16}/> Add section</button>}
 </div>;
}
