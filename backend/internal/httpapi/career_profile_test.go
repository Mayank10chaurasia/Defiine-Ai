package httpapi

import (
	"encoding/json"
	"bytes"
	"image"
	"image/png"
	"mime/multipart"
	"net/http/httptest"
	"net/http"
	"path/filepath"
	"strings"
	"testing"

	"defineai-backend/internal/models"
	"defineai-backend/internal/profile"
	"defineai-backend/internal/store"
)

func TestCareerProfileSharingIsLimitedToTheApplicationOwner(t *testing.T) {
	root := t.TempDir()
	st, err := store.New(filepath.Join(root, "state.json"), "test-secret-key")
	if err != nil {
		t.Fatal(err)
	}
	repo, err := profile.NewDiskRepository(filepath.Join(root, "profiles"))
	if err != nil {
		t.Fatal(err)
	}
	blobs,err:=profile.NewDiskBlobs(filepath.Join(root,"files"))
	if err!=nil {t.Fatal(err)}
	server := NewServer(st, Config{StrictAuth: true, Profiles: profile.NewService(repo, blobs)}).Handler()
	register := func(email, role string) string {
		t.Helper()
		response := doJSON(t, server, http.MethodPost, "/api/auth/register", "", map[string]string{
			"name": "Test account", "email": email, "password": "TestingPassword123!", "role": role, "company": "Test Hiring",
		})
		var result struct{ Token string }
		if response.Code != http.StatusCreated || json.Unmarshal(response.Body.Bytes(), &result) != nil || result.Token == "" {
			t.Fatalf("registration failed: %d %s", response.Code, response.Body.String())
		}
		return result.Token
	}
	owner := register("owner@example.test", "recruiter")
	other := register("other@example.test", "recruiter")
	candidate := register("applicant@example.test", "candidate")
	job := doJSON(t, server, http.MethodPost, "/api/recruiter/templates", owner, models.InterviewTemplate{
		RoleTitle: "Developer", OpenPositions: 1, Questions: []models.InterviewQuestion{{Prompt: "Describe a project"}},
	})
	var template struct{ Template models.InterviewTemplate }
	if job.Code != http.StatusCreated || json.Unmarshal(job.Body.Bytes(), &template) != nil {
		t.Fatalf("job creation failed: %d %s", job.Code, job.Body.String())
	}
	applied := doJSON(t, server, http.MethodPost, "/api/candidate/applications", candidate, map[string]string{"roleId": template.Template.ID})
	var result struct{ Candidate models.CandidateRecord }
	if applied.Code != http.StatusCreated || json.Unmarshal(applied.Body.Bytes(), &result) != nil {
		t.Fatalf("application failed: %d %s", applied.Code, applied.Body.String())
	}
	path := "/api/recruiter/candidates/" + result.Candidate.ID + "/career-profile"
	save := func(share, shareLinks, shareDocuments bool) {
		t.Helper()
		hidden,visible,sem:=91.123,82.345,6.789
		response := doJSON(t, server, http.MethodPut, "/api/profile", candidate, map[string]any{"candidate": models.CandidateDetails{
 School:"School",HigherSecondarySchool:"Junior college",Grade10:models.AcademicResult{Value:&hidden,Unit:"percentage",Hidden:true},Grade12:models.AcademicResult{Value:&visible,Unit:"percentage"},Semesters:[]models.SemesterResult{{Semester:1,AcademicResult:models.AcademicResult{Value:&sem,Unit:"cgpa10"}}},
			Address: "private street address", DateOfBirth: "2000-01-01", ShareCareerProfile: share, ShareLinks: shareLinks, ShareDocuments:shareDocuments,
			Links: map[string]string{"linkedin":"https://example.test/professional"},
			CustomLinks: []models.ProfileLink{{Label:"Portfolio",URL:"https://example.test/portfolio"}},
			CareerProfile: models.CareerProfile{
				CustomSections:[]models.CustomProfileSection{{ID:"shared",Title:"Projects",Icon:"code",Entries:[]models.CustomProfileEntry{{ID:"entry1",Title:"Shared project"}}},{ID:"private",Title:"Private project",Icon:"file",Private:true}},
 Headline: "Platform developer", Experience: []models.WorkExperience{{ID: "one", Title: "Engineer", Company: "Example", StartMonth: "2023-02"}},
				Certifications: []models.Certification{{ID: "two", Name: "Cloud fundamentals", Issuer: "Example Learning", IssuedMonth: "2024-03"}},
			},
		}})
		if response.Code != http.StatusOK {
			t.Fatalf("profile save failed: %d %s", response.Code, response.Body.String())
		}
	}
	save(true, true, false)
	upload:=func(kind,name string,data []byte){
		t.Helper()
		var body bytes.Buffer
		writer:=multipart.NewWriter(&body)
		part,err:=writer.CreateFormFile("file",name)
		if err!=nil {t.Fatal(err)}
		if _,err=part.Write(data);err!=nil {t.Fatal(err)}
		if err=writer.Close();err!=nil {t.Fatal(err)}
		req:=httptest.NewRequest(http.MethodPut,"/api/profile/files/"+kind,&body)
		req.Header.Set("Authorization","Bearer "+candidate)
		req.Header.Set("Content-Type",writer.FormDataContentType())
		rec:=httptest.NewRecorder()
		server.ServeHTTP(rec,req)
		if rec.Code!=200 {t.Fatalf("upload %s: %d %s",kind,rec.Code,rec.Body.String())}
	}
	pdf:=[]byte("%PDF-1.7\nSample\n%%EOF\n")
	upload("resume","shared.pdf",pdf)
	var img bytes.Buffer
	if err:=png.Encode(&img,image.NewRGBA(image.Rect(0,0,8,8)));err!=nil {t.Fatal(err)}
	upload("photo","shared.png",img.Bytes())
 upload("cover","shared-cover.png",img.Bytes())
	files:=strings.TrimSuffix(path,"career-profile")+"files/"
	if r:=doJSON(t,server,http.MethodGet,files+"resume",owner,nil);r.Code!=404 {t.Fatalf("unshared file status %d",r.Code)}
	response := doJSON(t, server, http.MethodGet, path, owner, nil)
	body := response.Body.String()
	if response.Code != http.StatusOK || !strings.Contains(body, "Platform developer") || !strings.Contains(body, "Cloud fundamentals") || !strings.Contains(body,"https://example.test/professional") || !strings.Contains(body,"https://example.test/portfolio") ||
		strings.Contains(body, "dateOfBirth") || strings.Contains(body, "private street address") || strings.Contains(body,"91.123") || strings.Contains(body,"6.789") || strings.Contains(body,"Private project") || !strings.Contains(body,"82.345") || !strings.Contains(body,"Shared project") {
		t.Fatalf("unexpected shared profile: %d %s", response.Code, body)
	}
	response = doJSON(t, server, http.MethodGet, path, other, nil)
	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), `"profile":null`) {
		t.Fatalf("another recruiter received the profile: %d %s", response.Code, response.Body.String())
	}
	save(true, false, true)
	response = doJSON(t, server, http.MethodGet, path, owner, nil)
	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), "Platform developer") || strings.Contains(response.Body.String(),"https://example.test/") {
		t.Fatalf("private links were exposed: %d %s",response.Code,response.Body.String())
	}
	for _,kind:=range []string{"resume","photo","cover"} {
		r:=doJSON(t,server,http.MethodGet,files+kind,owner,nil)
		if r.Code!=200 {t.Fatalf("shared %s: %d %s",kind,r.Code,r.Body.String())}
		if r.Header().Get("Cache-Control")!="no-store" {t.Fatal("private file is cacheable")}
		if kind=="resume" && !bytes.Equal(r.Body.Bytes(),pdf) {t.Fatal("wrong resume contents")}
		if r:=doJSON(t,server,http.MethodGet,files+kind,other,nil);r.Code!=404 {t.Fatalf("unrelated recruiter received file: %d",r.Code)}
		if r:=doJSON(t,server,http.MethodGet,files+kind,candidate,nil);r.Code!=403 {t.Fatalf("candidate used recruiter file endpoint: %d",r.Code)}
	}
	if r:=doJSON(t,server,http.MethodGet,files+"logo",owner,nil);r.Code!=404 {t.Fatal("non-shared file kind accessible")}
	if strings.Contains(response.Body.String(),"\"key\"")||!strings.Contains(response.Body.String(),"shared.pdf"){t.Fatalf("invalid public file metadata: %s",response.Body.String())}
	save(false, true, true)
 if r:=doJSON(t,server,http.MethodGet,files+"cover",owner,nil);r.Code!=404 {t.Fatal("revoked cover still accessible")}
	if r:=doJSON(t,server,http.MethodGet,files+"resume",owner,nil);r.Code!=404 {t.Fatal("revoked file still accessible")}
	response = doJSON(t, server, http.MethodGet, path, owner, nil)
	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), `"profile":null`) {
		t.Fatalf("revoked profile remained visible: %d %s", response.Code, response.Body.String())
	}
}
