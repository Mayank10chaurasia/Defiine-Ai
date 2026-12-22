package httpapi

import (
 "mime"
 "net/http"
 "time"
 "defineai-backend/internal/models"
 "defineai-backend/internal/profile"
)

func(s *Server) jobCompanyUser(w http.ResponseWriter,r *http.Request)(models.User,bool){
 user,ok:=s.candidateUser(w,r);if !ok{return models.User{},false}
 if user.VerificationPending {writeError(w,403,"verification_required","Verify your account first.");return models.User{},false}
 if s.profiles==nil {writeError(w,503,"profile_unavailable","Company profile is unavailable.");return models.User{},false}
 company,ok:=s.store.JobCompany(user.ID,r.PathValue("id"))
 if !ok{profileError(w,profile.ErrNotFound)}
 return company,ok
}
func(s *Server) handleJobCompany(w http.ResponseWriter,r *http.Request){
 company,ok:=s.jobCompanyUser(w,r);if !ok{return}
 p,err:=s.profiles.Get(r.Context(),company);if err!=nil{profileError(w,err);return}
 // Deliberately project organization fields only; never return account identity,
 // email, private storage keys, or unrelated profile data.
 details:=p.Company
 if details==nil{details=&models.CompanyDetails{}}
 w.Header().Set("Cache-Control","no-store")
 writeJSON(w,200,map[string]any{"name":company.Company,"company":details,"hasLogo":p.Logo!=nil})
}
func(s *Server) handleJobCompanyLogo(w http.ResponseWriter,r *http.Request){
 company,ok:=s.jobCompanyUser(w,r);if !ok{return}
 meta,file,err:=s.profiles.Open(r.Context(),company,"logo");if err!=nil{profileError(w,err);return}
 defer file.Close()
 w.Header().Set("Content-Type",meta.ContentType)
 w.Header().Set("Content-Disposition",mime.FormatMediaType("inline",map[string]string{"filename":meta.Name}))
 w.Header().Set("X-Content-Type-Options","nosniff")
 w.Header().Set("Content-Security-Policy","default-src 'none'; sandbox")
 http.ServeContent(w,r,meta.Name,time.Time{},file)
}
