import {useEffect,useRef,useState,type RefObject} from 'react';
import {Mic,Square} from 'lucide-react';

import {measurePose,PoseCalibration} from './PoseCalibration';

export function useInterviewTracking(video:RefObject<HTMLVideoElement|null>,enabled:boolean){
 const samples=useRef<Record<string,number|boolean>[]>([]);
 const recording=useRef(false);
 const calibration=useRef(new PoseCalibration());
 const [status,setStatus]=useState('');
 const trackAnswer=(active:boolean)=>{
  recording.current=active;
  if(active)samples.current=[];
 };
 useEffect(()=>{
  calibration.current=new PoseCalibration();
  if(!enabled){setStatus('');return}
  let closed=false,timer=0,lastFrame=-1;
  let detector:import('@mediapipe/tasks-vision').FaceLandmarker|undefined;
  setStatus('Starting camera tracking…');
  async function start(){
   const {FaceLandmarker,FilesetResolver}=await import('@mediapipe/tasks-vision');
   const files=await FilesetResolver.forVisionTasks('/vision');
   if(closed)return;
   detector=await FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'/vision/face_landmarker.task'},runningMode:'VIDEO',numFaces:3});
   if(closed){detector.close();return}
   timer=window.setInterval(()=>{
    const frame=video.current;
    if(!frame||frame.readyState<2||!detector||frame.currentTime===lastFrame||document.hidden||!document.hasFocus())return;
    lastFrame=frame.currentTime;
    try{
     const faces=detector.detectForVideo(frame,performance.now()).faceLandmarks;
     const pose=faces.length===1?measurePose(faces[0],frame.videoWidth,frame.videoHeight):null;
     const c=calibration.current;
     // Never estimate the neutral position from an answer in progress.
     const delta=recording.current&&!c.ready?null:c.measure(pose);
     if(recording.current){
      samples.current.push({timestamp_ms:Date.now(),faces_detected:faces.length,calibrated:false,...delta});
      if(samples.current.length>1200)samples.current.shift();
     }
     setStatus(!pose?'Tracking paused · face or eyes unclear':!c.ready?
      recording.current?'Calibration paused':'Look at the center of the screen for 3 seconds':
      recording.current?'Tracking voice response':'Camera calibrated');
    }catch{window.clearInterval(timer);setStatus('Camera tracking unavailable')}
   },200);
  }
  void start().catch(()=>{if(!closed)setStatus('Camera tracking unavailable')});
  return ()=>{closed=true;window.clearInterval(timer);detector?.close()};
 },[enabled,video]);
 const reset=()=>{calibration.current=new PoseCalibration();samples.current=[]};
 return {samples,status,trackAnswer,reset};
}

async function encodeVoice(blob:Blob){
 const context=new OfflineAudioContext(1,1,16000);
 const audio=await context.decodeAudioData(await blob.arrayBuffer());
 const mono=audio.getChannelData(0);
 const pcm=new DataView(new ArrayBuffer(mono.length*2));
 for(let i=0;i<mono.length;i++)pcm.setInt16(i*2,Math.max(-1,Math.min(1,mono[i]))*32767,true);
 const bytes=new Uint8Array(pcm.buffer);
 let raw='';
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return {audio:btoa(raw),seconds:Math.ceil(audio.duration)};
}

export function InterviewRecorder({trackAnswer,stream,disabled,busy,submit,liveDisabled,enableLive}:{trackAnswer:(active:boolean)=>void;liveDisabled:boolean;enableLive:()=>void;stream:RefObject<MediaStream|null>;disabled:boolean;busy:boolean;submit:(audio:string,seconds:number)=>void}){
 const recorder=useRef<MediaRecorder|null>(null);
 const [clip,setClip]=useState<{audio:string;seconds:number}>();
 const [state,setState]=useState('Ready for your voice response');
 const listening=state==='Recording (up to 3 minutes)';
 const converting=state==='Processing audio…';
 const timer=useRef(0);
 useEffect(()=>()=>{
  window.clearTimeout(timer.current);
  trackAnswer(false);const r=recorder.current;recorder.current=null;
  if(r?.state==='recording')r.stop();
 },[]);
 useEffect(()=>{if(disabled&&recorder.current?.state==='recording')recorder.current.stop()},[disabled]);
 function record(){
  try{
   const track=stream.current?.getAudioTracks()[0];
   if(!track?.enabled||track.readyState!=='live')throw new Error();
   const r=new MediaRecorder(new MediaStream([track]));
   recorder.current=r;setClip(undefined);
   const chunks:Blob[]=[];
   r.ondataavailable=e=>chunks.push(e.data);
   r.onstop=async()=>{
    window.clearTimeout(timer.current);
    if(recorder.current!==r)return;
    trackAnswer(false);
    setState('Processing audio…');
    try{
     const result=await encodeVoice(new Blob(chunks,{type:r.mimeType}));
     if(recorder.current===r){setClip(result);setState('Voice response captured')}
    }catch{setState('Could not decode audio. Retry or use text.')}
   };
   r.start();trackAnswer(true);setState('Recording (up to 3 minutes)');
   timer.current=window.setTimeout(()=>{if(r.state==='recording')r.stop()},180000);
  }catch{setState('Microphone unavailable. Check permissions or use text.')}
 }
 return <div className="voice-answer-controls" aria-label="Voice response"><p role="status">{busy?'Submitting…':state}</p><div>
 {!listening&&!clip&&!converting&&<button type="button" className="call-secondary-button" disabled={busy||liveDisabled} onClick={enableLive}>Hands-free · stream and auto-send</button>}
 <button type="button" className="call-secondary-button" disabled={disabled||busy||converting} onClick={()=>listening?recorder.current?.stop():record()}>{listening?<Square size={16}/>:<Mic size={16}/>} {listening?'Stop recording':clip?'Record again':'Start voice response'}</button>
 <button type="button" className="browse-apply-button" disabled={disabled||busy||!clip} onClick={()=>clip&&submit(clip.audio,clip.seconds)}>Submit voice response</button>
 </div></div>
}