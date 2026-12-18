import type {CandidateRecord,CompetencyScores} from '../types/domain';

export type CompletedRound={applicationId:string;roleId:string;roleTitle:string;name:string;round:number;completedAt:string;overallScore:number;scores:CompetencyScores};

// These are persisted results, not a new scoring or evaluation algorithm.
export function completedInterviewRounds(records:readonly CandidateRecord[]):CompletedRound[]{
 return records.flatMap(c=>{
  const identity={applicationId:c.id,roleId:c.roleId,roleTitle:c.roleTitle,name:c.name};
  const previous=(c.previousRounds||[]).filter(r=>Boolean(r.completedAt)).map(r=>({...identity,round:r.round,completedAt:r.completedAt,overallScore:r.overallScore,scores:r.scores}));
  if(c.interviewedAt&&!previous.some(r=>r.round===(c.interviewRound||1)))previous.push({...identity,round:c.interviewRound||1,completedAt:c.interviewedAt,overallScore:c.overallScore,scores:c.scores});
  return previous;
 }).sort((a,b)=>b.completedAt.localeCompare(a.completedAt));
}

export function meanScore(values:readonly number[]):number|null{
 const valid=values.filter(Number.isFinite);
 return valid.length?Math.round(valid.reduce((sum,n)=>sum+n,0)/valid.length):null;
}
