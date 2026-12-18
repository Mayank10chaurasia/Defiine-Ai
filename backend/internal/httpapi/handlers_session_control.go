package httpapi

import (
 "errors"
 "net/http"
 "defineai-backend/internal/store"
)

func(s *Server) handleRecruiterSession(w http.ResponseWriter,r *http.Request){
 user,_,ok:=s.requireAuth(w,r);if !ok{return}
 if user.Role!="recruiter"{writeError(w,403,"forbidden","Recruiter access required.");return}
 w.Header().Set("Cache-Control","no-store")
 session,err:=s.store.RecruiterSession(user.ID,r.PathValue("id"))
 if err!=nil{writeError(w,404,"application_not_found","Application not found.");return}
 writeJSON(w,200,map[string]any{"session":session})
}
func(s *Server) handleRecruiterSessionControl(w http.ResponseWriter,r *http.Request){
 user,_,ok:=s.requireAuth(w,r);if !ok{return}
 if user.Role!="recruiter"{writeError(w,403,"forbidden","Recruiter access required.");return}
 w.Header().Set("Cache-Control","no-store")
 var req struct{SessionID string `json:"sessionId"`;Action string `json:"action"`}
 if decodeJSON(r,&req)!=nil||req.SessionID==""{writeError(w,400,"invalid_control","Choose a session and action.");return}
 session,err:=s.store.ControlRecruiterSession(user.ID,r.PathValue("id"),req.SessionID,req.Action)
 switch{
 case errors.Is(err,store.ErrNotFound):writeError(w,404,"session_not_found","Session is not available.")
 case errors.Is(err,store.ErrSessionTransition):writeError(w,409,"invalid_transition","This session cannot perform that action.")
 case err!=nil:writeError(w,503,"control_failed","Unable to save session control.")
 default:writeJSON(w,200,map[string]any{"session":session})
 }
}
