package httpapi

import (
 "context"
 "net/http"
 "time"
)

// Notification transport cannot roll back an already persisted application.
func(s *Server) sendApplicationNotice(r *http.Request,email,role,status string)string{
 if s.applicationMailer==nil{return "unavailable"}
 ctx,cancel:=context.WithTimeout(r.Context(),20*time.Second);defer cancel()
 if err:=s.applicationMailer.SendApplicationNotice(ctx,email,role,status);err!=nil{return "failed"}
 return "sent"
}
