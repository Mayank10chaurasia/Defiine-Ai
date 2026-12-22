package store

import (
 "path/filepath"
 "testing"
 "time"
 "defineai-backend/internal/models"
)
func TestInterviewReminderClaimsSurviveRestart(t *testing.T){
 path:=filepath.Join(t.TempDir(),"reminders.json")
 st,err:=New(path,"reminder-secret");if err!=nil{t.Fatal(err)}
 _,owner,err:=st.RegisterUser("HR","reminder-hr@example.test","ExamplePassword!","recruiter","Company",false);if err!=nil{t.Fatal(err)}
 _,user,err:=st.RegisterUser("Candidate","reminder-candidate@example.test","ExamplePassword!","candidate","",false);if err!=nil{t.Fatal(err)}
 job,_,err:=st.UpsertTemplate(models.InterviewTemplate{HiringOwnerID:owner.ID,RoleTitle:"Engineer",OpenPositions:1,Questions:[]models.InterviewQuestion{{Prompt:"Describe your work"}}});if err!=nil{t.Fatal(err)}
 app,_,err:=st.ApplyForJobWithATS(user,job.ID,&models.ATSScreening{Score:75});if err!=nil{t.Fatal(err)}
 now:=time.Now().UTC()
 schedule:=models.InterviewSchedule{StartsAt:now.Add(48*time.Hour).Format(time.RFC3339),DurationMinutes:35}
 if _,err=st.ScheduleInterview(app.ID,schedule,owner.ID);err!=nil{t.Fatal(err)}
 if item,err:=st.ClaimInterviewReminder(now);err!=nil||item!=nil{t.Fatal("early reminder")}
 item,err:=st.ClaimInterviewReminder(now.Add(25*time.Hour));if err!=nil||item==nil||item.Email!=user.Email{t.Fatalf("missing reminder: %v %v",item,err)}
 st,err=New(path,"reminder-secret");if err!=nil{t.Fatal(err)}
 if duplicate,err:=st.ClaimInterviewReminder(now.Add(26*time.Hour));err!=nil||duplicate!=nil{t.Fatal("duplicate after restart")}
 if err=st.FinishInterviewReminder(*item,true);err!=nil{t.Fatal(err)}
 schedule.StartsAt=now.Add(72*time.Hour).Format(time.RFC3339)
 if _,err=st.ScheduleInterview(app.ID,schedule,owner.ID);err!=nil{t.Fatal(err)}
 item,err=st.ClaimInterviewReminder(now.Add(49*time.Hour));if err!=nil||item==nil{t.Fatal("rescheduled reminder missing")}
 if err=st.FinishInterviewReminder(*item,false);err!=nil{t.Fatal(err)}
 if duplicate,err:=st.ClaimInterviewReminder(now.Add(50*time.Hour));err!=nil||duplicate!=nil{t.Fatal("ambiguous failure retried")}
}
