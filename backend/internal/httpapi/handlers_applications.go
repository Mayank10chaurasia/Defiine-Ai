package httpapi

import (
 "bytes"
 "errors"
 "context"
 "defineai-backend/internal/mailer"
 "defineai-backend/internal/profile"
 "defineai-backend/internal/workbench"
 "io"
 "net/http"
 "strings"
 "time"
 "defineai-backend/internal/models"
 "defineai-backend/internal/store"
)

// The candidate view never returns recruiter notes, internal rubric evidence,
// or any other candidate's data.
func applicantRecord(c models.CandidateRecord) models.CandidateRecord {
 rounds:=append([]models.InterviewRoundResult(nil),c.PreviousRounds...)
 for i:=range rounds{rounds[i].Scores=models.CompetencyScores{};rounds[i].Summary="Interview completed.";rounds[i].Strengths=nil;rounds[i].Improvements=nil;rounds[i].IntegrityNote="";rounds[i].Transcript=nil};c.PreviousRounds=rounds
 c.RecruiterNotes=""; c.IntegrityNote=""; c.Strengths=nil; c.Improvements=nil; c.Transcript=[]models.TranscriptTurn{}; c.Scores=models.CompetencyScores{}
 if c.InterviewedAt != "" {
  c.Summary="Interview completed. Check the current application status for updates."
 } else if c.ATSScore != nil {
  if c.Status == "Shortlisted" {
   c.Summary="ATS screening passed. Accepted for interview."
  } else {
   c.Summary="ATS screening score did not meet the interview threshold (75)."
  }
 } else {
  c.Summary="Application received. Interview pending."
 }
 return c
}
func (s *Server) candidateUser(w http.ResponseWriter,r *http.Request)(*models.User,bool){
 user,_,ok:=s.requireAuth(w,r); if !ok {return nil,false}; if user.Role!="candidate" {writeError(w,http.StatusForbidden,"forbidden","Candidate role is required.");return nil,false}; w.Header().Set("Cache-Control","no-store");return user,true
}
func (s *Server) handleMyApplications(w http.ResponseWriter,r *http.Request){
 user,ok:=s.candidateUser(w,r);if !ok{return}; records:=s.store.MyApplications(user.Email,user.ID);for i:=range records{records[i]=applicantRecord(records[i])};writeJSON(w,http.StatusOK,map[string]any{"candidates":records})
}
func (s *Server) handleApplyForJob(w http.ResponseWriter,r *http.Request){
 user,ok:=s.candidateUser(w,r);if !ok{return}
 var request struct{RoleID string `json:"roleId"`}
 if decodeJSON(r,&request)!=nil||strings.TrimSpace(request.RoleID)=="" {writeError(w,http.StatusBadRequest,"invalid_application","Choose an open role.");return}
 if existing, found := s.store.FindApplication(user.ID, request.RoleID); found {
  writeJSON(w, http.StatusOK, map[string]any{"candidate": applicantRecord(existing), "emailDelivery": "not_needed"})
  return
 }
 job, active := s.store.ActiveJob(request.RoleID)
 if !active {
  writeError(w, http.StatusNotFound, "role_not_available", "This job is not accepting applications.")
  return
 }
 var screening *models.ATSScreening
 if s.workbench != nil && s.workbench.HasATS() && s.profiles != nil {
  meta, saved, openErr := s.profiles.Open(r.Context(), *user, "resume")
  if openErr != nil {
   if errors.Is(openErr, profile.ErrNotFound) {
    writeError(w, http.StatusBadRequest, "missing_resume", "Upload your resume in your profile before applying.")
    return
   }
   profileError(w, openErr)
   return
  }
  data, readErr := io.ReadAll(io.LimitReader(saved, profile.MaxResumeBytes+1))
  _ = saved.Close()
  if readErr != nil || int64(len(data)) > profile.MaxResumeBytes {
   writeError(w, http.StatusBadRequest, "invalid_file", "Choose a supported resume file no larger than 10 MB.")
   return
  }
  jobText := workbench.FormatJobDescription(job)
  atsRes, atsErr := s.workbench.Analyze(r.Context(), "ats", bytes.NewReader(data), meta.Name, jobText)
  if atsErr != nil {
   workbenchError(w, atsErr)
   return
  }
  if atsRes.Score == nil {
   workbenchError(w, workbench.ErrUpstream)
   return
  }
  decision := "rejected"
  if *atsRes.Score >= workbench.ATSInterviewThreshold {
   decision = "accepted"
  }
  screening = &models.ATSScreening{
   Score:           *atsRes.Score,
   Decision:        decision,
   MatchedSkills:   atsRes.MatchedSkills,
   MissingSkills:   atsRes.MissingSkills,
   Recommendations: atsRes.Recommendations,
   ScreenedAt:      time.Now().UTC().Format(time.RFC3339),
  }
 }
 record,created,err:=s.store.ApplyForJobWithATS(*user,request.RoleID,screening)
 if errors.Is(err,store.ErrNotFound){writeError(w,http.StatusNotFound,"role_not_available","This job is not accepting applications.");return}
 if err!=nil{writeError(w,http.StatusInternalServerError,"application_failed","Could not save the application.");return}
 status:=http.StatusOK;delivery:="not_needed"
 if created{
  status=http.StatusCreated
  noticeStatus := "submitted"
  if record.ATSScore != nil {
   noticeStatus = record.Status
  }
  delivery=s.sendApplicationNotice(r,user.Email,record.RoleTitle,noticeStatus)
 }
 writeJSON(w,status,map[string]any{"candidate":applicantRecord(record),"emailDelivery":delivery})
}

