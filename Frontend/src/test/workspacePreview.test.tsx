import { act, cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

// jsdom lacks the native dialog methods used by both workspace modals.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState({}, '', '/');
});

async function openPreview(path: string, role: string) {
  vi.stubGlobal('scrollTo',vi.fn());
  vi.stubEnv('VITE_APPROVED_PREVIEW','true');
  sessionStorage.setItem('defineai_auth_token_v1','preview-'+role);
  history.replaceState({},'',path);
  const {AuthProvider}=await import('../context/AuthContext');
  const {ProfileProvider}=await import('../context/ProfileContext');
  const {PlatformProvider}=await import('../context/PlatformContext');
  const {default:App}=await import('../App');
  render(<AuthProvider><ProfileProvider><PlatformProvider><BrowserRouter><App/></BrowserRouter></PlatformProvider></ProfileProvider></AuthProvider>);
}

it('opens a candidate profile from the directory, closes it and changes the navbar theme',async()=>{
  sessionStorage.setItem('defineai_profile_deferred','usr-demo-recruiter:recruiter');
  await openPreview('/company?tab=candidates','recruiter');
  const rows=await screen.findAllByRole('button',{name:/View profile/i},{timeout:5000});
  fireEvent.click(rows[0]);
  const profilePanel=await screen.findByRole('dialog');
  expect(within(profilePanel).getByRole('heading',{name:'Candidate profile'})).toBeInTheDocument();
  fireEvent(profilePanel, new Event('cancel', {cancelable:true}));
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  const reviewButtons=await screen.findAllByRole('button',{name:/^Review /i},{timeout:5000});
  fireEvent.click(reviewButtons[0]);
  const panel=await screen.findByRole('dialog');
  expect(within(panel).getByRole('heading',{name:'Candidate review'})).toBeInTheDocument();
  expect(within(panel).getByRole('button',{name:'Applications',exact:true})).toHaveAttribute('aria-pressed','true');
  expect(within(panel).getByText('Applied',{exact:true})).toBeInTheDocument();
  fireEvent.click(within(panel).getByRole('button',{name:'Interview history',exact:true}));
  expect(within(panel).getByRole('heading',{name:'Interview history'})).toBeInTheDocument();
  fireEvent.click(within(panel).getByRole('button',{name:'Scorecard',exact:true}));
  expect(within(panel).getByText('Interview scores will appear after the candidate completes an interview.')).toBeInTheDocument();
  fireEvent.click(within(panel).getByRole('button',{name:'Recruiter notes',exact:true}));
  expect(within(panel).getByLabelText('Recruiter notes')).toBeInTheDocument();
  fireEvent.click(within(panel).getByRole('button',{name:'View profile',exact:true}));
  expect(within(panel).getByRole('heading',{name:'Candidate profile'})).toBeInTheDocument();
  fireEvent(panel, new Event('cancel', {cancelable:true}));
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(screen.getByLabelText('Switch to dark mode'));
  expect(screen.getByLabelText('Switch to light mode')).toBeInTheDocument();
},30000);

it('opens the active sample directly without a recruiter login',async()=>{
  sessionStorage.setItem('defineai_profile_deferred','usr-demo-candidate:candidate');
  await openPreview('/candidate/interview/tpl-staff-go-platform?preview=live','candidate');
  expect(await screen.findByText('Design preview',{}, {timeout:5000})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Show recruiter tile preview'}));
  expect(screen.getByLabelText('Recruiter tile design preview')).toBeInTheDocument();
  expect(screen.getByText('Design preview · No remote video')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Hide recruiter tile',exact:true}));
  expect(screen.queryByLabelText('Recruiter tile design preview')).toBeNull();
  const speak = vi.fn();
  vi.stubGlobal('speechSynthesis', { speak, cancel: vi.fn() });
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(readonly text: string) {} });
  fireEvent.click(await screen.findByRole('button', { name: 'Question first' }));
  fireEvent.click(screen.getByRole('button', { name: 'Listen to question' }));
  const speech = speak.mock.calls[0][0];
  expect(screen.queryByText('Speaking')).toBeNull();
  act(() => speech.onstart());
  expect(screen.getByText('Speaking')).toBeInTheDocument();
  act(() => speech.onend());
  expect(screen.queryByText('Speaking')).toBeNull();
},15000);

