package mailer

import (
 "context"
 "fmt"
 "net/url"
)

type ApplicationNoticeSender interface {
 SendApplicationNotice(ctx context.Context,email,role,status string) error
}

// Only candidate-visible status is included. No notes, scores or rubric data.
func(s *SMTP) SendApplicationNotice(ctx context.Context,email,role,status string)error{
 link:=*s.base;link.Path="/candidate";link.RawPath="";link.Fragment="";link.RawQuery=url.Values{"tab":[]string{"applied"}}.Encode()
 subject:="Define.ai application update"
 message:="Your application status has been updated to: "+status+"."
 if status=="submitted"{subject="Define.ai application received";message="Your application has been received."}
 return s.send(ctx,email,subject,fmt.Sprintf("%s\r\n\r\nRole: %s\r\n\r\nSign in to view your current application:\r\n%s",message,role,link.String()))
}
