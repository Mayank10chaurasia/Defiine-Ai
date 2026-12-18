import { useId, useRef } from 'react';

export const emptyVerificationCode = () => Array<string>(6).fill('');

export function VerificationCodeInput({digits,onChange,disabled=false,errorId}:
 {digits:string[];onChange:(value:string[])=>void;disabled?:boolean;errorId?:string}) {
 const id=useId();
 const inputs=useRef<(HTMLInputElement|null)[]>([]);
 const focus=(i:number)=>inputs.current[Math.max(0,Math.min(5,i))]?.focus();
 const insert=(index:number,raw:string)=>{
   const value=raw.replace(/\D/g,'');
   const next=[...digits];
   if (!value) { next[index]=''; onChange(next); return; }
   const start=value.length>=6?0:index;
   value.slice(0,6-start).split('').forEach((d,i)=>next[start+i]=d);
   onChange(next);focus(start+value.length);
 };
 return <div className="verification-code-field">
   <label id={id}>Verification code</label>
   <div className="otp-grid" role="group" aria-labelledby={id}>
     {digits.map((digit,i)=><input key={i} ref={node=>{inputs.current[i]=node;}} type="text" inputMode="numeric"
       autoComplete={i===0?'one-time-code':'off'} maxLength={6} value={digit} disabled={disabled}
       aria-label={'Digit '+(i+1)+' of 6'} aria-invalid={Boolean(errorId)} aria-describedby={errorId}
       onFocus={e=>e.currentTarget.select()} onChange={e=>insert(i,e.target.value)}
       onPaste={e=>{e.preventDefault();insert(i,e.clipboardData.getData('text'));}}
       onKeyDown={e=>{
         if(e.key==='Backspace'&&!digit&&i>0){e.preventDefault();const next=[...digits];next[i-1]='';onChange(next);focus(i-1);}
         else if(e.key==='ArrowLeft'){e.preventDefault();focus(i-1);}
         else if(e.key==='ArrowRight'){e.preventDefault();focus(i+1);}
       }}/>)}
   </div>
 </div>;
}
