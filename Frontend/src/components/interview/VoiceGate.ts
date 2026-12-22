// A frame represents 40 ms at 16 kHz. Retain the onset while rejecting short noise bursts.
export class VoiceGate {
 private floor=0.004;
 private onset=0;
 private silence=0;
 private voiced=0;
 private lead:Int16Array[]=[];
 private frames:Int16Array[]=[];
 private sent=0;
 get active(){return this.frames.length>0}
 push(frame:Int16Array,playing:boolean){
  let power=0;
  for(const x of frame)power+=(x/32768)**2;
  const rms=Math.sqrt(power/frame.length);
  const speech=rms>Math.max(playing?0.03:0.012,this.floor*3);
  if(!this.active){
   if(!speech)this.floor=Math.min(.02,this.floor*.97+rms*.03);
   this.lead.push(frame);
   if(this.lead.length>10)this.lead.shift();
   this.onset=speech?this.onset+1:0;
   if(this.onset<(playing?6:4))return 'waiting';
   this.voiced=this.onset;
   this.frames=this.lead;
   return 'start';
  }
  this.frames.push(frame);
  if(speech)this.voiced++;
  this.silence=speech?0:this.silence+1;
  if(this.silence>=55||this.frames.length>=4500)return this.voiced>=8?'stop':'discard';
  if(this.frames.length-this.sent>=75)return 'chunk';
  return 'listening';
 }
 encode(full:boolean){
  const frames=this.frames.slice(full?0:this.sent);
  if(!full)this.sent=this.frames.length;
  let bytes='';
  for(const frame of frames)bytes+=String.fromCharCode(...new Uint8Array(frame.buffer,frame.byteOffset,frame.byteLength));
  return {audio:btoa(bytes),seconds:Math.ceil(frames.length/25)};
 }
}