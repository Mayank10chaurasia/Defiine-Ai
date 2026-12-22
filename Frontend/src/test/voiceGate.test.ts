import {expect,it} from 'vitest';
import {VoiceGate} from '../components/interview/VoiceGate';

const loud=new Int16Array(640).fill(5000);
const quiet=new Int16Array(640);
it('ignores noise and interrupts speech after sustained voice',()=>{
 const g=new VoiceGate();
 for(let i=0;i<5;i++)expect(g.push(loud,true)).toBe('waiting');
 expect(g.push(quiet,true)).toBe('waiting');
 for(let i=0;i<5;i++)g.push(loud,true);
 expect(g.push(loud,true)).toBe('start');
});
it('retains the full answer across captions and waits 2.2 seconds for silence',()=>{
 const g=new VoiceGate();
 for(let i=0;i<74;i++)g.push(loud,false);
 expect(g.push(loud,false)).toBe('chunk');
 expect(atob(g.encode(false).audio).length).toBe(96000);
 for(let i=0;i<54;i++)expect(g.push(quiet,false)).toBe('listening');
 expect(g.push(quiet,false)).toBe('stop');
 expect(atob(g.encode(true).audio).length).toBe(130*1280);
});
it('discards short bursts without submitting',()=>{
 const g=new VoiceGate();
 for(let i=0;i<4;i++)g.push(loud,false);
 for(let i=0;i<54;i++)g.push(quiet,false);
 expect(g.push(quiet,false)).toBe('discard');
});