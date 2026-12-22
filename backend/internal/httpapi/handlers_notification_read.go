package httpapi

import (
 "errors"
 "net/http"
 "defineai-backend/internal/store"
)
func(s *Server) handleNotificationRead(w http.ResponseWriter,r *http.Request){
 u,_,ok:=s.requireAuth(w,r);if !ok{return}
 w.Header().Set("Cache-Control","no-store")
 read,err:=s.store.NotificationRead(u.ID);if err!=nil{writeError(w,403,"notifications_unavailable","Notifications unavailable.");return}
 writeJSON(w,200,map[string]any{"read":read})
}
func(s *Server) handleMarkNotificationsRead(w http.ResponseWriter,r *http.Request){
 u,_,ok:=s.requireAuth(w,r);if !ok{return}
 w.Header().Set("Cache-Control","no-store")
 var req struct{IDs []string `json:"ids"`}
 if decodeJSON(r,&req)!=nil{writeError(w,400,"invalid_notifications","Invalid notification identifiers.");return}
 read,err:=s.store.MarkNotificationsRead(u.ID,req.IDs)
 switch{
 case errors.Is(err,store.ErrInvalidNotificationIDs):writeError(w,400,"invalid_notifications","Select up to 1000 notification identifiers.")
 case errors.Is(err,store.ErrNotFound):writeError(w,403,"notifications_unavailable","Notifications unavailable.")
 case err!=nil:writeError(w,503,"notification_save_failed","Unable to save read status.")
 default:writeJSON(w,200,map[string]any{"read":read})
 }
}
