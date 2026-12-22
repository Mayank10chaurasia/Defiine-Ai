package httpapi

import (
 "errors"
 "net/http"
 "defineai-backend/internal/store"
)
func(s *Server) handleJobActivity(w http.ResponseWriter,r *http.Request) {
 user,ok:=s.candidateUser(w,r);if !ok{return}
 activity,err:=s.store.JobActivity(user.ID)
 if err!=nil {writeError(w,404,"activity_unavailable","Job activity is unavailable.");return}
 writeJSON(w,200,activity)
}
func(s *Server) handleUpdateJobActivity(w http.ResponseWriter,r *http.Request) {
 user,ok:=s.candidateUser(w,r);if !ok{return}
 var req struct{Saved *bool `json:"saved"`;Viewed bool `json:"viewed"`}
 if decodeJSON(r,&req)!=nil||(req.Saved==nil&&!req.Viewed){writeError(w,400,"invalid_activity","Choose a save or view operation.");return}
 activity,err:=s.store.UpdateJobActivity(user.ID,r.PathValue("id"),req.Saved,req.Viewed)
 if errors.Is(err,store.ErrNotFound){writeError(w,404,"job_not_found","Job is unavailable.");return}
 if err!=nil {writeError(w,503,"activity_save_failed","Unable to save job activity.");return}
 writeJSON(w,200,activity)
}
