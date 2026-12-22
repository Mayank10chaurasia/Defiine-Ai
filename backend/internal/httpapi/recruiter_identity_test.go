package httpapi

import (
	"defineai-backend/internal/models"
	"defineai-backend/internal/profile"
	"defineai-backend/internal/store"
	"encoding/json"
	"net/http"
	"path/filepath"
	"testing"
)

func TestRecruiterIdentityProfileUpdate(t *testing.T) {
	root := t.TempDir()
	path := filepath.Join(root, "state.json")
	st, err := store.New(path, "identity-test-secret")
	if err != nil {
		t.Fatal(err)
	}
	repo, err := profile.NewDiskRepository(filepath.Join(root, "profiles"))
	if err != nil {
		t.Fatal(err)
	}
	blobs, err := profile.NewDiskBlobs(filepath.Join(root, "files"))
	if err != nil {
		t.Fatal(err)
	}
	h := NewServer(st, Config{StrictAuth: true, Profiles: profile.NewService(repo, blobs)}).Handler()
	token, original, err := st.RegisterUser("Original HR", "owner@example.test", "ExamplePassword!", "recruiter", "Old company", false)
	if err != nil {
		t.Fatal(err)
	}
	other, otherUser, err := st.RegisterUser("Other HR", "other@example.test", "ExamplePassword!", "recruiter", "Other company", false)
	if err != nil {
		t.Fatal(err)
	}
	candidate, _, err := st.RegisterUser("Candidate", "candidate-update@example.test", "ExamplePassword!", "candidate", "", false)
	if err != nil {
		t.Fatal(err)
	}
	save := func(tok string, body map[string]any, want int) {
		t.Helper()
		r := doJSON(t, h, http.MethodPut, "/api/profile", tok, body)
		if r.Code != want {
			t.Fatalf("update %d != %d: %s", r.Code, want, r.Body.String())
		}
	}
	save(candidate, map[string]any{"companyName": "Unauthorized"}, 403)
	save(token, map[string]any{"companyName": "  "}, 400)
	save(token, map[string]any{"recruiterName": "  Updated HR  ", "companyName": "  Actual Company  ", "company": map[string]any{"industry": "Textile"}}, 200)
	get := func(tok string) models.User {
		t.Helper()
		r := doJSON(t, h, http.MethodGet, "/api/auth/me", tok, nil)
		var v struct{ User models.User }
		if r.Code != 200 || json.Unmarshal(r.Body.Bytes(), &v) != nil {
			t.Fatalf("account %d %s", r.Code, r.Body.String())
		}
		return v.User
	}
	job := doJSON(t, h, http.MethodPost, "/api/recruiter/templates", token, models.InterviewTemplate{RoleTitle: "Engineer", OpenPositions: 1, Questions: []models.InterviewQuestion{{Prompt: "Describe a project"}}})
	var posting struct{ Template models.InterviewTemplate }
	if job.Code != 201 || json.Unmarshal(job.Body.Bytes(), &posting) != nil || posting.Template.ID == "" {
		t.Fatalf("job creation %d %s", job.Code, job.Body.String())
	}
	company := doJSON(t, h, http.MethodGet, "/api/candidate/jobs/"+posting.Template.ID+"/company", candidate, nil)
	var publicCompany struct {
		Name    string
		Company models.CompanyDetails
	}
	if company.Code != 200 || json.Unmarshal(company.Body.Bytes(), &publicCompany) != nil || publicCompany.Name != "Actual Company" || publicCompany.Company.Industry != "Textile" {
		t.Fatalf("public employer %d %s", company.Code, company.Body.String())
	}
	updated := get(token)
	if updated.ID != original.ID || updated.Name != "Updated HR" || updated.Company != "Actual Company" || updated.Role != original.Role || updated.Email != original.Email || !updated.HasPassword {
		t.Fatalf("wrong updated account: %+v", updated)
	}
	if u := get(other); u.ID != otherUser.ID || u.Company != "Other company" {
		t.Fatal("other account changed")
	}
	st, err = store.New(path, "identity-test-secret")
	if err != nil {
		t.Fatal(err)
	}
	_, reloaded, err := st.LoginUser(original.Email, "ExamplePassword!")
	if err != nil || reloaded.Company != "Actual Company" || reloaded.Name != "Updated HR" || reloaded.ID != original.ID {
		t.Fatalf("persistence: %+v %v", reloaded, err)
	}
	_, oauth, err := st.UpsertGoogleOAuthUser("Independent HR", "independent@gmail.com", "recruiter", "independent-subject", true)
	if err != nil || oauth.Company != "" {
		t.Fatalf("wrong OAuth default: %+v %v", oauth, err)
	}
}
