import {useEffect,useState} from 'react';
export type AgentAnimation='waveform'|'orbital';
const key=(id:string)=>'defineai.agent-animation.'+id;
export function readAgentAnimation(id:string):AgentAnimation{try{return localStorage.getItem(key(id))==='orbital'?'orbital':'waveform';}catch{return 'waveform';}}
export function AgentAnimationPreference({userId}:{userId:string}){
 const [value,setValue]=useState<AgentAnimation>(()=>readAgentAnimation(userId));
 useEffect(()=>{setValue(readAgentAnimation(userId));},[userId]);
 return <label className="profile-preference-row"><div><p className="profile-preference-label">Interview agent animation</p><p className="profile-preference-description">Choose the speaking animation used in your interview room on this device.</p></div><select aria-label="Interview agent animation" value={value} onChange={e=>{const next=e.target.value==='orbital'?'orbital':'waveform';setValue(next);try{localStorage.setItem(key(userId),next);}catch{/* Device storage may be unavailable. */}}}><option value="waveform">Waveform</option><option value="orbital">Orbital</option></select></label>;
}
