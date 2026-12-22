import {describe,it,expect} from 'vitest';
import {completedInterviewRounds,meanScore} from '../utils/recruitmentReports';
import type {CandidateRecord} from '../types/domain';

describe('Recruitment reports',()=>{
 it('retains completed rounds after a next-round invitation and ignores incomplete rounds',()=>{
  const scores={technical:80,communication:70,problemSolving:75,roleAlignment:85};
  const application={id:'app',roleId:'role',roleTitle:'Engineer',name:'Candidate',interviewRound:2,overallScore:0,scores,previousRounds:[{round:1,completedAt:'2026-12-01T12:00:00Z',overallScore:77,scores}]} as CandidateRecord;
  expect(completedInterviewRounds([application]).map(r=>r.overallScore)).toEqual([77]);
  const completed={...application,interviewedAt:'2026-12-02T12:00:00Z',overallScore:0};
  expect(completedInterviewRounds([completed]).map(r=>r.round)).toEqual([2,1]);
  expect(meanScore(completedInterviewRounds([completed]).map(r=>r.overallScore))).toBe(39);
  const pending = {...completed, assessmentPending: true};
  const pendingRounds = completedInterviewRounds([pending]);
  expect(pendingRounds.map(r=>r.overallScore)).toEqual([null,77]);
  expect(pendingRounds[0].scores).toBeNull();
  expect(meanScore(pendingRounds.map(r=>r.overallScore))).toBe(77);
  expect(meanScore([])).toBeNull();
 });
});
