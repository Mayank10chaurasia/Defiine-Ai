package store

import (
 "time"
 "defineai-backend/internal/models"
)

// JobCompany resolves the employer through the posting, not an arbitrary user ID.
// Candidates may inspect active postings and their own prior applications.
func(s *Store) JobCompany(candidateID,jobID string)(models.User,bool){
 s.mu.RLock();defer s.mu.RUnlock()
 for _,job:=range s.templates{
  if job.ID!=jobID||job.HiringOwnerID==""{continue}
  allowed:=JobPostingState(job,time.Now())=="active"
  if !allowed {
   for _,a:=range s.candidates{if a.ApplicantID==candidateID&&a.RoleID==jobID&&a.HiringOwnerID==job.HiringOwnerID{allowed=true;break}}
  }
  if !allowed{return models.User{},false}
  for _,u:=range s.users{if u.ID==job.HiringOwnerID&&u.Role=="recruiter"&&!u.VerificationPending{return u.ToPublic(),true}}
 }
 return models.User{},false
}
