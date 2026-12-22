package httpapi

import (
 "context"
 "encoding/json"
 "errors"
 "net/http"
 "path/filepath"
 "testing"
 "time"
 "defineai-backend/internal/mailer"
 "defineai-backend/internal/models"
 "defineai-backend/internal/store"
)

type invitationTestSender struct{email string; invitation mailer.InterviewInvitation; calls int; fail bool}
func(m *invitationTestSender)SendInterviewInvitation(_ context.Context,email string,i mailer.InterviewInvitation)error{
 m.calls++;m.email=email;m.invitation=i
 if m.fail{return errors.New("test delivery failure")};return nil
}

func TestInterviewInvitationDeliveryIsSeparateFromSchedule(t *testing.T){
 st,err:=store.New(filepath.Join(t.TempDir(),"state.json"),"mail-test-secret");if err!=nil{t.Fatal(err)}
 hr,owner,err:=st.RegisterUser("HR","invitation-hr@example.test","ExamplePassword!","recruiter","Company",false);if err!=nil{t.Fatal(err)}
 _,u,err:=st.RegisterUser("Applicant","invitation-applicant@example.test","ExamplePassword!","candidate","",false);if err!=nil{t.Fatal(err)}
 other,_,err:=st.RegisterUser("Other","invitation-other@example.test","ExamplePassword!","recruiter","Other",false);if err!=nil{t.Fatal(err)}
 job,_,err:=st.UpsertTemplate(models.InterviewTemplate{HiringOwnerID:owner.ID,RoleTitle:"Engineer",OpenPositions:1,Questions:[]models.InterviewQuestion{{Prompt:"Describe your work"}}});if err!=nil{t.Fatal(err)}
 app,_,err:=st.ApplyForJobWithATS(u,job.ID,&models.ATSScreening{Score:75});if err!=nil{t.Fatal(err)}
 sender:=&invitationTestSender{}
 h:=NewServer(st,Config{StrictAuth:true,InvitationMailer:sender}).Handler()
 route:="/api/recruiter/candidates/"+app.ID+"/schedule"
 schedule:=models.InterviewSchedule{StartsAt:time.Now().Add(time.Hour).UTC().Format(time.RFC3339),DurationMinutes:35}
 if r:=doJSON(t,h,http.MethodPut,route,other,schedule);r.Code!=404||sender.calls!=0{t.Fatal("unauthorized invitation sent")}
 check:=func(want string){t.Helper();r:=doJSON(t,h,http.MethodPut,route,hr,schedule);var result struct{InvitationDelivery string;Candidate models.CandidateRecord};if r.Code!=200||json.Unmarshal(r.Body.Bytes(),&result)!=nil||result.InvitationDelivery!=want||result.Candidate.InterviewSchedule==nil||result.Candidate.InterviewSchedule.StartsAt!=schedule.StartsAt{t.Fatalf("schedule result %d %s",r.Code,r.Body.String())}}
 check("sent")
 if sender.calls!=1||sender.email!=u.Email||sender.invitation.Round!=1||sender.invitation.Rescheduled{t.Fatalf("wrong invitation: %+v",sender)}
 sender.fail=true;schedule.StartsAt=time.Now().Add(2*time.Hour).UTC().Format(time.RFC3339)
 check("failed")
 if sender.calls!=2||!sender.invitation.Rescheduled{t.Fatal("rescheduling notification missing")}
 records:=st.MyApplications(u.Email,u.ID)
 if len(records)!=1||records[0].InterviewSchedule.StartsAt!=schedule.StartsAt{t.Fatal("failed email rolled back schedule")}
}
