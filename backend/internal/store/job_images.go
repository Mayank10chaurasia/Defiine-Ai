package store

import (
 "errors"
 "sort"
 "time"
 "defineai-backend/internal/models"
)

var ErrJobHasImages=errors.New("remove job images before deleting the posting")

// Only the owner may mutate image metadata. The image slots are limited to 1–4.
func(s *Store) OwnedJob(owner,id string)(models.InterviewTemplate,error){
 s.mu.RLock();defer s.mu.RUnlock()
 for _,j:=range s.templates{if owner!=""&&j.ID==id&&j.HiringOwnerID==owner{return j,nil}}
 return models.InterviewTemplate{},ErrNotFound
}
func(s *Store) JobImageForUser(user models.User,id string,slot int)(models.JobImage,error){
 s.mu.RLock();defer s.mu.RUnlock()
 for _,j:=range s.templates{
  if j.ID!=id||j.HiringOwnerID==""{continue}
  allowed:=user.Role=="recruiter"&&user.ID==j.HiringOwnerID
  if user.Role=="candidate"&&user.ID!=""{
   allowed=JobPostingState(j,time.Now())=="active"
   if !allowed{for _,a:=range s.candidates{if a.ApplicantID==user.ID&&a.RoleID==j.ID&&a.HiringOwnerID==j.HiringOwnerID{allowed=true;break}}}
  }
  if !allowed{return models.JobImage{},ErrNotFound}
  for _,img:=range j.Images{if img.Slot==slot{return img,nil}}
 }
 return models.JobImage{},ErrNotFound
}
func(s *Store) ReplaceJobImage(owner,id string,slot int,img *models.JobImage)([]models.JobImage,*models.JobImage,error){
 if owner==""||slot<1||slot>4{return nil,nil,ErrNotFound}
 s.mu.Lock();defer s.mu.Unlock()
 for i,j:=range s.templates{
  if j.ID!=id||j.HiringOwnerID!=owner{continue}
  var old *models.JobImage
  images:=make([]models.JobImage,0,4)
  for _,entry:=range j.Images{if entry.Slot==slot{copy:=entry;old=&copy}else{images=append(images,entry)}}
  if img!=nil{copy:=*img;copy.Slot=slot;images=append(images,copy)}
  sort.Slice(images,func(i,j int)bool{return images[i].Slot<images[j].Slot})
  next:=j;next.Images=images;s.templates[i]=next
  if err:=s.persistLocked();err!=nil{s.templates[i]=j;return nil,nil,err}
  return images,old,nil
 }
 return nil,nil,ErrNotFound
}
