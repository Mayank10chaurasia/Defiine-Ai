import type { InterviewTemplate } from '../types/domain';
export type JobPostingState = 'active'|'scheduled'|'expired'|'closed'|'draft';
export function jobPostingState(job:InterviewTemplate,now=new Date()):JobPostingState {
 if(job.draft)return 'draft';
 if(job.closed||job.openPositions<=0)return 'closed';
 const today=now.toISOString().slice(0,10);
 if(job.applicationDeadline&&today>job.applicationDeadline)return 'expired';
 if(job.postingStartDate&&today<job.postingStartDate)return 'scheduled';
 return 'active';
}
export function safeJobLink(value?:string){
 if(!value)return undefined;
 try{const url=new URL(value);if(['http:','https:'].includes(url.protocol)&&url.hostname&&!url.username&&!url.password)return url.href;}catch{}
 return undefined;
}
