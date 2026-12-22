package store

import (
 "defineai-backend/internal/models"
)

type JobActivity struct {
 Saved []string `json:"saved"`
 Recent []string `json:"recent"`
}
func jobActivity(u models.StoredUser) JobActivity {
 return JobActivity{Saved:append([]string{},u.SavedJobIDs...),Recent:append([]string{},u.RecentJobIDs...)}
}
func(s *Store) JobActivity(userID string)(JobActivity,error) {
 s.mu.RLock();defer s.mu.RUnlock()
 for _,u:=range s.users {if u.ID==userID&&u.Role=="candidate"&&!u.VerificationPending{return jobActivity(u),nil}}
 return JobActivity{},ErrNotFound
}
func(s *Store) UpdateJobActivity(userID,jobID string,saved *bool,viewed bool)(JobActivity,error) {
 s.mu.Lock();defer s.mu.Unlock()
 exists:=false
 for _,j:=range s.templates {if j.ID==jobID {exists=true;break}}
 if !exists && (viewed||saved==nil||*saved){return JobActivity{},ErrNotFound}
 for i,u:=range s.users {
  if u.ID!=userID||u.Role!="candidate"||u.VerificationPending{continue}
  next:=u
  if saved!=nil {
   next.SavedJobIDs=make([]string,0,len(u.SavedJobIDs)+1)
   for _,id:=range u.SavedJobIDs {if id!=jobID{next.SavedJobIDs=append(next.SavedJobIDs,id)}}
   if *saved {next.SavedJobIDs=append([]string{jobID},next.SavedJobIDs...)}
   if len(next.SavedJobIDs)>100 {next.SavedJobIDs=next.SavedJobIDs[:100]}
  }
  if viewed {
   next.RecentJobIDs=[]string{jobID}
   for _,id:=range u.RecentJobIDs {if id!=jobID&&len(next.RecentJobIDs)<30 {next.RecentJobIDs=append(next.RecentJobIDs,id)}}
  }
  s.users[i]=next
  if err:=s.persistLocked();err!=nil {s.users[i]=u;return JobActivity{},err}
  return jobActivity(next),nil
 }
 return JobActivity{},ErrNotFound
}
