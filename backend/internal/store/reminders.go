package store

import (
 "time"
 "defineai-backend/internal/models"
)

type InterviewReminder struct {
 ApplicationID, OwnerID, Email, RoleTitle, Company, AttemptedAt string
 Round int
 Schedule models.InterviewSchedule
}

// Claims are persisted before delivery to avoid duplicate sends after a restart.
// This store is single-writer; multiple independent server instances are unsupported.
func(s *Store) ClaimInterviewReminder(now time.Time)(*InterviewReminder,error){
 s.mu.Lock();defer s.mu.Unlock()
 for i,c:=range s.candidates{
  if c.InterviewSchedule==nil||c.InterviewedAt!=""||c.InterviewTerminatedAt!=""||c.ReminderAttemptedAt!=""||c.Status=="Rejected"||c.Status=="Hired"||c.ApplicantID==""||c.HiringOwnerID==""{continue}
  starts,err:=time.Parse(time.RFC3339,c.InterviewSchedule.StartsAt)
  if err!=nil||!starts.After(now)||starts.After(now.Add(24*time.Hour)){continue}
  // Avoid sending a reminder immediately after the original invitation.
  recent:=false
  for j:=len(c.Events)-1;j>=0;j--{e:=c.Events[j];if (e.Kind=="scheduled"||e.Kind=="rescheduled")&&e.StartsAt==c.InterviewSchedule.StartsAt{
   if at,err:=time.Parse(time.RFC3339,e.At);err==nil&&now.Sub(at)<15*time.Minute{recent=true};break
  }}
  if recent{continue}
  var email,company string
  ownerFound:=false
  for _,u:=range s.users{
   if u.ID==c.ApplicantID&&u.Role=="candidate"&&!u.VerificationPending{email=u.Email}
   if u.ID==c.HiringOwnerID&&u.Role=="recruiter"&&!u.VerificationPending{company=u.Company;ownerFound=true}
  }
  if email==""||!ownerFound{continue}
  stamp:=now.UTC().Format(time.RFC3339Nano)
  next:=c;next.ReminderAttemptedAt=stamp;next.ReminderDelivery="attempted"
  s.candidates[i]=next
  if err:=s.persistLocked();err!=nil{s.candidates[i]=c;return nil,err}
  return &InterviewReminder{ApplicationID:c.ID,OwnerID:c.HiringOwnerID,Email:email,RoleTitle:c.RoleTitle,Company:company,AttemptedAt:stamp,Round:interviewRound(c.InterviewRound),Schedule:*c.InterviewSchedule},nil
 }
 return nil,nil
}

func(s *Store) FinishInterviewReminder(r InterviewReminder,delivered bool)error{
 s.mu.Lock();defer s.mu.Unlock()
 for i,c:=range s.candidates{
  if c.ID!=r.ApplicationID||c.HiringOwnerID!=r.OwnerID||c.ReminderAttemptedAt!=r.AttemptedAt||c.InterviewSchedule==nil||*c.InterviewSchedule!=r.Schedule{continue}
  next:=c;next.ReminderDelivery="failed";if delivered{next.ReminderDelivery="sent"}
  s.candidates[i]=next
  if err:=s.persistLocked();err!=nil{s.candidates[i]=c;return err}
  return nil
 }
 return nil
}
