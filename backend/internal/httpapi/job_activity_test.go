package httpapi

import (
 "encoding/json"
 "net/http"
 "path/filepath"
 "testing"
 "defineai-backend/internal/store"
)
func TestJobActivityIsPrivateAndPersistent(t *testing.T){
 path:=filepath.Join(t.TempDir(),"state.json")
 st,err:=store.New(path,"activity-test-secret");if err!=nil{t.Fatal(err)}
 token,u,err:=st.RegisterUser("Candidate","activity@example.test","ExamplePassword!","candidate","",false);if err!=nil{t.Fatal(err)}
 other,_,err:=st.RegisterUser("Other","other-activity@example.test","ExamplePassword!","candidate","",false);if err!=nil{t.Fatal(err)}
 hr,_,err:=st.RegisterUser("Recruiter","hr-activity@example.test","ExamplePassword!","recruiter","Test",false);if err!=nil{t.Fatal(err)}
 h:=NewServer(st,Config{StrictAuth:true}).Handler()
 route:="/api/candidate/job-activity"
 id:=st.ListTemplates()[0].ID
 if r:=doJSON(t,h,http.MethodPut,route+"/"+id,token,map[string]bool{"saved":true,"viewed":true});r.Code!=200{t.Fatalf("update: %d %s",r.Code,r.Body.String())}
 for _,pair:=range []struct{token string;code int}{{other,200},{hr,403},{"",401}}{
  r:=doJSON(t,h,http.MethodGet,route,pair.token,nil)
  if r.Code!=pair.code{t.Fatalf("status %d expected %d",r.Code,pair.code)}
  if pair.code==200 {var a store.JobActivity;if json.Unmarshal(r.Body.Bytes(),&a)!=nil||len(a.Saved)+len(a.Recent)!=0{t.Fatal("another account received activity")}}
 }
 restarted,err:=store.New(path,"activity-test-secret");if err!=nil{t.Fatal(err)}
 a,err:=restarted.JobActivity(u.ID);if err!=nil||len(a.Saved)!=1||a.Saved[0]!=id||len(a.Recent)!=1{t.Fatalf("activity not restored: %+v %v",a,err)}
 if r:=doJSON(t,h,http.MethodPut,route+"/"+id,token,map[string]bool{"saved":false});r.Code!=200{t.Fatal("unsave failed")}
}
