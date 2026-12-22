package httpapi

import (
 "encoding/json"
 "net/http"
 "net/http/httptest"
 "net/url"
 "path/filepath"
 "testing"
 "defineai-backend/internal/models"
 "defineai-backend/internal/store"
)
func TestGitHubLinkBindsSessionAndPreservesAccount(t *testing.T){
 email:="link@example.test"
 provider:=httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter,r *http.Request){
  w.Header().Set("Content-Type","application/json")
  switch r.URL.Path{
  case "/token":_,_=w.Write([]byte(`{"access_token":"test-token"}`))
  case "/user":_,_=w.Write([]byte(`{"id":9876,"name":"GitHub user","login":"user"}`))
  case "/emails":_ = json.NewEncoder(w).Encode([]map[string]any{{"email":email,"primary":true,"verified":true}})
  default:w.WriteHeader(404)
  }
 }))
 defer provider.Close()
 st,err:=store.New(filepath.Join(t.TempDir(),"link.json"),"test-secret");if err!=nil{t.Fatal(err)}
 token,original,err:=st.RegisterUser("Company owner",email,"ExamplePassword!","recruiter","Original Company",false);if err!=nil{t.Fatal(err)}
 second,_,err:=st.RegisterUser("Other","other-link@example.test","ExamplePassword!","candidate","",false);if err!=nil{t.Fatal(err)}
 h:=NewServer(st,Config{StrictAuth:true,GitHubOAuth:GitHubOAuthConfig{ClientID:"id",ClientSecret:"secret",TokenURI:provider.URL+"/token",UserURI:provider.URL+"/user",UserEmailsURI:provider.URL+"/emails",HTTPClient:provider.Client()}}).Handler()
 start:=func(method,path,auth string)string{
  t.Helper();r:=doJSON(t,h,method,path,auth,nil);var out struct{AuthURL string}
  if r.Code!=200||json.Unmarshal(r.Body.Bytes(),&out)!=nil{t.Fatalf("start %d %s",r.Code,r.Body.String())}
  u,err:=url.Parse(out.AuthURL);if err!=nil||u.Query().Get("state")==""{t.Fatal("missing state")}
  return u.Query().Get("state")
 }
 if r:=doJSON(t,h,http.MethodPost,"/api/auth/github/link","",nil);r.Code!=401{t.Fatal("anonymous link")}
 state:=start(http.MethodPost,"/api/auth/github/link",token)
 callback:=func(state,auth string,want int)*httptest.ResponseRecorder{
  t.Helper();r:=doJSON(t,h,http.MethodPost,"/api/auth/github/callback",auth,map[string]string{"code":"test-code","state":state});if r.Code!=want{t.Fatalf("callback %d want %d: %s",r.Code,want,r.Body.String())};return r
 }
 callback(state,"",401);callback(state,second,403)
 email="unrelated@example.test";callback(state,token,409)
 email=original.Email
 r:=callback(state,token,200);var out struct{User models.User;Token string;Linked bool}
 if json.Unmarshal(r.Body.Bytes(),&out)!=nil||!out.Linked||out.Token!=""||out.User.ID!=original.ID||out.User.Role!=original.Role||!out.User.GitHubConnected||!out.User.HasPassword||out.User.Company!=original.Company{t.Fatalf("link changed account: %+v",out)}
 email="changed-github-email@example.test"
 r=callback(start(http.MethodGet,"/api/auth/github/start?role=existing",""),"",200)
 if json.Unmarshal(r.Body.Bytes(),&out)!=nil||out.Token==""||out.User.ID!=original.ID||out.User.Email!=original.Email{t.Fatal("linked sign-in lost original identity")}
 if _,_,err:=st.LoginUser(original.Email,"ExamplePassword!");err!=nil{t.Fatal("password lost")}
}
