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

export type ActivityPoint={date:string;label:string;applications:number;interviews:number};
export function recruitmentActivitySeries(
 records:readonly CandidateRecord[],
 rounds:readonly CompletedRound[]
):ActivityPoint[]{
 const map=new Map<string,{applications:number;interviews:number}>();
 const add=(iso:string|undefined,field:'applications'|'interviews')=>{
  if(!iso)return;
  const ts=Date.parse(iso);
  if(!Number.isFinite(ts))return;
  const day=new Date(ts).toISOString().slice(0,10);
  const entry=map.get(day)??{applications:0,interviews:0};
  entry[field]+=1;
  map.set(day,entry);
 };
 records.forEach(c=>add(c.appliedAt,'applications'));
 rounds.forEach(r=>add(r.completedAt,'interviews'));
 return Array.from(map.entries())
  .sort(([a],[b])=>a.localeCompare(b))
  .map(([date,counts])=>({
   date,
   label:new Date(date+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}),
   ...counts,
  }));
}

export type AtsBucket={range:string;count:number;positive:boolean};
export function atsScoreDistribution(records:readonly CandidateRecord[]):{buckets:AtsBucket[];totalScored:number}{
 const ranges:[string,number,number,boolean][]=[
  ['0–39',0,39,false],
  ['40–59',40,59,false],
  ['60–79',60,79,false],
  ['80–89',80,89,true],
  ['90–100',90,100,true],
 ];
 const counts=ranges.map(()=>0);
 let totalScored=0;
 records.forEach(c=>{
  if(typeof c.atsScore!=='number'||!Number.isFinite(c.atsScore))return;
  const s=Math.max(0,Math.min(100,Math.round(c.atsScore)));
  totalScored+=1;
  const idx=ranges.findIndex(([,min,max])=>s>=min&&s<=max);
  if(idx>=0)counts[idx]+=1;
 });
 return {
  totalScored,
  buckets:ranges.map(([range,,,positive],i)=>({range,count:counts[i],positive})),
 };
}

export type RoundPerformance={round:number;label:string;avgScore:number;count:number};
export function roundPerformanceSeries(rounds:readonly CompletedRound[]):RoundPerformance[]{
 const map=new Map<number,number[]>();
 rounds.forEach(r=>{
  if(!Number.isFinite(r.overallScore))return;
  const arr=map.get(r.round)??[];
  arr.push(r.overallScore);
  map.set(r.round,arr);
 });
 return Array.from(map.entries())
  .sort(([a],[b])=>a-b)
  .map(([round,scores])=>({
   round,
   label:`Round ${round}`,
   avgScore:meanScore(scores)??0,
   count:scores.length,
  }));
}

export type OutcomeSlice={name:string;value:number;kind:'completed'|'scheduled'|'rescheduled'|'ended'};
export function interviewOutcomeDistribution(
 records:readonly CandidateRecord[],
 rounds:readonly CompletedRound[]
):{slices:OutcomeSlice[];total:number}{
 let completed=rounds.length;
 let scheduled=0;
 let rescheduled=0;
 let ended=0;
 records.forEach(c=>{
  if(c.interviewTerminatedAt){ended+=1;return;}
  if(c.interviewSchedule&&!c.interviewedAt&&c.status!=='Rejected'&&c.status!=='Hired'){
   const wasRescheduled=Boolean(c.events?.some(e=>e.kind==='rescheduled'));
   if(wasRescheduled)rescheduled+=1;
   else scheduled+=1;
  }
 });
 const raw:OutcomeSlice[]=[
  {name:'Completed',value:completed,kind:'completed'},
  {name:'Scheduled',value:scheduled,kind:'scheduled'},
  {name:'Rescheduled',value:rescheduled,kind:'rescheduled'},
  {name:'Ended',value:ended,kind:'ended'},
 ];
 const slices=raw.filter(s=>s.value>0);
 return {slices,total:slices.reduce((sum,s)=>sum+s.value,0)};
}

function avgDays(pairs:Array<[string|undefined,string|undefined]>):number|null{
 const diffs=pairs.flatMap(([start,end])=>{
  if(!start||!end)return[];
  const s=Date.parse(start),e=Date.parse(end);
  if(!Number.isFinite(s)||!Number.isFinite(e)||e<s)return[];
  return[(e-s)/86400000];
 });
 if(!diffs.length)return null;
 return Math.round((diffs.reduce((sum,d)=>sum+d,0)/diffs.length)*10)/10;
}

export type RecruitmentInsights={
 avgDaysToShortlist:number|null;
 avgDaysToInterview:number|null;
 avgDaysToHire:number|null;
 conversionRate:number|null;
 interviewCompletionRate:number|null;
 bottleneckStage:{stage:string;count:number}|null;
};

export function computeRecruitmentInsights(
 records:readonly CandidateRecord[],
 rounds:readonly CompletedRound[]
):RecruitmentInsights{
 const shortlistPairs=records.map<[string|undefined,string|undefined]>(c=>{
  const ev=c.events?.find(e=>e.kind==='status'&&(e.status==='Shortlisted'||e.status==='Screening passed'));
  return [c.appliedAt,c.atsScreenedAt||ev?.at];
 });
 const interviewPairs=records.map<[string|undefined,string|undefined]>(c=>[c.appliedAt,c.interviewedAt]);
 const hirePairs=records.map<[string|undefined,string|undefined]>(c=>{
  const ev=c.events?.find(e=>e.kind==='status'&&e.status==='Hired');
  return [c.appliedAt,ev?.at];
 });
 const hired=records.filter(c=>c.status==='Hired').length;
 const outcomes=interviewOutcomeDistribution(records,rounds);
 const completedCount=outcomes.slices.find(s=>s.kind==='completed')?.value??0;
 const activeStages=['New','Screening passed','Shortlisted','AI Interviewed','Advanced'] as const;
 let bottleneckStage:{stage:string;count:number}|null=null;
 activeStages.forEach(stage=>{
  const count=records.filter(c=>c.status===stage).length;
  if(count>0&&(!bottleneckStage||count>bottleneckStage.count)){
   bottleneckStage={stage,count};
  }
 });
 return {
  avgDaysToShortlist:avgDays(shortlistPairs),
  avgDaysToInterview:avgDays(interviewPairs),
  avgDaysToHire:avgDays(hirePairs),
  conversionRate:records.length?Math.round(hired/records.length*100):null,
  interviewCompletionRate:outcomes.total?Math.round(completedCount/outcomes.total*100):null,
  bottleneckStage,
 };
}
