package httpapi

import (
 "context"
 "errors"
 "encoding/json"
 "net/http"
 "path/filepath"
 "testing"
 "defineai-backend/internal/models"
 "defineai-backend/internal/store"
)
type noticeTestSender struct{calls int; email,status string; fail bool}
func(m *noticeTestSender)SendApplicationNotice(_ context.Context,email,role,status string)error{
 m.calls++;m.email=email;m.status=status
 if m.fail{return errors.New("mail unavailable")};return nil
}
func TestApplicationNoticesOnlyOnPersistedChanges(t *testing.T){
 st,err:=store.New(filepath.Join(t.TempDir(),"state.json"),"notice-test-secret");if err!=nil{t.Fatal(err)}
 hr,owner,err:=st.RegisterUser("HR","notice-hr@example.test","ExamplePassword!","recruiter","Company",false);if err!=nil{t.Fatal(err)}
 token,u,err:=st.RegisterUser("Applicant","notice-applicant@example.test","ExamplePassword!","candidate","",false);if err!=nil{t.Fatal(err)}
 other,_,err:=st.RegisterUser("Other","notice-other@example.test","ExamplePassword!","recruiter","Other",false);if err!=nil{t.Fatal(err)}
 job,_,err:=st.UpsertTemplate(models.InterviewTemplate{HiringOwnerID:owner.ID,RoleTitle:"Engineer",OpenPositions:1,Questions:[]models.InterviewQuestion{{Prompt:"Describe your work"}}});if err!=nil{t.Fatal(err)}
 sender:=&noticeTestSender{fail:true}
 h:=NewServer(st,Config{StrictAuth:true,ApplicationMailer:sender}).Handler()
 var out struct{Candidate models.CandidateRecord;EmailDelivery string}
 r:=doJSON(t,h,http.MethodPost,"/api/candidate/applications",token,map[string]string{"roleId":job.ID})
 if r.Code!=201||json.Unmarshal(r.Body.Bytes(),&out)!=nil||out.EmailDelivery!="failed"||sender.calls!=1||sender.email!=u.Email||sender.status!="submitted"{t.Fatalf("application: %d %s",r.Code,r.Body.String())}
 id:=out.Candidate.ID
 if r:=doJSON(t,h,http.MethodPost,"/api/candidate/applications",token,map[string]string{"roleId":job.ID});r.Code!=200||sender.calls!=1{t.Fatal("duplicate submission sent email")}
 route:="/api/recruiter/candidates/"+id
 if r:=doJSON(t,h,http.MethodPatch,route,other,map[string]string{"status":"Hired"});r.Code!=404||sender.calls!=1{t.Fatal("unauthorized status notification")}
 sender.fail=false
 for _,status:=range []string{"Screening passed","Hired"}{
  r:=doJSON(t,h,http.MethodPatch,route,hr,map[string]string{"status":status})
  if r.Code!=200||json.Unmarshal(r.Body.Bytes(),&out)!=nil||out.EmailDelivery!="sent"||sender.status!=status{t.Fatalf("decision: %d %s",r.Code,r.Body.String())}
 }
 if r:=doJSON(t,h,http.MethodPatch,route,hr,map[string]string{"status":"Hired","recruiterNotes":"private"});r.Code!=200||sender.calls!=3{t.Fatal("unchanged status sent email")}
 if records:=st.MyApplications(u.Email,u.ID);len(records)!=1||records[0].Status!="Hired"{t.Fatal("application not saved")}
}
