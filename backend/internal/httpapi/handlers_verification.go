package httpapi

import (
 "context"
 "errors"
 "net/http"

 "defineai-backend/internal/store"
)
func(s *Server)sendVerification(ctx context.Context,id,email string)error{
 if s.verificationMailer==nil{return errors.New("email service unavailable")}
 code,token,err:=s.store.IssueVerification(id);if err!=nil{return err};if token==""{return nil}
 return s.verificationMailer.SendVerification(ctx,email,code,token)
}
func(s *Server)handleResendVerification(w http.ResponseWriter,r *http.Request){
 u,_,ok:=s.requireAuth(w,r);if !ok{return}
 if err:=s.sendVerification(r.Context(),u.ID,u.Email);err!=nil{
  if errors.Is(err,store.ErrVerificationRate){writeError(w,429,"verification_rate","Wait one minute before requesting another message.");return}
  if errors.Is(err,store.ErrVerificationInvalid){writeError(w,400,"verification_expired","Verification has expired.");return}
  writeError(w,503,"verification_unavailable","Unable to send verification email. Try again later.");return
 }
 writeJSON(w,200,map[string]bool{"ok":true})
}
func(s *Server)handleVerifyOTP(w http.ResponseWriter,r *http.Request){
 u,_,ok:=s.requireAuth(w,r);if !ok{return}
 var body struct{Code string `json:"code"`}
 if decodeJSON(r,&body)!=nil{writeError(w,400,"invalid_json","Enter your six-digit code.");return}
 if !u.VerificationPending{writeJSON(w,200,map[string]bool{"ok":true});return}
 if err:=s.store.ConsumeVerification(u.ID,body.Code,false);err!=nil{writeError(w,400,"invalid_verification","Invalid or expired code. Request a new code if necessary.");return}
 writeJSON(w,200,map[string]bool{"ok":true})
}
func(s *Server)handleVerifyLink(w http.ResponseWriter,r *http.Request){
 var body struct{Token string `json:"token"`}
 if decodeJSON(r,&body)!=nil{writeError(w,400,"invalid_json","Invalid verification link.");return}
 if err:=s.store.ConsumeVerification("",body.Token,true);err!=nil{writeError(w,400,"invalid_verification","This link is expired or has already been used.");return}
 writeJSON(w,200,map[string]bool{"ok":true})
}

func (s *Server) handleCancelVerification(w http.ResponseWriter, r *http.Request) {
	u, _, ok := s.requireAuth(w, r)
	if !ok { return }
	if err := s.store.CancelPendingRegistration(u.ID); err != nil {
		switch {
		case errors.Is(err, store.ErrRegistrationVerified):
			writeError(w, http.StatusConflict, "already_verified", "Your account is already verified and cannot be cancelled here.")
		case errors.Is(err, store.ErrNotFound):
			writeError(w, http.StatusUnauthorized, "unauthorized", "This registration is no longer active.")
		default:
			writeError(w, http.StatusServiceUnavailable, "storage_unavailable", "Unable to cancel your registration. Please try again.")
		}
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok":true})
}
