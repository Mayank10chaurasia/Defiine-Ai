package store

import (
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	"defineai-backend/internal/auth"
	"defineai-backend/internal/models"
)

var ErrInvalidReset = errors.New("invalid or expired password reset link")
const PasswordResetTTL = 30*time.Minute

func resetHash(token string) string {
	sum:=sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

// IssuePasswordReset never returns a token for nonexistent or OAuth-only users.
// Only the SHA-256 hash and expiry are persisted.
func(s *Store)IssuePasswordReset(email string)(string,error) {
	s.mu.Lock();defer s.mu.Unlock()
	now:=time.Now().UTC()
	for i:=range s.users {
		u:=&s.users[i]
		if !strings.EqualFold(u.Email,strings.TrimSpace(email)){continue}
		if !u.SupportsPassword() || u.VerificationPending {return "",nil}
		if u.PasswordResetRequestedAt>0 && now.Unix()-u.PasswordResetRequestedAt<60{return "",nil}
		token,err:=auth.GenerateSecret();if err!=nil{return "",err}
		prior:=*u
		u.PasswordResetHash=resetHash(token)
		u.PasswordResetExpiresAt=now.Add(PasswordResetTTL).Unix()
		u.PasswordResetRequestedAt=now.Unix()
		if err=s.persistLocked();err!=nil{*u=prior;return "",err}
		return token,nil
	}
	return "",nil
}

// ConsumePasswordReset atomically replaces the password, invalidates the token
// and revokes all sessions of that account.
func(s *Store)ConsumePasswordReset(token,password string)error {
	if len(token)!=64 || len(password)<8 || len(password)>128{return ErrInvalidReset}
	hash:=resetHash(token)
	s.mu.Lock();defer s.mu.Unlock()
	now:=time.Now().Unix()
	for i:=range s.users {
		u:=&s.users[i]
		if !u.SupportsPassword() || u.VerificationPending || u.PasswordResetExpiresAt<=now || subtle.ConstantTimeCompare([]byte(u.PasswordResetHash),[]byte(hash))!=1{continue}
		passwordHash,err:=auth.HashPassword(password);if err!=nil{return err}
		prior:=*u
		revoked:=map[string]models.AuthSession{}
		for id,sess:=range s.sessions{if sess.UserID==u.ID{revoked[id]=sess;delete(s.sessions,id)}}
		u.PasswordHash=passwordHash;u.PasswordResetHash="";u.PasswordResetExpiresAt=0
		if err=s.persistLocked();err!=nil{*u=prior;for id,sess:=range revoked{s.sessions[id]=sess};return err}
		return nil
	}
	return ErrInvalidReset
}
