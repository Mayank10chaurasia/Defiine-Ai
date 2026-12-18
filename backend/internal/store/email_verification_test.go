package store

import (
 "testing"
 "time"
)
func TestEmailVerificationSingleUse(t *testing.T){
 s,err:=New("","verification-test-secret")
 if err!=nil{t.Fatal(err)}
 _,u,err:=s.RegisterUser("New Candidate","verify-test@example.test","ExamplePassword!", "candidate","",true)
 if err!=nil||!u.VerificationPending{t.Fatalf("pending registration failed: %v",err)}
 code,link,err:=s.IssueVerification(u.ID);if err!=nil||len(code)!=6||len(link)!=64{t.Fatal("challenge issue failed",err)}
 if err=s.ConsumeVerification("",link,true);err!=nil{t.Fatal(err)}
 if err=s.ConsumeVerification("",link,true);err==nil{t.Fatal("reused link")}
 _,u,err=s.LoginUser(u.Email,"ExamplePassword!");if err!=nil||u.VerificationPending{t.Fatal("expected verified account",err)}
}
func TestExpiredPendingRemoved(t *testing.T){
 s,err:=New("","verification-test-secret");if err!=nil{t.Fatal(err)}
 _,u,err:=s.RegisterUser("New Candidate","expired-test@example.test","ExamplePassword!","candidate","",true);if err!=nil{t.Fatal(err)}
 for i:=range s.users{if s.users[i].ID==u.ID{s.users[i].VerificationDeadline=time.Now().Add(-time.Hour).Unix()}}
 if err=s.PurgeExpiredPending();err!=nil{t.Fatal(err)}
 if _,_,err=s.LoginUser(u.Email,"ExamplePassword!");err==nil{t.Fatal("expired account survived")}
}

func TestCancelPendingRegistration(t *testing.T) {
	s, err := New("", "verification-test-secret")
	if err != nil { t.Fatal(err) }
	_, u, err := s.RegisterUser("Pending Candidate", "cancel@example.test", "ExamplePassword!", "candidate", "", true)
	if err != nil { t.Fatal(err) }
	_, link, err := s.IssueVerification(u.ID)
	if err != nil { t.Fatal(err) }
	if _, _, err := s.LoginUser(u.Email, "ExamplePassword!"); err != nil { t.Fatal(err) }
	if err := s.CancelPendingRegistration(u.ID); err != nil { t.Fatal(err) }
	for _, sess := range s.sessions { if sess.UserID == u.ID { t.Fatal("cancelled session survived") } }
	if err := s.ConsumeVerification("", link, true); err == nil { t.Fatal("cancelled link survived") }
	if _, _, err := s.LoginUser(u.Email, "ExamplePassword!"); err == nil { t.Fatal("cancelled account survived") }
	_, next, err := s.RegisterUser("New Candidate", u.Email, "ExamplePassword!", "candidate", "", true)
	if err != nil || next.ID == u.ID { t.Fatalf("email was not released: %v", err) }
}

func TestCancelVerifiedAccountRejected(t *testing.T) {
	s, err := New("", "verification-test-secret")
	if err != nil { t.Fatal(err) }
	_, u, err := s.RegisterUser("Verified Candidate", "verified-cancel@example.test", "ExamplePassword!", "candidate", "", false)
	if err != nil { t.Fatal(err) }
	if err := s.CancelPendingRegistration(u.ID); err != ErrRegistrationVerified { t.Fatalf("expected verified protection, got %v",err) }
	if _, _, err := s.LoginUser(u.Email,"ExamplePassword!"); err != nil { t.Fatal(err) }
}
