import {useEffect,useId,useRef,useState} from 'react';
import {Calendar,Clock,ChevronLeft,ChevronRight} from 'lucide-react';
import {SelectDropdown} from './SelectDropdown';
type Kind='date'|'month'|'time';
interface Props {value:string;onChange:(value:string)=>void;kind?:Kind;name?:string;required?:boolean;min?:string;max?:string;ariaLabel?:string;disabled?:boolean}
const pad=(n:number)=>String(n).padStart(2,'0');
const months=Array.from({length:12},(_,i)=>({value:String(i+1),label:new Date(2024,i,1).toLocaleDateString('en-GB',{month:'long'})}));
const format=(y:number,m:number,d?:number)=>`${y}-${pad(m)}${d==null?'':'-'+pad(d)}`;
const valid=(s:string,kind:Kind,min?:string,max?:string)=>{
 if(!s)return true;
 if(kind==='time')return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
 const match=s.match(kind==='month'?/^(\d{4})-(\d{2})$/:/^(\d{4})-(\d{2})-(\d{2})$/);if(!match)return false;
 const y=Number(match[1]),m=Number(match[2]),d=Number(match[3]||1);
 return y>=1900&&y<=2100&&m>=1&&m<=12&&d>=1&&d<=new Date(y,m,0).getDate()&&(!min||s>=min)&&(!max||s<=max);
};
export function CalendarField({value,onChange,kind='date',name,required=false,min,max,ariaLabel,disabled=false}:Props){
 const id=useId(),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),input=useRef<HTMLInputElement>(null);
 const now=new Date();const [year,setYear]=useState(now.getFullYear()),[month,setMonth]=useState(now.getMonth()+1),[hour,setHour]=useState('09');const [open,setOpen]=useState(false),[above,setAbove]=useState(false);
 useEffect(()=>{input.current?.setCustomValidity(valid(value,kind,min,max)?'':'Enter a valid '+kind+(min?' on or after '+min:'')+(max?' on or before '+max:''));},[value,kind,min,max]);
 useEffect(()=>{if(!open)return;const close=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false)};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[open]);
 const choose=(s:string)=>{if(s&&!valid(s,kind,min,max))return;onChange(s);setOpen(false);trigger.current?.focus();};
 const toggle=()=>{if(open){setOpen(false);return;}const rect=trigger.current?.getBoundingClientRect();setAbove(Boolean(rect&&window.innerHeight-rect.bottom<350&&rect.top>window.innerHeight-rect.bottom));if(valid(value,kind)&&value){if(kind==='time')setHour(value.slice(0,2));else{setYear(Number(value.slice(0,4)));setMonth(Number(value.slice(5,7)));}}setOpen(true);};
 const move=(dir:number)=>{const d=new Date(year,month-1+dir,1);if(d.getFullYear()<1900||d.getFullYear()>2100)return;setYear(d.getFullYear());setMonth(d.getMonth()+1);};
 const offset=(new Date(year,month-1,1).getDay()+6)%7,days=new Date(year,month,0).getDate();
 const years=Array.from({length:201},(_,i)=>({value:String(1900+i),label:String(1900+i)}));
 const Icon=kind==='time'?Clock:Calendar;
 return <div className="themed-calendar-field" ref={root} onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false);trigger.current?.focus();}}}>
   <div className="themed-calendar-entry"><input id={id} ref={input} type="text" name={name} required={required} disabled={disabled} aria-label={ariaLabel||undefined} placeholder={kind==='date'?'YYYY-MM-DD':kind==='month'?'YYYY-MM':'HH:MM'} value={value} onChange={e=>onChange(e.target.value)} autoComplete="off"/><button type="button" ref={trigger} aria-label={'Open '+kind+' picker'} aria-expanded={open} disabled={disabled} onClick={toggle}><Icon size={18}/></button></div>
   {open&&<div className="themed-calendar-popup" data-above={above} role="group" aria-label={kind+' picker'}>
    {kind==='time'?<><div className="themed-calendar-selects"><SelectDropdown ariaLabel="Hour" value={hour} options={Array.from({length:24},(_,i)=>({value:pad(i),label:pad(i)}))} onChange={setHour}/></div><div className="themed-time-grid">{Array.from({length:60},(_,i)=>{const time=hour+':'+pad(i);return <button key={i} type="button" aria-pressed={value===time} onClick={()=>choose(time)}>{time}</button>})}</div></>:<>
    <div className="themed-calendar-selects"><SelectDropdown ariaLabel="Year" value={String(year)} searchable options={years} onChange={v=>setYear(Number(v))}/>{kind==='date'&&<SelectDropdown ariaLabel="Month" value={String(month)} options={months} onChange={v=>setMonth(Number(v))}/>}</div>
    {kind==='month'?<div className="themed-month-grid">{months.map((m,i)=>{const next=format(year,i+1);return <button type="button" key={m.value} disabled={!valid(next,kind,min,max)} aria-pressed={value===next} onClick={()=>choose(next)}>{m.label.slice(0,3)}</button>})}</div>:<><div className="themed-calendar-nav"><button type="button" onClick={()=>move(-1)} aria-label="Previous month"><ChevronLeft size={17}/></button><strong>{months[month-1].label} {year}</strong><button type="button" onClick={()=>move(1)} aria-label="Next month"><ChevronRight size={17}/></button></div><div className="themed-day-grid">{['Mo','Tu','We','Th','Fr','Sa','Su'].map(d=><small key={d}>{d}</small>)}{Array.from({length:offset},(_,i)=><span key={'empty'+i}/>)}{Array.from({length:days},(_,i)=>{const next=format(year,month,i+1);return <button type="button" key={next} aria-label={next} aria-pressed={value===next} disabled={!valid(next,kind,min,max)} onClick={()=>choose(next)}>{i+1}</button>})}</div></>}</>}
    {!required&&<button className="themed-calendar-clear" type="button" onClick={()=>choose('')}>Clear</button>}
   </div>}
 </div>;
}
