import type {ApplicationEvent,CandidateRecord} from '../types/domain';

export function applicationEvents(record:CandidateRecord):ApplicationEvent[]{
 if(record.events?.length)return record.events;
 const events:ApplicationEvent[]=[];
 if(record.appliedAt)events.push({kind:'applied',at:record.appliedAt});
 // Old records have a scheduled start but no scheduling action timestamp.
 if(record.interviewSchedule)events.push({kind:'scheduled',at:'',startsAt:record.interviewSchedule.startsAt});
 if(record.interviewedAt)events.push({kind:'completed',at:record.interviewedAt});
 if(!['New','AI Interviewed'].includes(record.status))events.push({kind:'status',at:'',status:record.status});
 return events;
}
export function applicationEventLabel(event:ApplicationEvent):string{
 switch(event.kind){
  case 'applied':return 'Application submitted';
  case 'scheduled':return event.round?'Round '+event.round+' scheduled':'Interview scheduled';
  case 'rescheduled':return event.round?'Round '+event.round+' rescheduled':'Interview rescheduled';
  case 'terminated':return event.round?'Round '+event.round+' ended by recruiter':'Interview ended by recruiter';
  case 'completed':return event.round?'Round '+event.round+' completed':'Interview completed';
  case 'status':return event.status||'Application updated';
 }
}
export function eventDate(value?:string):string{
 if(!value||!Number.isFinite(Date.parse(value)))return '';
 return new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
}
