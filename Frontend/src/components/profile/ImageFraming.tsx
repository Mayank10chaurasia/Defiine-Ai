import {useEffect,useRef,useState} from 'react';
import {useAuth} from '../../context/AuthContext';
import {useProfile} from '../../context/ProfileContext';
import {UploadCloud} from 'lucide-react';

const initial={zoom:1,x:0,y:0,turn:0};
export function frameSize(w:number,h:number,turn:number,zoom:number){
  const [width,height]=turn%2?[h,w]:[w,h];
  const scale=zoom/Math.max(width,height);
  return {width:width*scale,height:height*scale,scale,fill:Math.max(width,height)/Math.min(width,height)};
}
const clamp=(x:number,limit:number)=>Math.max(-limit,Math.min(limit,x));
export function ImageFraming({source,round=false,onCancel,onSave}:{source:Blob;round?:boolean;onCancel:()=>void;onSave:(file:File)=>Promise<void>}){
  const dialog=useRef<HTMLDialogElement>(null),canvas=useRef<HTMLCanvasElement>(null);
  const drag=useRef<{x:number;y:number}|null>(null);
  const [image,setImage]=useState<HTMLImageElement|null>(null),[frame,setFrame]=useState(initial);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{
    const node=dialog.current!;node.showModal();
    const url=URL.createObjectURL(source),img=new Image();
    img.onload=()=>setImage(img);img.onerror=()=>setError('Unable to read this image. Choose a PNG or JPEG.');
    img.src=url;
    return ()=>{node.close();URL.revokeObjectURL(url);};
  },[source]);
  const size=frameSize(image?.naturalWidth||1,image?.naturalHeight||1,frame.turn,frame.zoom);
  const limitX=(1+size.width)/2-.02,limitY=(1+size.height)/2-.02;
  const x=clamp(frame.x,limitX),y=clamp(frame.y,limitY);
  useEffect(()=>{
    const c=canvas.current,ctx=c?.getContext('2d');if(!image||!ctx||!c)return;
    ctx.clearRect(0,0,c.width,c.height);ctx.save();ctx.imageSmoothingQuality='high';
    ctx.translate((.5+x)*c.width,(.5+y)*c.height);ctx.rotate(frame.turn*Math.PI/2);
    const w=image.naturalWidth*size.scale*c.width,h=image.naturalHeight*size.scale*c.height;
    ctx.drawImage(image,-w/2,-h/2,w,h);ctx.restore();
  },[image,frame,size.scale,x,y]);
  function move(dx:number,dy:number){setFrame(f=>({...f,x:clamp(x+dx,limitX),y:clamp(y+dy,limitY)}));}
  async function save(){
    if(!image||!canvas.current)return;
    setBusy(true);setError('');
    try{
      const blob=await new Promise<Blob|null>(resolve=>canvas.current!.toBlob(resolve,'image/png'));
      if(!blob)throw Error('Could not prepare this image.');
      await onSave(new File([blob],round?'profile.png':'company-logo.png',{type:'image/png'}));
      onCancel();
    }catch(e){setError(e instanceof Error?e.message:'Could not save.');setBusy(false);}
  }
  return <dialog ref={dialog} className="image-framing" aria-label={round?'Adjust profile photo':'Adjust company logo'} onCancel={e=>{e.preventDefault();if(!busy)onCancel();}}>
    <h2>{round?'Adjust profile photo':'Adjust company logo'}</h2>
    <p>Position and zoom the image inside the crop frame. Drag or use the arrow keys.</p>
    <canvas width="640" height="640" ref={canvas} tabIndex={0} aria-label="Image position. Use arrow keys to move." className={round?'round':''}
      onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY};}}
      onLostPointerCapture={()=>{drag.current=null;}}
      onPointerMove={e=>{if(!drag.current)return;const width=e.currentTarget.clientWidth;move((e.clientX-drag.current.x)/width,(e.clientY-drag.current.y)/width);drag.current={x:e.clientX,y:e.clientY};}}
      onKeyDown={e=>{const k=e.key;if(!k.startsWith('Arrow'))return;e.preventDefault();move(k==='ArrowLeft'?-.01:k==='ArrowRight'?.01:0,k==='ArrowUp'?-.01:k==='ArrowDown'?.01:0);}}/>
    <label>Zoom <output>{Math.round(frame.zoom*100)}%</output>
      <input type="range" min=".1" max={Math.max(5,size.fill)} step=".01" value={frame.zoom} onChange={e=>setFrame({...frame,x,y,zoom:Number(e.target.value)})}/>
    </label>
    <div><button type="button" onClick={()=>setFrame({...initial,turn:frame.turn})}>Fit</button>
      <button type="button" onClick={()=>setFrame({...initial,turn:frame.turn,zoom:size.fill})}>Fill</button>
      <button type="button" onClick={()=>setFrame({...frame,turn:(frame.turn+1)%4,x:-y,y:x})}>Rotate 90°</button>
      <button type="button" onClick={()=>setFrame(initial)}>Reset</button></div>
    {error&&<p role="alert">{error}</p>}
    <footer><button type="button" disabled={busy} onClick={onCancel}>Cancel</button><button type="button" disabled={!image||busy} onClick={save}>{busy?'Saving…':'Crop & apply'}</button></footer>
  </dialog>;
}

