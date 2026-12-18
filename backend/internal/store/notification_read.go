package store

import "errors"

const MaxReadNotifications=1000
var ErrInvalidNotificationIDs=errors.New("invalid notification identifiers")

func(s *Store) NotificationRead(userID string)([]string,error){
 s.mu.RLock();defer s.mu.RUnlock()
 for _,u:=range s.users{if u.ID==userID&&!u.VerificationPending{return append([]string{},u.NotificationReadIDs...),nil}}
 return nil,ErrNotFound
}
func(s *Store) MarkNotificationsRead(userID string,ids []string)([]string,error){
 if len(ids)==0||len(ids)>MaxReadNotifications{return nil,ErrInvalidNotificationIDs}
 for _,id:=range ids{if len(id)==0||len(id)>240{return nil,ErrInvalidNotificationIDs}}
 s.mu.Lock();defer s.mu.Unlock()
 for i,u:=range s.users{
  if u.ID!=userID||u.VerificationPending{continue}
  merged:=make([]string,0,MaxReadNotifications)
  seen:=map[string]bool{}
  for _,group:=range [][]string{ids,u.NotificationReadIDs}{
   for _,id:=range group{if !seen[id]&&len(merged)<MaxReadNotifications{seen[id]=true;merged=append(merged,id)}}
  }
  next:=u;next.NotificationReadIDs=merged;s.users[i]=next
  if err:=s.persistLocked();err!=nil{s.users[i]=u;return nil,err}
  return append([]string{},merged...),nil
 }
 return nil,ErrNotFound
}
