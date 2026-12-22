package httpapi

import (
 "encoding/json"
 "net/http"
 "path/filepath"
 "testing"
 "defineai-backend/internal/store"
)

func TestNotificationReadIsPrivateAndPersistent(t *testing.T){
 path:=filepath.Join(t.TempDir(),"state.json")
 st,err:=store.New(path,"notification-test-secret");if err!=nil{t.Fatal(err)}
 token,u,err:=st.RegisterUser("Candidate","read@example.test","ExamplePassword!","candidate","",false);if err!=nil{t.Fatal(err)}
 hr,_,err:=st.RegisterUser("HR","read-hr@example.test","ExamplePassword!","recruiter","Company",false);if err!=nil{t.Fatal(err)}
 h:=NewServer(st,Config{StrictAuth:true}).Handler()
 route:="/api/notifications/read"
 if r:=doJSON(t,h,http.MethodPut,route,token,map[string]any{"ids":[]string{"application:applied","application:scheduled"}});r.Code!=200{t.Fatalf("mark read: %d %s",r.Code,r.Body.String())}
 if r:=doJSON(t,h,http.MethodPut,route,token,map[string]any{"ids":[]string{"application:applied"}});r.Code!=200{t.Fatal("repeat failed")}
 if r:=doJSON(t,h,http.MethodGet,route,"",nil);r.Code!=401{t.Fatal("anonymous access")}
 r:=doJSON(t,h,http.MethodGet,route,hr,nil);var out struct{Read []string}
 if r.Code!=200||json.Unmarshal(r.Body.Bytes(),&out)!=nil||len(out.Read)!=0{t.Fatal("another account received read state")}
 restarted,err:=store.New(path,"notification-test-secret");if err!=nil{t.Fatal(err)}
 read,err:=restarted.NotificationRead(u.ID);if err!=nil||len(read)!=2{t.Fatalf("not persisted: %v %v",read,err)}
}
