package httpapi

import (
 "encoding/json"
 "net/http"
 "path/filepath"
 "strings"
 "testing"
 "defineai-backend/internal/models"
 "defineai-backend/internal/store"
)
func TestJobDraftIsPrivateUntilPublished(t *testing.T){
 st,err:=store.New(filepath.Join(t.TempDir(),"draft.json"),"draft-secret");if err!=nil{t.Fatal(err)}
 hr,owner,err:=st.RegisterUser("HR","draft-hr@example.test","ExamplePassword!","recruiter","Company",false);if err!=nil{t.Fatal(err)}
 candidate,_,err:=st.RegisterUser("Applicant","draft-candidate@example.test","ExamplePassword!","candidate","",false);if err!=nil{t.Fatal(err)}
 other,_,err:=st.RegisterUser("Other","draft-other@example.test","ExamplePassword!","recruiter","Other",false);if err!=nil{t.Fatal(err)}
 h:=NewServer(st,Config{StrictAuth:true}).Handler()
 job:=models.InterviewTemplate{ID:"test-private-draft",RoleTitle:"Unpublished posting",Draft:true,OpenPositions:1}
 r:=doJSON(t,h,http.MethodPost,"/api/recruiter/templates",hr,job)
 if r.Code!=201{t.Fatalf("draft: %d %s",r.Code,r.Body.String())}
 for _,token:=range []string{"",candidate,other}{
  r:=doJSON(t,h,http.MethodGet,"/api/templates",token,nil)
  if r.Code!=200||strings.Contains(r.Body.String(),job.ID){t.Fatalf("draft leaked: %d %s",r.Code,r.Body.String())}
 }
 r=doJSON(t,h,http.MethodGet,"/api/recruiter/templates",hr,nil)
 if r.Code!=200||!strings.Contains(r.Body.String(),job.ID){t.Fatal("owner cannot see draft")}
 if r:=doJSON(t,h,http.MethodPost,"/api/candidate/applications",candidate,map[string]string{"roleId":job.ID});r.Code!=404{t.Fatalf("draft accepted application: %d",r.Code)}
 job.Draft=false
 if r:=doJSON(t,h,http.MethodPost,"/api/recruiter/templates",hr,job);r.Code!=400{t.Fatalf("incomplete draft published: %d",r.Code)}
 job.Questions=[]models.InterviewQuestion{{Prompt:"Describe your work",ExpectedSignals:[]string{"private criterion"}}}
 if r:=doJSON(t,h,http.MethodPost,"/api/recruiter/templates",hr,job);r.Code!=200{t.Fatalf("publish: %d %s",r.Code,r.Body.String())}
 r=doJSON(t,h,http.MethodGet,"/api/templates",candidate,nil)
 var listing struct{Templates []models.InterviewTemplate}
 if json.Unmarshal(r.Body.Bytes(),&listing)!=nil{t.Fatal("invalid listing")}
 found:=false;for _,j:=range listing.Templates{if j.ID==job.ID{found=true;if len(j.Questions)!=0||j.Draft{t.Fatal("invalid public job")}}}
 if !found{t.Fatal("published job missing")}
 job.Draft=true;job.HiringOwnerID=owner.ID
 if r:=doJSON(t,h,http.MethodPost,"/api/recruiter/templates",hr,job);r.Code!=400{t.Fatalf("published job converted to private draft: %d",r.Code)}
}