it('shows only the real logo upload option below company details',async()=>{
  await openPreview('/company?tab=settings','recruiter');
  expect(await screen.findByRole('heading',{name:'Company information'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Next'}));
  expect(screen.getByRole('heading',{name:'Recruiter information',level:2})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Next'}));
  expect(screen.getByRole('heading',{name:'Links & socials'})).toBeInTheDocument();
  expect(screen.getByRole('textbox',{name:'Website'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Next'}));
  expect(screen.getByRole('heading',{name:'Company logo'})).toBeInTheDocument();
  const browse=screen.getByRole('button',{name:'Browse files'});
  expect(browse.closest('.profile-upload-zone')).toBeTruthy();
  expect(screen.queryByRole('button',{name:'Use sample logo'})).not.toBeInTheDocument();
  expect(screen.getByLabelText('Upload logo')).toHaveAttribute('accept','image/png,image/jpeg');
  expect(browse).toBeEnabled();
},15000);

it('keeps candidate education and resume setup available',async()=>{
  await openPreview('/candidate?tab=settings','candidate');
  expect(await screen.findByRole('heading',{name:'Candidate setup'})).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button',{name:'Next'}));
  expect(screen.getByRole('heading',{name:'Higher education'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Next'}));
  expect(await screen.findByRole('button',{name:'Upload resume'})).toBeEnabled();
},15000);

it('fits the whole image, fills the frame, and swaps dimensions on rotation',async()=>{
  const {frameSize}=await import('../components/profile/ImageFraming');
  const fit=frameSize(800,400,0,1);
  expect([fit.width,fit.height]).toEqual([1,.5]);
  const fill=frameSize(800,400,0,fit.fill);
  expect([fill.width,fill.height]).toEqual([2,1]);
  const rotated=frameSize(800,400,1,1);
  expect([rotated.width,rotated.height]).toEqual([.5,1]);
});

it('shares a candidate application and HR scheduling state across preview roles',async()=>{
  sessionStorage.setItem('defineai_profile_deferred','usr-demo-recruiter:recruiter');
  await openPreview('/company?tab=interviews','recruiter');
  fireEvent.click(await screen.findByRole('button',{name:'Schedule interview'}));
  const heading=await screen.findByRole('heading',{name:'Create an interview'});
  expect(heading).toBeInTheDocument();
  const region=screen.getByRole('region',{name:'Create video interview'});
  fireEvent.click(within(region).getByLabelText('Candidate'));fireEvent.click(within(region).getAllByRole('option',{name:/Maya Lin/})[0]);
  const date=new Date(Date.now()+86400000*2).toISOString().slice(0,10);
  fireEvent.change(within(region).getByLabelText('Interview date'),{target:{value:date}});
  fireEvent.change(within(region).getByLabelText('Start time (local)'),{target:{value:'10:30'}});
  fireEvent.click(within(region).getByRole('button',{name:'Schedule interview'}));
  expect(await screen.findByText('Interview scheduled.')).toBeInTheDocument();
  const shared=JSON.parse(localStorage.getItem('defineai_preview_recruitment_v3')||'{}');
  expect(shared.candidates.find((r:{id:string})=>r.id==='cand-preview-maya').interviewSchedule.durationMinutes).toBe(35);
  expect(screen.getByText('Define.ai Talent',{selector:'.workspace-company-identity strong'})).toBeInTheDocument();
  cleanup();
  sessionStorage.setItem('defineai_profile_deferred','usr-demo-candidate:candidate');
  await openPreview('/candidate?tab=upcoming','candidate');
  expect(await screen.findByRole('heading',{name:'Interviews'})).toBeInTheDocument();
  expect(await screen.findByText(/35 min/)).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Join interview'})).toBeInTheDocument();
},15000);

it.each([
  ['recruiter','/company?tab=ats'],
  ['candidate','/candidate?tab=extract'],
])('hides the standalone AI tools and provides support alongside theme controls for the %s',async(role,path)=>{
  sessionStorage.setItem('defineai_profile_deferred','usr-demo-'+role+':'+role);
  await openPreview(path,role);
  const support=await screen.findByRole('button',{name:'Support'}, {timeout:5000});
  const header=document.querySelector('.workspace-global-header')! as HTMLElement;
  expect(within(header).getByRole('button',{name:'Switch to dark mode'})).toBeInTheDocument();
  for(const name of ['ATS match','Resume extraction','Interview agent']){
    expect(screen.queryByRole('button',{name})).not.toBeInTheDocument();
  }
  fireEvent.click(support);
  expect(await screen.findByRole('heading',{name:'How can we help?'})).toBeInTheDocument();
  fireEvent.click(within(header).getByRole('button',{name:'Switch to dark mode'}));
  expect(within(header).getByRole('button',{name:'Switch to light mode'})).toHaveAttribute('aria-pressed','true');
  fireEvent.change(screen.getByRole('textbox',{name:'How can we help?'}),{target:{value:'Sample support request for review.'}});
  fireEvent.click(screen.getByRole('button',{name:'Send support request'}));
  expect(await screen.findByText('No real message was sent.')).toBeInTheDocument();
},15000);

it.each([['recruiter','/company'],['candidate','/candidate']])('redirects an authenticated %s away from public pages',async(role,destination)=>{sessionStorage.setItem('defineai_profile_deferred','usr-demo-'+role+':'+role);await openPreview('/about',role);await waitFor(()=>expect(window.location.pathname).toBe(destination));expect(screen.queryByRole('navigation',{name:'Primary navigation'})).toBeNull();},15000);
