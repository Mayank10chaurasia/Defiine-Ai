package httpapi

import (
 "net/http"
 "path/filepath"
 "testing"
 "time"
 "errors"
 "defineai-backend/internal/store"
 "defineai-backend/internal/models"
)

func TestSessionControlsAreScopedAndPermanent(t *testing.T){
 st,err:=store.New(filepath.Join(t.TempDir(),"session-control.json"),"control-secret");if err!=nil{t.Fatal(err)}
 hr,owner,err:=st.RegisterUser("HR","control-hr@example.test","ExamplePassword!","recruiter","Company",false);if err!=nil{t.Fatal(err)}
 other,_,err:=st.RegisterUser("Other HR","control-other@example.test","ExamplePassword!","recruiter","Other",false);if err!=nil{t.Fatal(err)}
 token,u,err:=st.RegisterUser("Applicant","control-applicant@example.test","ExamplePassword!","candidate","",false);if err!=nil{t.Fatal(err)}
 job,_,err:=st.UpsertTemplate(models.InterviewTemplate{HiringOwnerID:owner.ID,RoleTitle:"Engineer",OpenPositions:1,Questions:[]models.InterviewQuestion{{Prompt:"Describe your work"}}});if err!=nil{t.Fatal(err)}
 app,_,err:=st.ApplyForJobWithATS(u,job.ID,&models.ATSScreening{Score:75});if err!=nil{t.Fatal(err)}
 schedule:=models.InterviewSchedule{StartsAt:time.Now().Add(time.Hour).UTC().Format(time.RFC3339),DurationMinutes:35}
 if _,err=st.ScheduleInterview(app.ID,schedule,owner.ID);err!=nil{t.Fatal(err)}
 session,_,err:=st.CreateInterview(u.ID,u.Name,u.Email,job.ID,true);if err!=nil{t.Fatal(err)}
 h:=NewServer(st,Config{StrictAuth:true}).Handler()
 route:="/api/recruiter/candidates/"+app.ID+"/session"
 control:=func(auth,action string,want int){t.Helper();r:=doJSON(t,h,http.MethodPut,route,auth,map[string]string{"sessionId":session.ID,"action":action});if r.Code!=want{t.Fatalf("%s %d want %d: %s",action,r.Code,want,r.Body.String())}}
 control(other,"pause",404);control(token,"pause",403);control(hr,"pause",200)
 if _,err=st.RespondInterview(session.ID,"Answer","tts",20);!errors.Is(err,store.ErrSessionPaused){t.Fatalf("pause bypass %v",err)}
 resumed,_,err:=st.CreateInterview(u.ID,u.Name,u.Email,job.ID,true);if err!=nil||resumed.ID!=session.ID||resumed.Status!="paused"{t.Fatal("pause bypass by rejoining")}
 control(hr,"resume",200)
 control(hr,"terminate",200);control(hr,"resume",409)
 if _,_,err=st.CreateInterview(u.ID,u.Name,u.Email,job.ID,true);!errors.Is(err,store.ErrInterviewNotInvited){t.Fatalf("terminated round reopened %v",err)}
 if _,err=st.ScheduleInterview(app.ID,schedule,owner.ID);err==nil{t.Fatal("ordinary reschedule reopened terminated round")}
 if _,err=st.ScheduleNextInterview(app.ID,schedule,owner.ID);err!=nil{t.Fatal(err)}
 next,_,err:=st.CreateInterview(u.ID,u.Name,u.Email,job.ID,true);if err!=nil||next.ID==session.ID||next.Round!=2{t.Fatalf("next round: %+v %v",next,err)}
 control(hr,"terminate",404)
}
