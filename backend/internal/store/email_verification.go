package store

import (
 "crypto/hmac"
 "crypto/rand"
 "crypto/sha256"
 "encoding/hex"
 "errors"
 "fmt"
 "math/big"
 "time"

 "defineai-backend/internal/auth"
 "defineai-backend/internal/models"
)

var ErrVerificationInvalid=errors.New("verification invalid or expired")
var ErrVerificationRate=errors.New("please wait before requesting another verification email")
func otpDigest(secret,id,code string) string {
 mac:=hmac.New(sha256.New,[]byte(secret));mac.Write([]byte(id+":"+code));return hex.EncodeToString(mac.Sum(nil))
}
func(s *Store) IssueVerification(id string)(string,string,error){
 s.mu.Lock();defer s.mu.Unlock()
 now:=time.Now().Unix()
 for i:=range s.users{
  u:=&s.users[i]
  if u.ID!=id{continue}
  if !u.VerificationPending{return "","",nil}
  if u.VerificationDeadline<=now{return "","",ErrVerificationInvalid}
  if u.VerificationSentAt>0 && now-u.VerificationSentAt<60{return "","",ErrVerificationRate}
  n,err:=rand.Int(rand.Reader,big.NewInt(1000000));if err!=nil{return "","",err}
  code:=fmt.Sprintf("%06d",n.Int64());token,err:=auth.GenerateSecret();if err!=nil{return "","",err}
  old:=*u
  u.VerificationOTPHash=otpDigest(s.authSecret,u.ID,code);u.VerificationLinkHash=resetHash(token);u.VerificationSentAt=now;u.VerificationAttempts=0
  if err=s.persistLocked();err!=nil{*u=old;return "","",err}
  return code,token,nil
 }
 return "","",ErrVerificationInvalid
}
func(s *Store) ConsumeVerification(id,code string,link bool)error {
 s.mu.Lock();defer s.mu.Unlock()
 now:=time.Now().Unix()
 for i:=range s.users{
  u:=&s.users[i]
  if !u.VerificationPending || u.VerificationDeadline<=now{continue}
  if link{
   if len(code)!=64 || !hmac.Equal([]byte(u.VerificationLinkHash),[]byte(resetHash(code))){continue}
  }else{
   if u.ID!=id{continue}
   if len(code)!=6 || u.VerificationAttempts>=6{return ErrVerificationInvalid}
   if !hmac.Equal([]byte(u.VerificationOTPHash),[]byte(otpDigest(s.authSecret,id,code))){
    u.VerificationAttempts++;if err:=s.persistLocked();err!=nil{return err};return ErrVerificationInvalid
   }
  }
  old:=*u;u.VerificationPending=false;u.VerificationDeadline=0;u.VerificationOTPHash="";u.VerificationLinkHash="";u.VerificationAttempts=0
  if err:=s.persistLocked();err!=nil{*u=old;return err}
  return nil
 }
 return ErrVerificationInvalid
}

// ErrRegistrationVerified protects verified accounts from the cancellation path.
var ErrRegistrationVerified = errors.New("registration is already verified")

// CancelPendingRegistration removes only the authenticated pending account.
func (s *Store) CancelPendingRegistration(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, u := range s.users {
		if u.ID != id {
			continue
		}
		if !u.VerificationPending {
			return ErrRegistrationVerified
		}
		return s.removePendingLocked([]models.StoredUser{u})
	}
	return ErrNotFound
}

func (s *Store) PurgeExpiredPending() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now().Unix()
	expired := make([]models.StoredUser, 0, 99)
	for _, u := range s.users {
		if u.VerificationPending && u.VerificationDeadline > 0 && u.VerificationDeadline <= now {
			expired = append(expired, u)
		}
	}
	// DynamoDB permits at most 100 actions in a transaction, including the snapshot.
	for len(expired) > 0 {
		n := len(expired)
		if n > 99 { n = 99 }
		if err := s.removePendingLocked(expired[:n]); err != nil { return err }
		expired = expired[n:]
	}
	return nil
}

func (s *Store) removePendingLocked(removed []models.StoredUser) error {
	ids := make(map[string]bool, len(removed))
	for _, u := range removed {
		if !u.VerificationPending { return ErrRegistrationVerified }
		ids[u.ID] = true
	}
	oldUsers := s.users
	remaining := make([]models.StoredUser, 0, len(oldUsers))
	for _, u := range oldUsers {
		if !ids[u.ID] { remaining = append(remaining, u) }
	}
	revoked := make(map[string]models.AuthSession)
	for id, sess := range s.sessions {
		if ids[sess.UserID] {
			revoked[id] = sess
			delete(s.sessions, id)
		}
	}
	s.users = remaining
	if err := s.persistPendingRemovalLocked(removed); err != nil {
		s.users = oldUsers
		for id, sess := range revoked { s.sessions[id] = sess }
		return err
	}
	return nil
}
