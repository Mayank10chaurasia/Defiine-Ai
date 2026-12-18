package mailer

import (
 "context"
 "fmt"
 "net/url"
)

type InterviewReminderSender interface{
 SendInterviewReminder(context.Context,string,InterviewInvitation)error
}

func(s *SMTP)SendInterviewReminder(ctx context.Context,email string,i InterviewInvitation)error{
 link:=*s.base;link.Path="/candidate";link.RawPath="";link.Fragment="";link.RawQuery=url.Values{"tab":[]string{"upcoming"}}.Encode()
 body:=fmt.Sprintf("Your scheduled interview is approaching.\r\n\r\nRole: %s\r\nCompany: %s\r\nRound: %d\r\nDate and time: %s UTC\r\nDuration: %d minutes\r\n\r\nPlease check the latest schedule in your candidate workspace:\r\n%s",i.RoleTitle,i.Company,i.Round,i.StartsAt.UTC().Format("02 Jan 2006, 15:04"),i.DurationMinutes,link.String())
 return s.send(ctx,email,"Define.ai interview reminder",body)
}
