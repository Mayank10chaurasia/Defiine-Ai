import {useCallback,useEffect,useRef,useState,type RefObject} from 'react';
import {ApiError,interviewSpeech} from '../../api/client';
import {VoiceGate} from './VoiceGate';
import {selectWarmBrowserVoice} from '../../utils/tts';

export function useQuestionVoice(token:string,id:string,turn:number,prompt:string,enabled:boolean,auto:boolean){
 const [speaking,setSpeaking]=useState(false);
 const [status,setStatus]=useState('');
 const current=useRef<AbortController|null>(null);
 const stop=useCallback(()=>{
  current.current?.abort();
  current.current=null;
  setSpeaking(false);
  setStatus('');
 },[]);
 const play=useCallback(async()=>{
  if(!enabled||!prompt)return;
  stop();
  const controller=new AbortController();
  current.current=controller;
  const {signal}=controller;
  setSpeaking(true);setStatus('Preparing voice…');
  const finish=(message='')=>{
   if(signal.aborted)return;
   stop();setStatus(message);
  };
  if(token&&id){
   try{
    const response=await interviewSpeech(token,id,turn,signal);
    if(signal.aborted)return;
    if(response.audio_b64){
     const audio=new Audio('data:audio/wav;base64,'+response.audio_b64);
     signal.addEventListener('abort',()=>{audio.onended=null;audio.onerror=null;audio.pause();audio.removeAttribute('src')},{once:true});
     audio.onended=()=>finish();
     audio.onerror=()=>finish('Audio failed. Select Listen to retry.');
     await audio.play();
     if(!signal.aborted)setStatus('Speaking · Magpie');
     return;
    }
   }catch(error){
    if(signal.aborted)return;
    if(error instanceof ApiError&&[401,403,404,409].includes(error.status)){finish();return}
   }
  }
  if(signal.aborted)return;
  if(!('speechSynthesis' in window)){finish('Audio unavailable. Read the question.');return}
  const speech=new SpeechSynthesisUtterance(prompt);
  const warmVoice=selectWarmBrowserVoice();
  if(warmVoice)speech.voice=warmVoice;
  speech.rate=0.94;
  speech.pitch=0.98;
  signal.addEventListener('abort',()=>{speech.onstart=null;speech.onend=null;speech.onerror=null;window.speechSynthesis.cancel()},{once:true});
  speech.onend=()=>finish();
  speech.onerror=()=>finish('Select Listen to retry.');
  speech.onstart=()=>{if(!signal.aborted)setStatus('Speaking')};
  window.speechSynthesis.speak(speech);
 },[enabled,token,id,turn,prompt,stop]);
 const last=useRef('');
 useEffect(()=>{
  if(!enabled){stop();return}
  const key=id+':'+turn+':'+prompt;
  if(auto&&prompt&&last.current!==key){
   const timer=window.setTimeout(()=>{last.current=key;void play()},80);
   return ()=>{window.clearTimeout(timer);stop()};
  }
  return stop;
 },[auto,enabled,id,turn,prompt,play,stop]);
 return {speaking,status,stop,play};
}

type Props={
 trackAnswer:(active:boolean)=>void;
 stream:RefObject<MediaStream|null>; token:string; id:string; turn:number;
 speaking:boolean; disabled:boolean; interrupt:()=>void;
 submit:(audio:string,seconds:number)=>void; exit:()=>void;
};

export function HandsFree(props:Props){
 const latest=useRef(props);
 latest.current=props;
 const [state,setState]=useState('Connecting microphone…');
 const [draft,setDraft]=useState('');
 const [retry,setRetry]=useState<{audio:string;seconds:number}>();
 const finishNow=useRef<(()=>void)|null>(null);
 const {disabled,stream,token,id,turn}=props;
 useEffect(()=>{
  if(disabled||retry)return;
  const controller=new AbortController();
  const {signal}=controller;
  let ctx:AudioContext|undefined;
  let node:AudioWorkletNode|undefined;
  let gate=new VoiceGate();
  let pending=false;
  let done=false;
  const close=()=>{
   latest.current.trackAnswer(false);
   controller.abort();
   if(node){node.port.onmessage=null;node.disconnect()}
   if(ctx&&ctx.state!=='closed')void ctx.close().catch(()=>{});
   ctx=undefined;
   finishNow.current=null;
  };
  const finish=()=>{
   if(done||signal.aborted||!gate.active||latest.current.disabled)return;
   done=true;
   const clip=gate.encode(true);
   close();
   setRetry(clip);
   latest.current.submit(clip.audio,clip.seconds);
  };
  const caption=async()=>{
   if(pending)return;
   pending=true;
   try{
    const result=await interviewSpeech(token,id,turn,signal,gate.encode(false).audio);
    if(!signal.aborted&&result.text)setDraft(prev=>(prev+' '+result.text).trim());
   }catch{if(!signal.aborted)setDraft(prev=>prev+' [caption unavailable]')}
   finally{pending=false}
  };
  async function start(){
   const track=stream.current?.getAudioTracks()[0];
   if(!track?.enabled||track.readyState!=='live')throw new Error();
   ctx=new AudioContext({sampleRate:16000});
   await ctx.resume();
   if(signal.aborted)return;
   await ctx.audioWorklet.addModule('/interview-pcm.js');
   if(signal.aborted)return;
   node=new AudioWorkletNode(ctx,'interview-pcm',{channelCount:1,channelCountMode:'explicit'});
   const source=ctx.createMediaStreamSource(new MediaStream([track]));
   const silent=ctx.createGain();silent.gain.value=0;
   source.connect(node).connect(silent).connect(ctx.destination);
   setState('Listening · speak to interrupt');
   node.port.onmessage=({data}:MessageEvent<Int16Array>)=>{
    if(signal.aborted||latest.current.disabled||!document.fullscreenElement)return;
    const event=gate.push(data,latest.current.speaking);
    if(event==='start'){
     latest.current.interrupt();
     latest.current.trackAnswer(true);
     setState('Recording · 2.2 seconds of silence sends your answer');
     finishNow.current=finish;
    }else if(event==='discard'){
     latest.current.trackAnswer(false);gate=new VoiceGate();finishNow.current=null;setState('Listening · speak to interrupt');
    }else if(event==='stop')finish();
    else if(event==='chunk'&&!pending)void caption();
    else if(event==='chunk'&&pending){
     // Drop a delayed preview chunk. The full answer is still transcribed on submission.
     gate.encode(false);
    }
   };
  }
  setDraft('');
  void start().catch(()=>{if(!signal.aborted){close();setState('Live audio unavailable. Switch to manual recording.')}});
  return close;
 },[disabled,stream,token,id,turn,retry]);
 return <div className="voice-answer-controls">
  <p role="status">{disabled?'Hands-free paused':retry?'Answer retained. Retry or record again.':state}</p>
  {draft&&<p style={{maxHeight:'4em',overflowY:'auto',overflowWrap:'anywhere'}}>Live draft · {draft}</p>}
  <div>
   {retry?<><button type="button" className="browse-apply-button" disabled={disabled} onClick={()=>props.submit(retry.audio,retry.seconds)}>Retry answer</button>
   <button type="button" className="call-secondary-button" disabled={disabled} onClick={()=>setRetry(undefined)}>Record again</button></>:
   <button type="button" className="browse-apply-button" disabled={disabled||!finishNow.current} onClick={()=>finishNow.current?.()}>Send now</button>}
   <button type="button" className="call-secondary-button" onClick={props.exit}>Exit hands-free</button>
  </div>
 </div>;
}