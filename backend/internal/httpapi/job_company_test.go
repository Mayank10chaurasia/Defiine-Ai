package httpapi

import (
 "encoding/json"
 "net/http"
 "path/filepath"
 "strings"
 "testing"
 "defineai-backend/internal/models"
 "defineai-backend/internal/profile"
 "defineai-backend/internal/store"
)

func TestJobCompanyProjectionAndAccess(t *testing.T){
 root:=t.TempDir()
 st,err:=store.New(filepath.Join(root,"state.json"),"company-test-secret");if err!=nil{t.Fatal(err)}
 repo,err:=profile.NewDiskRepository(filepath.Join(root,"profiles"));if err!=nil{t.Fatal(err)}
 h:=NewServer(st,Config{StrictAuth:true,Profiles:profile.NewService(repo,profile.UnavailableBlobs{})}).Handler()
 owner,_,err:=st.RegisterUser("Private Recruiter","private-hr@example.test","ExamplePassword!","recruiter","Example Company",false);if err!=nil{t.Fatal(err)}
 candidate,_,err:=st.RegisterUser("Candidate","job-company@example.test","ExamplePassword!","candidate","",false);if err!=nil{t.Fatal(err)}
 other,_,err:=st.RegisterUser("Other","other-company@example.test","ExamplePassword!","candidate","",false);if err!=nil{t.Fatal(err)}
 for _,seed:=range store.SeedTemplates(){
  r:=doJSON(t,h,http.MethodGet,"/api/candidate/jobs/"+seed.ID+"/company",candidate,nil)
  if r.Code!=200||!strings.Contains(r.Body.String(),"Define.ai Talent"){t.Fatalf("seed %s: %d %s",seed.ID,r.Code,r.Body.String())}
 }
 details:=models.CompanyDetails{Industry:"Technology",Location:"Mumbai",Website:"https://example.test",Links:map[string]string{"linkedin":"https://example.test/linkedin"}}
 if r:=doJSON(t,h,http.MethodPut,"/api/profile",owner,map[string]any{"company":details});r.Code!=200{t.Fatalf("profile: %d %s",r.Code,r.Body.String())}
 job:=models.InterviewTemplate{RoleTitle:"Engineer",OpenPositions:1,Questions:[]models.InterviewQuestion{{Prompt:"Describe a project"}}}
 r:=doJSON(t,h,http.MethodPost,"/api/recruiter/templates",owner,job)
 var response struct{Template models.InterviewTemplate}
 if r.Code!=201||json.Unmarshal(r.Body.Bytes(),&response)!=nil{t.Fatalf("job: %d %s",r.Code,r.Body.String())}
 job=response.Template
 route:="/api/candidate/jobs/"+job.ID+"/company"
 r=doJSON(t,h,http.MethodGet,route,candidate,nil)
 if r.Code!=200||!strings.Contains(r.Body.String(),"Example Company")||!strings.Contains(r.Body.String(),"Technology")||strings.Contains(r.Body.String(),"private-hr@")||strings.Contains(r.Body.String(),"Private Recruiter"){t.Fatalf("projection: %d %s",r.Code,r.Body.String())}
 if r:=doJSON(t,h,http.MethodGet,route,"",nil);r.Code!=401{t.Fatalf("anonymous: %d",r.Code)}
 if r:=doJSON(t,h,http.MethodGet,route,owner,nil);r.Code!=403{t.Fatalf("recruiter: %d",r.Code)}
 if r:=doJSON(t,h,http.MethodPost,"/api/candidate/applications",candidate,map[string]string{"roleId":job.ID});r.Code!=201{t.Fatalf("apply: %d",r.Code)}
 job.Closed=true
 if r:=doJSON(t,h,http.MethodPost,"/api/recruiter/templates",owner,job);r.Code!=200{t.Fatalf("close: %d",r.Code)}
 if r:=doJSON(t,h,http.MethodGet,route,other,nil);r.Code!=404{t.Fatalf("closed posting: %d",r.Code)}
 if r:=doJSON(t,h,http.MethodGet,route,candidate,nil);r.Code!=200{t.Fatalf("applicant history: %d",r.Code)}
}
