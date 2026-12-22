import {fireEvent,render,screen} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import {CandidateInterviews} from '../components/dashboard/CandidateInterviews';
import type {InterviewTemplate,CandidateRecord} from '../types/domain';

vi.mock('../components/dashboard/JobCompanyDetails',()=>({
 JobCompanyLogo:()=>null,useJobCompany:()=>({loading:false})
}));

it('unlocks only an eligible first round and opens the correct job',()=>{
 const job={id:'job',roleTitle:'Engineer'} as InterviewTemplate;
 const record={id:'app',roleId:job.id,atsScore:75,atsDecision:'accepted',status:'Shortlisted'} as CandidateRecord;
 const onJoin=vi.fn();
 const view=(changes:Partial<CandidateRecord>)=><CandidateInterviews jobs={[job]} records={[{...record,...changes}]} completed={[]} token="" filter="upcoming" onFilter={vi.fn()} onJoin={onJoin}/>;
 const {rerender}=render(view({}));
 fireEvent.click(screen.getByRole('button',{name:'Start Interview'}));
 expect(onJoin).toHaveBeenCalledWith(job);
 for(const changes of [{atsScore:74,interviewSchedule:{startsAt:'2027-01-01',durationMinutes:35}},{atsScore:74},{interviewRound:2},{interviewedAt:'2026-12-18'},{interviewTerminatedAt:'2026-12-18'},{atsDecision:'rejected'}]){
  rerender(view(changes));
  expect(screen.queryByRole('button',{name:/Start Interview|Join interview/})).toBeNull();
 }
});
