// Group mono samples into 40 ms frames without blocking the UI thread.
class InterviewPCM extends AudioWorkletProcessor {
 constructor(){
  super()
  this.frame=new Int16Array(640)
  this.pos=0
 }
 process(inputs){
  const mono=inputs[0]?.[0]
  if(!mono)return true
  for(const sample of mono){
   this.frame[this.pos++]=Math.round(Math.max(-1,Math.min(1,sample))*32767)
   if(this.pos===640){
    this.port.postMessage(this.frame,[this.frame.buffer])
    this.frame=new Int16Array(640)
    this.pos=0
   }
  }
  return true
 }
}
registerProcessor('interview-pcm',InterviewPCM)
