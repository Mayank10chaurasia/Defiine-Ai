package profile

import (
	"context"
	"defineai-backend/internal/models"
	"path/filepath"
	"testing"
)

func TestCustomSectionsAndGradeVisibilityPersist(t *testing.T) {
	ctx := context.Background()
	root := t.TempDir()
	repo, err := NewDiskRepository(filepath.Join(root, "profiles"))
	if err != nil {
		t.Fatal(err)
	}
	blobs, err := NewDiskBlobs(filepath.Join(root, "blobs"))
	if err != nil {
		t.Fatal(err)
	}
	svc := NewService(repo, blobs)
	u := models.User{ID: "custom-user", Role: "candidate"}
	profile, err := svc.Get(ctx, u)
	if err != nil {
		t.Fatal(err)
	}
	details := profile.Candidate
	mark := 92.5
	details.Grade10 = models.AcademicResult{Value: &mark, Unit: "percentage", Hidden: true}
	details.CustomSections = []models.CustomProfileSection{{ID: "projects", Title: " Projects ", Icon: "code", Private: true, Entries: []models.CustomProfileEntry{{ID: "project1", Title: " Project 1 ", Description: " Details "}}}}
	if _, err = svc.Update(ctx, u, details, false); err != nil {
		t.Fatal(err)
	}
	saved, err := NewService(repo, blobs).Get(ctx, u)
	if err != nil {
		t.Fatal(err)
	}
	got := saved.Candidate
	if !got.Grade10.Hidden || got.Grade10.Value == nil || *got.Grade10.Value != mark || len(got.CustomSections) != 1 || got.CustomSections[0].Title != "Projects" || got.CustomSections[0].Entries[0].Title != "Project 1" || !got.CustomSections[0].Private {
		t.Fatalf("persistence mismatch: %+v", got)
	}
	got.CustomSections[0].Icon = "not-an-icon"
	if _, err = svc.Update(ctx, u, got, false); err != ErrInvalid {
		t.Fatalf("invalid icon accepted: %v", err)
	}
	got.CustomSections[0].Icon = "code"
	got.CustomSections[0].Entries = append(got.CustomSections[0].Entries, got.CustomSections[0].Entries[0])
	if _, err = svc.Update(ctx, u, got, false); err != ErrInvalid {
		t.Fatalf("duplicate entry accepted: %v", err)
	}
	got.CustomSections = nil
	if _, err = svc.Update(ctx, u, got, false); err != nil {
		t.Fatal(err)
	}
	saved, err = svc.Get(ctx, u)
	if err != nil || len(saved.Candidate.CustomSections) != 0 || !saved.Candidate.Grade10.Hidden {
		t.Fatal("deletion or grade retention failed", err)
	}
}
