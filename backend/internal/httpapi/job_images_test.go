package httpapi

import (
 "bytes"
 "encoding/base64"
 "encoding/json"
 "mime/multipart"
 "net/http"
 "net/http/httptest"
 "path/filepath"
 "strings"
 "testing"
 "defineai-backend/internal/models"
 "defineai-backend/internal/profile"
 "defineai-backend/internal/store"
)

func TestJobImagesOwnershipAndReplacement(t *testing.T){
 root:=t.TempDir()
 st,err:=store.New(filepath.Join(root,"jobs.json"),"image-secret");if err!=nil{t.Fatal(err)}
 repo,err:=profile.NewDiskRepository(filepath.Join(root,"profiles"));if err!=nil{t.Fatal(err)}
 blobs,err:=profile.NewDiskBlobs(filepath.Join(root,"blobs"));if err!=nil{t.Fatal(err)}
 hr,owner,err:=st.RegisterUser("HR","image-hr@example.test","ExamplePassword!","recruiter","Company",false);if err!=nil{t.Fatal(err)}
 other,_,err:=st.RegisterUser("Other","image-other@example.test","ExamplePassword!","recruiter","Other",false);if err!=nil{t.Fatal(err)}
 token,user,err:=st.RegisterUser("Candidate","image-candidate@example.test","ExamplePassword!","candidate","",false);if err!=nil{t.Fatal(err)}
 job,_,err:=st.UpsertTemplate(models.InterviewTemplate{HiringOwnerID:owner.ID,RoleTitle:"Engineer",OpenPositions:1,Questions:[]models.InterviewQuestion{{Prompt:"Describe a project"}}});if err!=nil{t.Fatal(err)}
 h:=NewServer(st,Config{StrictAuth:true,Profiles:profile.NewService(repo,blobs)}).Handler()
 raw,err:=base64.StdEncoding.DecodeString("UklGRjoAAABXRUJQVlA4IC4AAACQAQCdASoIAAgAAUAmJaACdLoAA5gA/vtV4/+lwf/S4P/pcH/pcH8bss4bpAAA");if err!=nil{t.Fatal(err)}
 upload:=func(auth,slot string,data []byte,want int)*httptest.ResponseRecorder{
  t.Helper();var body bytes.Buffer;writer:=multipart.NewWriter(&body);part,err:=writer.CreateFormFile("file","photo.webp");if err!=nil{t.Fatal(err)};_,_=part.Write(data);_=writer.Close()
  req:=httptest.NewRequest(http.MethodPut,"/api/recruiter/jobs/"+job.ID+"/images/"+slot,&body);req.Header.Set("Authorization","Bearer "+auth);req.Header.Set("Content-Type",writer.FormDataContentType());rec:=httptest.NewRecorder();h.ServeHTTP(rec,req)
  if rec.Code!=want{t.Fatalf("upload %d want %d: %s",rec.Code,want,rec.Body.String())};return rec
 }
 upload(other,"1",raw,404);upload(token,"1",raw,403);upload(hr,"5",raw,400);upload(hr,"1",[]byte("<svg/>"),415)
 first:=upload(hr,"1",raw,200)
 var saved struct{Images []models.JobImage};if json.Unmarshal(first.Body.Bytes(),&saved)!=nil||len(saved.Images)!=1{t.Fatal("missing metadata")}
 if strings.Contains(first.Body.String(),"job-images/"){t.Fatal("storage path disclosed")}
 previous:=saved.Images[0].ID
 second:=upload(hr,"1",raw,200);if json.Unmarshal(second.Body.Bytes(),&saved)!=nil||saved.Images[0].ID==previous{t.Fatal("replacement failed")}
 route:="/api/jobs/"+job.ID+"/images/1"
 if r:=doJSON(t,h,http.MethodGet,route,token,nil);r.Code!=200||!bytes.Equal(r.Body.Bytes(),raw){t.Fatalf("candidate view: %d",r.Code)}
 if r:=doJSON(t,h,http.MethodGet,route,other,nil);r.Code!=404{t.Fatal("other recruiter read image")}
 if _,_,err=st.ApplyForJob(user,job.ID);err!=nil{t.Fatal(err)}
 job.Closed=true;job.Images=nil
 if _,_,err=st.UpsertTemplate(job,owner.ID);err!=nil{t.Fatal(err)}
 if r:=doJSON(t,h,http.MethodGet,route,token,nil);r.Code!=200{t.Fatal("applicant lost prior image access")}
 if r:=doJSON(t,h,http.MethodDelete,"/api/recruiter/jobs/"+job.ID+"/images/1",hr,nil);r.Code!=200{t.Fatal("remove failed")}
 if r:=doJSON(t,h,http.MethodGet,route,hr,nil);r.Code!=404{t.Fatal("removed image still available")}
}
