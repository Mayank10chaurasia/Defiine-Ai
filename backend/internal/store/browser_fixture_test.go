package store

import (
 "os"
 "path/filepath"
 "testing"
 "defineai-backend/internal/models"
)

// Explicit test-only fixture preparation. Never use a developer's existing
// database or cloud configuration. Normal Go tests skip this helper.
func TestPrepareBrowserFixture(t *testing.T){
 path:=os.Getenv("DEFINEAI_BROWSER_FIXTURE")
 if path==""{t.Skip("isolated browser fixture not requested")}
 if !filepath.IsAbs(path)||filepath.Base(path)!="defineai-browser-fixture.json"{t.Fatal("expected dedicated absolute fixture path")}
 if _,err:=os.Stat(path);!os.IsNotExist(err){t.Fatal("fixture file must not exist")}
 st,err:=New(path,"");if err!=nil{t.Fatal(err)}
 _,owner,err:=st.RegisterUser("Browser QA Recruiter","browser-hr@example.test","BrowserQA2026!","recruiter","Browser QA Company",false);if err!=nil{t.Fatal(err)}
 for _,device:=range []string{"desktop","mobile"}{
  _,_,err=st.RegisterUser("Browser QA Candidate","browser-"+device+"@example.test","BrowserQA2026!","candidate","",false);if err!=nil{t.Fatal(err)}
  _,_,err=st.UpsertTemplate(models.InterviewTemplate{HiringOwnerID:owner.ID,RoleTitle:"Browser QA Engineer "+device,Department:"Engineering",Location:"Mumbai",OpenPositions:1,Questions:[]models.InterviewQuestion{{Prompt:"Describe your work."}}});if err!=nil{t.Fatal(err)}
 }
}
