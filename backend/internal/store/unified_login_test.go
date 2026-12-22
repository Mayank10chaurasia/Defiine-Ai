package store

import (
 "errors"
 "path/filepath"
 "testing"
)
func TestOAuthExistingLoginUsesRegisteredRole(t *testing.T){
 st,err:=New(filepath.Join(t.TempDir(),"login.json"),"login-secret");if err!=nil{t.Fatal(err)}
 for _,role:=range []string{"candidate","recruiter"}{
  email:=role+"@example.test"
  _,registered,err:=st.RegisterUser(role,email,"ExamplePassword!",role,"Company",false);if err!=nil{t.Fatal(err)}
  _,logged,err:=st.UpsertOAuthUserWithProvider(role,email,"existing","github")
  if err!=nil||logged.ID!=registered.ID||logged.Role!=role{t.Fatalf("role changed: %+v %v",logged,err)}
  if _,_,err:=st.LoginUser(email,"ExamplePassword!");err!=nil{t.Fatal("password login lost")}
 }
 if _,_,err:=st.UpsertOAuthUserWithProvider("New","missing@example.test","existing","google");!errors.Is(err,ErrOAuthAccountMissing){t.Fatalf("sign-in created account: %v",err)}
}