function usePhoto(){
  const {profile,file}=useProfile();
  const [url,setUrl]=useState('');
  const meta=profile?.photo;
  useEffect(()=>{let cancelled=false;let objectUrl='';setUrl('');if(meta)file('photo').then(blob=>{if(!cancelled&&blob){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}}).catch(()=>{});return()=>{cancelled=true;if(objectUrl)URL.revokeObjectURL(objectUrl);};},[meta,file]);
  return url;
}
export function CandidateAvatar({fallback,className='profile-logo-preview',fallbackImage}:{fallback:string;className?:string;fallbackImage?:string}){
  const url=usePhoto();
  return <span className={className} aria-hidden="true">{url?<img src={url} alt="" style={{width:'100%',height:'100%',objectFit:'cover',borderRadius:'50%'}}/>:fallbackImage?<img src={fallbackImage} alt="" title="Illustrated placeholder — no profile photo uploaded" style={{width:'100%',height:'100%',objectFit:'contain',borderRadius:'50%'}}/>:fallback}</span>;
}
export function PhotoField(){
  const {profile,upload,remove,file,preview}=useProfile();const {user}=useAuth();const input=useRef<HTMLInputElement>(null);
  const [source,setSource]=useState<Blob|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[drag,setDrag]=useState(false);
  const choose=(f?:File)=>{if(!f||busy)return;if(!['image/png','image/jpeg'].includes(f.type)||f.size>2*1024*1024){setError('Choose a PNG or JPEG up to 2 MB.');return;}setError('');setSource(f);};
  return <div className="profile-file"><div className={'file-line '+(profile?.photo?'has-file':'is-empty')+(drag?' is-dragging':'')} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);choose(e.dataTransfer.files[0])}}>
    <CandidateAvatar fallback={user?.name[0]||'C'} className="profile-logo-preview photo-large"/>
    <div className="profile-file-text"><strong>Profile photo (optional)</strong><span>PNG or JPEG · up to 2 MB{preview?' · Browser preview':''}</span>{!profile?.photo&&<span className="file-drop-hint">Drag and drop here, or choose a file.</span>}</div>
    <div className="file-actions"><input hidden ref={input} type="file" accept="image/png,image/jpeg" onChange={e=>{choose(e.target.files?.[0]);e.target.value='';}}/>
    <button type="button" className="profile-outline-button" disabled={busy} onClick={()=>input.current?.click()}><UploadCloud size={16} aria-hidden="true"/>{profile?.photo?'Change photo':'Upload photo'}</button>
    {profile?.photo&&<><button type="button" className="profile-text-button" disabled={busy} onClick={async()=>{try{const blob=await file('photo');if(blob)setSource(blob);else setError('Choose the photo again to adjust it.');}catch{setError('Could not retrieve photo.');}}}>Adjust</button><button type="button" className="profile-text-button" disabled={busy} onClick={async()=>{setBusy(true);try{await remove('photo');}catch{setError('Could not remove photo.');}finally{setBusy(false);}}}>Remove</button></>}</div></div>
    {error&&<p role="alert" className="profile-error">{error}</p>}
    {source&&<ImageFraming source={source} round onCancel={()=>setSource(null)} onSave={f=>upload('photo',f)}/>}
  </div>;
}
