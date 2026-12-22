package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"defineai-backend/internal/profile"
	"defineai-backend/internal/store"
)

type capturedReset struct { token string }
func (c *capturedReset) SendPasswordReset(_ context.Context, _ string, token string) error { c.token=token; return nil }

func TestProfileRoutesAndPasswordReset(t *testing.T) {
	root:=t.TempDir()
	st,err:=store.New(filepath.Join(root,"state.json"),"test-secret-key")
	if err!=nil{t.Fatal(err)}
	repo,err:=profile.NewDiskRepository(filepath.Join(root,"metadata"));if err!=nil{t.Fatal(err)}
	blobs,err:=profile.NewDiskBlobs(filepath.Join(root,"files"));if err!=nil{t.Fatal(err)}
	sender:=&capturedReset{}
	server:=NewServer(st,Config{StrictAuth:true,Profiles:profile.NewService(repo,blobs),ResetMailer:sender}).Handler()
	resp:=doJSON(t,server,http.MethodPost,"/api/auth/register","",map[string]string{"name":"Test Candidate","email":"profile-test@example.test","password":"OldTestPassword123!","role":"candidate"})
	if resp.Code!=http.StatusCreated{t.Fatalf("register: %d",resp.Code)}
	var login struct{Token string `json:"token"`}
	if err=json.Unmarshal(resp.Body.Bytes(),&login);err!=nil{t.Fatal(err)}
	if r:=doJSON(t,server,http.MethodGet,"/api/profile","",nil);r.Code!=http.StatusUnauthorized{t.Fatalf("anonymous profile response %d",r.Code)}
	var body bytes.Buffer
	writer:=multipart.NewWriter(&body)
	part,err:=writer.CreateFormFile("file","test.pdf");if err!=nil{t.Fatal(err)}
	_,_=part.Write([]byte("%PDF-1.7\nexample\n%%EOF\n"))
	_ = writer.Close()
	req:=httptest.NewRequest(http.MethodPut,"/api/profile/files/resume",&body)
	req.Header.Set("Content-Type",writer.FormDataContentType())
	req.Header.Set("Authorization","Bearer "+login.Token)
	rec:=httptest.NewRecorder();server.ServeHTTP(rec,req)
	if rec.Code!=http.StatusOK{t.Fatalf("upload: %d %s",rec.Code,rec.Body.String())}
	if bytes.Contains(rec.Body.Bytes(),[]byte(`"key"`)){t.Fatal("opaque blob key leaked")}
	resp=doJSON(t,server,http.MethodPut,"/api/profile",login.Token,map[string]any{"candidate":map[string]any{"school":"Sample School","grade10":map[string]any{"value":91.2,"unit":"percentage"}},"complete":true})
	if resp.Code!=http.StatusOK{t.Fatalf("save: %d %s",resp.Code,resp.Body.String())}
	resp=doJSON(t,server,http.MethodPost,"/api/auth/password-reset/request","",map[string]string{"email":"profile-test@example.test"})
	if resp.Code!=http.StatusAccepted||sender.token==""{t.Fatalf("reset request: %d",resp.Code)}
	if bytes.Contains(resp.Body.Bytes(),[]byte(sender.token)){t.Fatal("reset token returned in API")}
	resp=doJSON(t,server,http.MethodPost,"/api/auth/password-reset/confirm","",map[string]string{"token":sender.token,"password":"NewTestPassword987!"})
	if resp.Code!=http.StatusOK{t.Fatalf("reset confirm: %d",resp.Code)}
	if r:=doJSON(t,server,http.MethodGet,"/api/auth/me",login.Token,nil);r.Code!=http.StatusUnauthorized{t.Fatal("old session remained active")}
	if r:=doJSON(t,server,http.MethodPost,"/api/auth/password-reset/confirm","",map[string]string{"token":sender.token,"password":"AnotherPassword1!"});r.Code!=http.StatusBadRequest{t.Fatal("reset token reused")}
}
