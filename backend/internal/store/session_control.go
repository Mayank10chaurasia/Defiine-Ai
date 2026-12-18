package store

import (
 "errors"
 "time"
 "defineai-backend/internal/models"
)

var ErrSessionPaused=errors.New("interview paused")
var ErrSessionTerminated=errors.New("interview terminated")
var ErrSessionTransition=errors.New("invalid interview session transition")

// SessionControlStatus contains only the control plane state, not media or answers.
type SessionControlStatus struct {
 ID string `json:"id"`
 Status string `json:"status"`
 Round int `json:"round"`
 StartedAt string `json:"startedAt"`
 TerminatedAt string `json:"terminatedAt,omitempty"`
}
func controlStatus(s models.InterviewSession)*SessionControlStatus{
 return &SessionControlStatus{ID:s.ID,Status:s.Status,Round:interviewRound(s.Round),StartedAt:s.StartedAt,TerminatedAt:s.TerminatedAt}
}
// Caller holds mutex. The current application round must belong to this recruiter.
func(s *Store) sessionForApplicationLocked(owner,id string)(int,int){
 if owner==""{return -1,-1}
 for ai,a:=range s.candidates{
  if a.ID!=id||a.HiringOwnerID!=owner||a.ApplicantID==""{continue}
  for si,v:=range s.interviews{
   if v.ApplicationID==a.ID&&v.UserID==a.ApplicantID&&v.RoleID==a.RoleID&&interviewRound(v.Round)==interviewRound(a.InterviewRound){return ai,si}
  }
  return ai,-1
 }
 return -1,-1
}
func(s *Store) RecruiterSession(owner,id string)(*SessionControlStatus,error){
 s.mu.RLock();defer s.mu.RUnlock()
 ai,si:=s.sessionForApplicationLocked(owner,id)
 if ai<0{return nil,ErrNotFound}
 if si<0{return nil,nil}
 return controlStatus(s.interviews[si]),nil
}
func(s *Store) ControlRecruiterSession(owner,id,sessionID,action string)(*SessionControlStatus,error){
 s.mu.Lock();defer s.mu.Unlock()
 ai,si:=s.sessionForApplicationLocked(owner,id)
 if ai<0||si<0||s.interviews[si].ID!=sessionID{return nil,ErrNotFound}
 prior:=s.interviews[si];application:=s.candidates[ai];next:=prior;updated:=application
 if prior.Status=="completed"||prior.Status=="terminated"{return nil,ErrSessionTransition}
 switch action{
 case "pause":
  if prior.Status!="in_progress"{return nil,ErrSessionTransition};next.Status="paused"
 case "resume":
  if prior.Status!="paused"{return nil,ErrSessionTransition};next.Status="in_progress"
 case "terminate":
  if prior.Status!="in_progress"&&prior.Status!="paused"{return nil,ErrSessionTransition}
  now:=time.Now().UTC().Format(time.RFC3339);next.Status="terminated";next.TerminatedAt=now
  updated.InterviewTerminatedAt=now
  updated.Events=appendApplicationEvent(application,models.ApplicationEvent{Kind:"terminated",At:now,Round:interviewRound(application.InterviewRound)})
 default:return nil,ErrSessionTransition
 }
 s.interviews[si]=next;s.candidates[ai]=updated
 if err:=s.persistLocked();err!=nil{s.interviews[si]=prior;s.candidates[ai]=application;return nil,err}
 return controlStatus(next),nil
}