func (s *Server) handleScheduleInterview(w http.ResponseWriter,r *http.Request){
 user,_,ok:=s.requireAuth(w,r);if !ok{return};if user.Role!="recruiter"{writeError(w,http.StatusForbidden,"forbidden","Recruiter role is required.");return}
 var req struct{models.InterviewSchedule;NextRound bool `json:"nextRound"`};if decodeJSON(r,&req)!=nil{writeError(w,http.StatusBadRequest,"invalid_schedule","Invalid schedule.");return};starts,err:=time.Parse(time.RFC3339,req.StartsAt);if err!=nil||!starts.After(time.Now())||(req.DurationMinutes!=20&&req.DurationMinutes!=35&&req.DurationMinutes!=45&&req.DurationMinutes!=60){writeError(w,http.StatusBadRequest,"invalid_schedule","Choose a future date and an allowed duration.");return};req.StartsAt=starts.UTC().Format(time.RFC3339)
 var record models.CandidateRecord
 if req.NextRound{record,err=s.store.ScheduleNextInterview(r.PathValue("id"),req.InterviewSchedule,user.ID)}else{record,err=s.store.ScheduleInterview(r.PathValue("id"),req.InterviewSchedule,user.ID)};if errors.Is(err,store.ErrNotFound){writeError(w,http.StatusNotFound,"application_not_available","Application is not available for scheduling.");return};if err!=nil{writeError(w,http.StatusInternalServerError,"schedule_failed","Could not save interview schedule.");return};delivery:="unavailable"
 if s.invitationMailer!=nil {
  if applicant,allowed:=s.store.CareerProfileApplicant(user.ID,record.ID);allowed {
   rescheduled:=false
   if n:=len(record.Events);n>0 {rescheduled=record.Events[n-1].Kind=="rescheduled"}
   ctx,cancel:=context.WithTimeout(r.Context(),20*time.Second)
   err:=s.invitationMailer.SendInterviewInvitation(ctx,applicant.Email,mailer.InterviewInvitation{RoleTitle:record.RoleTitle,Company:user.Company,Round:record.InterviewRound,StartsAt:starts,DurationMinutes:req.DurationMinutes,Rescheduled:rescheduled})
   cancel()
   if err==nil {delivery="sent"}else{delivery="failed"}
  }
 }
 writeJSON(w,http.StatusOK,map[string]any{"candidate":record,"invitationDelivery":delivery})
}
