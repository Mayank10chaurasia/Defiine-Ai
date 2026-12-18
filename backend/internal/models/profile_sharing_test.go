package models

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestSharedCareerProjectionPrivacy(t *testing.T) {
	hidden, shown, semester := 91.123, 82.345, 6.789
	account := AccountProfile{Role: "candidate", Candidate: &CandidateDetails{ShareCareerProfile: true, ShareDocuments: true, ShareLinks: false, School: "School", HigherSecondarySchool: "Junior college", College: "College", Degree: "Engineering", DateOfBirth: "2000-03-14", Address: "private street", Grade10: AcademicResult{Value: &hidden, Unit: "percentage", Hidden: true}, Grade12: AcademicResult{Value: &shown, Unit: "percentage"}, Semesters: []SemesterResult{{Semester: 1, AcademicResult: AcademicResult{Value: &semester, Unit: "cgpa10"}}}, Links: map[string]string{"github": "https://github.com/private"}, CareerProfile: CareerProfile{CustomSections: []CustomProfileSection{{ID: "shared", Title: "Projects", Icon: "code", Entries: []CustomProfileEntry{{ID: "e", Title: "Shared entry"}}}, {ID: "private", Title: "Private section", Icon: "file", Private: true, Entries: []CustomProfileEntry{{ID: "p", Title: "private entry"}}}}}}, Photo: &ProfileFile{Key: "secret-photo-key", Name: "photo.png"}, Resume: &ProfileFile{Key: "secret-resume-key", Name: "resume.pdf"}, Cover: &ProfileFile{Key: "secret-cover-key", Name: "cover.png"}}
	shared := account.SharedCareer()
	if shared == nil {
		t.Fatal("shared profile missing")
	}
	raw, err := json.Marshal(shared)
	if err != nil {
		t.Fatal(err)
	}
	body := string(raw)
	for _, forbidden := range []string{"91.123", "6.789", "dateOfBirth", "private street", "private entry", "Private section", "secret-photo-key", "secret-resume-key", "secret-cover-key", "github.com/private", "semesters"} {
		if strings.Contains(body, forbidden) {
			t.Fatalf("leaked %q: %s", forbidden, body)
		}
	}
	for _, required := range []string{"82.345", "Shared entry", "photo.png", "resume.pdf", "cover.png"} {
		if !strings.Contains(body, required) {
			t.Fatalf("missing %q: %s", required, body)
		}
	}
	if account.Candidate.Grade10.Value == nil || !account.Candidate.Grade10.Hidden || len(account.Candidate.CustomSections) != 2 || account.Photo.Key == "" {
		t.Fatal("projection mutated owner data")
	}
	account.Candidate.ShareDocuments = false
	account.Candidate.ShareLinks = true
	shared = account.SharedCareer()
	if shared.Photo != nil || shared.Resume != nil || shared.Cover != nil || len(shared.Links) == 0 {
		t.Fatal("document or links sharing ignored")
	}
	account.Candidate.ShareCareerProfile = false
	if account.SharedCareer() != nil {
		t.Fatal("career sharing opt-out ignored")
	}
}
