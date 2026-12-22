import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { VerificationCodeInput, emptyVerificationCode } from '../components/auth/VerificationCodeInput';

function Harness(){
 const [digits,setDigits]=useState(emptyVerificationCode);
 return <><VerificationCodeInput digits={digits} onChange={setDigits}/><button disabled={digits.join('').length!==6}>Verify</button></>;
}
describe('Live OTP input',()=>{
 it('accepts pasted codes, advances focus and clears a preceding cell with backspace',()=>{
  render(<Harness/>);
  const cells=Array.from({length:6},(_,i)=>screen.getByLabelText('Digit '+(i+1)+' of 6') as HTMLInputElement);
  expect(screen.getByRole('button',{name:'Verify'})).toBeDisabled();
  fireEvent.change(cells[0],{target:{value:'4'}});
  expect(cells[1]).toHaveFocus();
  fireEvent.paste(cells[1],{clipboardData:{getData:()=> '482713'}});
  expect(cells.map(c=>c.value).join('')).toBe('482713');
  expect(screen.getByRole('button',{name:'Verify'})).toBeEnabled();
  fireEvent.change(cells[5],{target:{value:''}});
  fireEvent.keyDown(cells[5],{key:'Backspace'});
  expect(cells[4].value).toBe('');
  expect(cells[4]).toHaveFocus();
 });
});
