package httpapi

import (
 "errors"
 "mime"
 "net/http"
 "strconv"
 "time"
 "defineai-backend/internal/models"
 "defineai-backend/internal/profile"
 "defineai-backend/internal/store"
)
func imageSlot(w http.ResponseWriter,r *http.Request)(int,bool){
 slot,err:=strconv.Atoi(r.PathValue("slot"));if err!=nil||slot<1||slot>4{writeError(w,400,"invalid_slot","Choose an image slot from 1 to 4.");return 0,false};return slot,true
}
func(s *Server) jobImageOwner(w http.ResponseWriter,r *http.Request)(*models.User,int,bool){
 u,ok:=s.profileUser(w,r);if !ok{return nil,0,false}
 if u.Role!="recruiter"{writeError(w,403,"forbidden","Recruiter role is required.");return nil,0,false}
 slot,ok:=imageSlot(w,r);if !ok{return nil,0,false}
 if _,err:=s.store.OwnedJob(u.ID,r.PathValue("id"));err!=nil{writeError(w,404,"job_not_found","Job not found.");return nil,0,false}
 return u,slot,true
}
func(s *Server) handleUploadJobImage(w http.ResponseWriter,r *http.Request){
 u,slot,ok:=s.jobImageOwner(w,r);if !ok{return}
 if err:=r.ParseMultipartForm(profile.MaxJobImageBytes+(128<<10));err!=nil{
  var large *http.MaxBytesError;if errors.As(err,&large){profileError(w,profile.ErrTooLarge)}else{writeError(w,400,"invalid_upload","Choose one image.");};return
 }
 defer r.MultipartForm.RemoveAll()
 if len(r.MultipartForm.File)!=1||len(r.MultipartForm.File["file"])!=1{writeError(w,400,"invalid_upload","Choose exactly one image.");return}
 file,header,err:=r.FormFile("file");if err!=nil{writeError(w,400,"missing_file","Choose an image.");return};defer file.Close()
 id:=r.PathValue("id");img,err:=s.profiles.PutJobImage(r.Context(),id,slot,header.Filename,file)
 if err!=nil{if errors.Is(err,profile.ErrFileType){writeError(w,415,"invalid_image","Choose a static PNG, JPEG or WebP image (maximum 4096 × 4096).")}else{profileError(w,err)};return}
 images,old,err:=s.store.ReplaceJobImage(u.ID,id,slot,&img)
 if err!=nil{s.profiles.CleanupJobImage(id,img);if errors.Is(err,store.ErrNotFound){writeError(w,404,"job_not_found","Job not found.")}else{writeError(w,503,"image_save_failed","Unable to save image.")};return}
 if old!=nil{s.profiles.CleanupJobImage(id,*old)}
 writeJSON(w,200,map[string]any{"images":images})
}
func(s *Server) handleDeleteJobImage(w http.ResponseWriter,r *http.Request){
 u,slot,ok:=s.jobImageOwner(w,r);if !ok{return}
 id:=r.PathValue("id");images,old,err:=s.store.ReplaceJobImage(u.ID,id,slot,nil)
 if err!=nil{if errors.Is(err,store.ErrNotFound){writeError(w,404,"job_not_found","Job not found.")}else{writeError(w,503,"image_delete_failed","Unable to remove image.")};return}
 if old!=nil{s.profiles.CleanupJobImage(id,*old)}
 writeJSON(w,200,map[string]any{"images":images})
}
func(s *Server) handleJobImage(w http.ResponseWriter,r *http.Request){
 u,ok:=s.profileUser(w,r);if !ok{return}
 slot,ok:=imageSlot(w,r);if !ok{return}
 id:=r.PathValue("id");img,err:=s.store.JobImageForUser(*u,id,slot);if err!=nil{profileError(w,profile.ErrNotFound);return}
 file,err:=s.profiles.OpenJobImage(r.Context(),id,img);if err!=nil{profileError(w,err);return};defer file.Close()
 w.Header().Set("Content-Type",img.ContentType)
 w.Header().Set("Content-Disposition",mime.FormatMediaType("inline",map[string]string{"filename":img.Name}))
 w.Header().Set("X-Content-Type-Options","nosniff")
 w.Header().Set("Content-Security-Policy","default-src 'none'; sandbox")
 http.ServeContent(w,r,img.Name,time.Time{},file)
}
