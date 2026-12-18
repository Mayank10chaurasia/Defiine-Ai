import {useEffect,useState} from 'react';
import type {JobImage} from '../../types/domain';
import {fetchJobImage} from '../../api/client';
import './job-images.css';

export type JobImageChanges=Record<number,File|null>;

export function JobImageThumb({token,jobId,image,className=''}:{token:string;jobId:string;image:JobImage;className?:string}){
 const identity=jobId+':'+image.id+':'+token;
 const [loaded,setLoaded]=useState<{identity:string;url:string}|null>(null);
 const [failed,setFailed]=useState('');
 useEffect(()=>{
  if(!token)return;
  const controller=new AbortController();let objectURL='';
  fetchJobImage(token,jobId,image.slot,controller.signal).then(blob=>{if(!controller.signal.aborted){objectURL=URL.createObjectURL(blob);setLoaded({identity,url:objectURL});}}).catch(()=>{if(!controller.signal.aborted)setFailed(identity);});
  return()=>{controller.abort();if(objectURL)URL.revokeObjectURL(objectURL);};
 },[token,jobId,image.slot,identity]);
 const src=loaded?.identity===identity?loaded.url:'';
 return <div className={'job-image-frame '+className}>{src&&failed!==identity?<img src={src} alt={image.name} onError={()=>setFailed(identity)}/>:<span>{failed===identity?'Image unavailable':'Loading image…'}</span>}</div>;
}
function LocalImage({file}:{file:File}){
 const [url,setUrl]=useState('');
 useEffect(()=>{const src=URL.createObjectURL(file);setUrl(src);return()=>URL.revokeObjectURL(src);},[file]);
 return <div className="job-image-frame">{url&&<img src={url} alt={file.name}/>}</div>;
}
export function JobImageEditor({jobId,images,token,changes,onChange,disabled}:{jobId?:string;images:JobImage[];token:string;changes:JobImageChanges;onChange:(changes:JobImageChanges)=>void;disabled:boolean}){
 const [error,setError]=useState('');
 const select=(slot:number,file?:File)=>{
  if(!file)return;
  setError('');
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){setError('Choose PNG, JPEG or WebP, up to 5 MB per image.');return;}
  onChange({...changes,[slot]:file});
 };
 const remove=(slot:number)=>{const next={...changes};if(images.some(i=>i.slot===slot))next[slot]=null;else delete next[slot];onChange(next);};
 const undo=(slot:number)=>{const next={...changes};delete next[slot];onChange(next);};
 return <section className="job-image-editor"><h3>Job images</h3><p>Optional · Up to four images · PNG, JPEG or WebP · 5 MB each. Images are saved with the posting.</p>
 {error&&<p className="profile-error" role="alert">{error}</p>}
 <div className="job-image-grid">{[1,2,3,4].map(slot=>{
  const original=images.find(i=>i.slot===slot);
  const changed=Object.prototype.hasOwnProperty.call(changes,slot);
  const file=changes[slot];
  const visible=changed?Boolean(file):Boolean(original);
  return <div className="job-image-slot" key={slot}><strong>Image {slot}{slot===1?' · Cover':''}</strong>
   {file?<LocalImage file={file}/>:!changed&&original&&jobId?<JobImageThumb token={token} jobId={jobId} image={original}/>:<div className="job-image-frame job-image-empty"><span>{changed?'Will be removed':'No image'}</span></div>}
   <label className="profile-outline-button job-image-upload">{visible?'Replace':'Upload'}<input aria-label={'Upload job image '+slot} type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled} onChange={e=>{select(slot,e.target.files?.[0]);e.target.value='';}}/></label>
   <div className="job-image-actions">{visible&&<button type="button" disabled={disabled} className="profile-text-button" onClick={()=>remove(slot)}>Remove</button>}{changed&&<button type="button" disabled={disabled} className="profile-text-button" onClick={()=>undo(slot)}>Undo</button>}</div>
  </div>;
 })}</div>
 </section>;
}
export function JobImageGallery({token,jobId,images}:{token:string;jobId:string;images:JobImage[]}){
 const [selected,setSelected]=useState(images[0]?.slot);
 const image=images.find(i=>i.slot===selected)||images[0];
 if(!image)return null;
 return <section className="job-image-gallery"><JobImageThumb token={token} jobId={jobId} image={image} className="job-gallery-main"/>{images.length>1&&<div className="job-gallery-thumbs">{images.map(i=><button type="button" key={i.slot} aria-label={'View job image '+i.slot} aria-pressed={i.slot===image.slot} onClick={()=>setSelected(i.slot)}><JobImageThumb token={token} jobId={jobId} image={i}/></button>)}</div>}</section>;
}
