import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider, AUTH_TOKEN_STORAGE_KEY } from '../context/AuthContext';
import { ProfileProvider } from '../context/ProfileContext';
import { ProfileGate } from '../components/profile/ProfileGate';
import { ProfileSettings } from '../components/profile/AccountProfileEditor';
import { emptyProfile } from '../types/profile';

const user={id:'test-candidate',name:'Test Candidate',email:'test@example.test',role:'candidate',createdAt:'2026-01-01'};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});

describe('Role-specific profile onboarding',()=>{
  beforeEach(()=>{localStorage.setItem(AUTH_TOKEN_STORAGE_KEY,'test-token');});
  afterEach(()=>{cleanup();vi.restoreAllMocks();localStorage.clear();});
  it('uploads a PDF, saves school marks and semesters and completes setup',async()=>{
    let profile=emptyProfile('candidate');
    const calls=vi.spyOn(globalThis,'fetch').mockImplementation(async(input,options)=>{
      const path=String(input);
      if(path.endsWith('/api/auth/me'))return json({user});
      if(path.endsWith('/api/profile/files/resume')){
        expect(options?.body).toBeInstanceOf(FormData);
        expect(new Headers(options?.headers).has('Content-Type')).toBe(false);
        profile={...profile,resume:{name:'test.pdf',size:16,contentType:'application/pdf',updatedAt:'2026-01-01'}};
        return json({profile});
      }
      if(path.endsWith('/api/profile')&&options?.method==='PUT'){
        const data=JSON.parse(String(options.body));expect(data.candidate.grade10.value).toBe(91.25);expect(data.candidate.semesters[0].semester).toBe(1);expect(data.candidate.links.linkedin).toBe('https://example.test/linkedin');
        profile={...profile,candidate:data.candidate,completed:data.complete};return json({profile});
      }
      if(path.endsWith('/api/profile'))return json({profile});
      return json({},404);
    });
    render(<AuthProvider><ProfileProvider><MemoryRouter><ProfileGate role="candidate"><div>Dashboard opened</div></ProfileGate></MemoryRouter></ProfileProvider></AuthProvider>);
    await screen.findByRole('heading',{name:'Candidate setup'});
    fireEvent.click(await screen.findByRole('button',{name:'Next'}));
    await screen.findByLabelText('10th marks');
    fireEvent.change(screen.getByLabelText('10th marks'),{target:{value:'91.25'}});
    const ug=within(screen.getByRole('group',{name:"Undergraduate / bachelor's"}));
    fireEvent.click(ug.getByLabelText('Status'));fireEvent.click(ug.getByRole('option',{name:'Currently pursuing'}));
    fireEvent.click(ug.getByLabelText('Completed semesters'));fireEvent.click(ug.getByRole('option',{name:'1',exact:true}));
    fireEvent.change(screen.getByLabelText('Semester 1'),{target:{value:'8.4'}});
    fireEvent.click(screen.getByRole('button',{name:'Next'}));
    const input=document.querySelector('input[accept*=pdf]')!;
    fireEvent.change(input,{target:{files:[new File(['%PDF-1.7 test'],'test.pdf',{type:'application/pdf'})]}});
    await screen.findByText('test.pdf');
    fireEvent.click(screen.getByRole('button',{name:'Next'}));
    fireEvent.click(screen.getByRole('button',{name:'Next'}));
    fireEvent.change(screen.getByLabelText('LinkedIn'),{target:{value:'https://example.test/linkedin'}});
    fireEvent.click(screen.getByRole('button',{name:'Complete setup'}));
    await waitFor(()=>expect(screen.getByText('Dashboard opened')).toBeTruthy());
    expect(calls).toHaveBeenCalled();
  });
  it('shows editable details and password reset link in settings',async()=>{
    vi.spyOn(globalThis,'fetch').mockImplementation(async(input)=>{
      if(String(input).endsWith('/api/auth/me'))return json({user});
      if(String(input).endsWith('/api/profile'))return json({profile:{...emptyProfile('candidate'),completed:true}});
      return json({},404);
    });
    render(<AuthProvider><ProfileProvider><MemoryRouter><ProfileSettings/></MemoryRouter></ProfileProvider></AuthProvider>);
    await screen.findByLabelText('Full name');
    fireEvent.click(screen.getByRole('button',{name:'Education'}));
    expect(screen.getByLabelText('12th marks')).toBeInTheDocument();
    expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Security'}));
    expect(screen.getByRole('link',{name:'Reset password'})).toHaveAttribute('href','/forgot-password');
  });
});
