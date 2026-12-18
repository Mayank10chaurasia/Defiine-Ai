package store

import (
 "errors"
 "strings"
 "time"
 "defineai-backend/internal/models"
)

var ErrGitHubLinkConflict=errors.New("github account or verified email conflicts")

// Link only a verified account in its original live session. Do not issue a new
// token, change the primary provider, or overwrite the account email or role.
func(s *Store) LinkGitHubAccount(userID,sessionID,email string,githubID int64)(models.User,error){
 if githubID<=0||strings.TrimSpace(email)==""{return models.User{},ErrGitHubLinkConflict}
 s.mu.Lock();defer s.mu.Unlock()
 session,ok:=s.sessions[sessionID]
 if !ok||session.UserID!=userID||session.ExpiresAt<=time.Now().Unix(){return models.User{},ErrNotFound}
 index:=-1
 for i,u:=range s.users{
  if u.GitHubAccountID==githubID&&u.ID!=userID{return models.User{},ErrGitHubLinkConflict}
  if u.ID==userID{index=i}
 }
 if index<0{return models.User{},ErrNotFound}
 prior:=s.users[index]
 if prior.VerificationPending||!strings.EqualFold(prior.Email,strings.TrimSpace(email))||(prior.GitHubAccountID>0&&prior.GitHubAccountID!=githubID){return models.User{},ErrGitHubLinkConflict}
 next:=prior;next.GitHubAccountID=githubID;s.users[index]=next
 if err:=s.persistLocked();err!=nil{s.users[index]=prior;return models.User{},err}
 return next.ToPublic(),nil
}
