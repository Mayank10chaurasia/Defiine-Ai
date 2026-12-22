package notifications

import (
 "context"
 "time"
 "defineai-backend/internal/mailer"
 "defineai-backend/internal/store"
)

// The bounded worker uses the existing server lifecycle and SMTP transport.
// Ambiguous SMTP failures are not retried automatically, avoiding duplicate mail.
func RunReminders(ctx context.Context,st *store.Store,sender mailer.InterviewReminderSender,logf func(string,...any)){
 ticker:=time.NewTicker(time.Minute);defer ticker.Stop()
 for{
  select{case <-ctx.Done():return;case <-ticker.C:}
  for n:=0;n<20&&ctx.Err()==nil;n++{
   item,err:=st.ClaimInterviewReminder(time.Now())
   if err!=nil{logf("interview reminder claim failed");break}
   if item==nil{break}
   starts,err:=time.Parse(time.RFC3339,item.Schedule.StartsAt)
   if err!=nil{continue}
   delivery,cancel:=context.WithTimeout(ctx,20*time.Second)
   err=sender.SendInterviewReminder(delivery,item.Email,mailer.InterviewInvitation{RoleTitle:item.RoleTitle,Company:item.Company,Round:item.Round,StartsAt:starts,DurationMinutes:item.Schedule.DurationMinutes})
   cancel()
   if err!=nil{logf("interview reminder delivery failed")}
   if err:=st.FinishInterviewReminder(*item,err==nil);err!=nil{logf("interview reminder result save failed")}
  }
 }
}
