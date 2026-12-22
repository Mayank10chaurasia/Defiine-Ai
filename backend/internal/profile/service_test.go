package profile

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/png"
	"io"
	"path/filepath"
	"testing"

	"defineai-backend/internal/models"
)

func TestRoleOwnedFilesAndReplacement(t *testing.T) {
	ctx := context.Background()
	root := t.TempDir()
	repo, err := NewDiskRepository(filepath.Join(root, "metadata"))
	if err != nil {
		t.Fatal(err)
	}
	blobs, err := NewDiskBlobs(filepath.Join(root, "files"))
	if err != nil {
		t.Fatal(err)
	}
	service := NewService(repo, blobs)
	candidate := models.User{ID: "candidate-a", Role: "candidate"}
	other := models.User{ID: "candidate-b", Role: "candidate"}
	recruiter := models.User{ID: "recruiter-a", Role: "recruiter"}
	if _, err := service.Upload(ctx, candidate, "logo", "logo.png", bytes.NewReader(nil)); !errors.Is(err, ErrForbidden) {
		t.Fatalf("candidate uploaded corporate logo: %v", err)
	}
	if _, err := service.Upload(ctx, candidate, "resume", "bad.pdf", bytes.NewReader([]byte("not a pdf"))); !errors.Is(err, ErrFileType) {
		t.Fatalf("invalid PDF accepted: %v", err)
	}
	pdf := []byte("%PDF-1.7\nexample test\n%%EOF\n")
	p, err := service.Upload(ctx, candidate, "resume", "resume.pdf", bytes.NewReader(pdf))
	if err != nil || p.Resume == nil || p.Resume.Key != "" {
		t.Fatalf("unexpected upload result %v %v", p.Resume, err)
	}
	if _, _, err := service.Open(ctx, other, "resume"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("another account accessed file: %v", err)
	}
	_, file, err := service.Open(ctx, candidate, "resume")
	if err != nil {
		t.Fatal(err)
	}
	got, err := io.ReadAll(file)
	file.Close()
	if err != nil || !bytes.Equal(got, pdf) {
		t.Fatalf("stored content mismatch: %v", err)
	}
	mark := 91.25
	details := &models.CandidateDetails{School: "Sample School", Grade10: models.AcademicResult{Value: &mark, Unit: "percentage"}}
	p, err = service.Update(ctx, candidate, details, true)
	if err != nil || !p.Completed {
		t.Fatalf("profile not completed: %v", err)
	}
	// Verify metadata and file survive reopening the service.
	p, err = NewService(repo, blobs).Get(ctx, candidate)
	if err != nil || p.Candidate.Grade10.Value == nil || *p.Candidate.Grade10.Value != mark {
		t.Fatalf("metadata did not persist: %v", err)
	}
	p, err = service.Delete(ctx, candidate, "resume")
	if err != nil || p.Resume != nil || p.Completed {
		t.Fatalf("delete failed: %v", err)
	}
	var imageBytes bytes.Buffer
	if err = png.Encode(&imageBytes, image.NewRGBA(image.Rect(0, 0, 32, 32))); err != nil {
		t.Fatal(err)
	}
	if _, err = service.Upload(ctx, recruiter, "logo", "logo.png", &imageBytes); err != nil {
		t.Fatal(err)
	}
	if _, err = service.Update(ctx, recruiter, nil, true); err != nil {
		t.Fatal(err)
	}
}

func TestAcademicResultsRejectInvalidScale(t *testing.T) {
	bad := 10.2
	d := &models.CandidateDetails{Graduation: models.AcademicResult{Value: &bad, Unit: "cgpa10"}}
	if err := validateDetails(d); !errors.Is(err, ErrInvalid) {
		t.Fatal("accepted out-of-range CGPA")
	}
	d = &models.CandidateDetails{Semesters: []models.SemesterResult{{Semester: 1}, {Semester: 1}}}
	if err := validateDetails(d); !errors.Is(err, ErrInvalid) {
		t.Fatal("accepted duplicate semester")
	}
}

func TestCandidatePhotoIsOptionalAndPrivate(t *testing.T) {
	ctx := context.Background()
	root := t.TempDir()
	repo, err := NewDiskRepository(filepath.Join(root, "metadata"))
	if err != nil {
		t.Fatal(err)
	}
	blobs, err := NewDiskBlobs(filepath.Join(root, "files"))
	if err != nil {
		t.Fatal(err)
	}
	svc := NewService(repo, blobs)
	user := models.User{ID: "photo-user", Role: "candidate"}
	other := models.User{ID: "another-user", Role: "candidate"}
	if _, err = svc.Upload(ctx, user, "resume", "resume.pdf", bytes.NewReader([]byte("%PDF-1.7\n%%EOF\n"))); err != nil {
		t.Fatal(err)
	}
	if _, err = svc.Update(ctx, user, nil, true); err != nil {
		t.Fatal(err)
	}
	var pngData bytes.Buffer
	if err = png.Encode(&pngData, image.NewRGBA(image.Rect(0, 0, 32, 32))); err != nil {
		t.Fatal(err)
	}
	p, err := svc.Upload(ctx, user, "photo", "photo.png", &pngData)
	if err != nil || p.Photo == nil || p.Photo.Key != "" {
		t.Fatalf("photo upload: %v", err)
	}
	if _, _, err = svc.Open(ctx, other, "photo"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("other user accessed photo: %v", err)
	}
	p, err = NewService(repo, blobs).Get(ctx, user)
	if err != nil || p.Photo == nil {
		t.Fatalf("photo not persistent: %v", err)
	}
	p, err = svc.Delete(ctx, user, "photo")
	if err != nil || p.Photo != nil || !p.Completed {
		t.Fatalf("removing optional photo affected profile: %v", err)
	}
}

func TestCoverIsOptionalAndPrivateForBothRoles(t *testing.T) {
	ctx := context.Background()
	root := t.TempDir()
	repo, err := NewDiskRepository(filepath.Join(root, "metadata"))
	if err != nil {
		t.Fatal(err)
	}
	blobs, err := NewDiskBlobs(filepath.Join(root, "files"))
	if err != nil {
		t.Fatal(err)
	}
	svc := NewService(repo, blobs)
	var img bytes.Buffer
	if err = png.Encode(&img, image.NewRGBA(image.Rect(0, 0, 64, 24))); err != nil {
		t.Fatal(err)
	}
	for _, role := range []string{"candidate", "recruiter"} {
		user := models.User{ID: "cover-" + role, Role: role}
		other := models.User{ID: "other-" + role, Role: role}
		if role == "candidate" {
			_, err = svc.Upload(ctx, user, "resume", "resume.pdf", bytes.NewReader([]byte("%PDF-1.7\n%%EOF\n")))
		} else {
			_, err = svc.Upload(ctx, user, "logo", "logo.png", bytes.NewReader(img.Bytes()))
		}
		if err != nil {
			t.Fatal(err)
		}
		if _, err = svc.Update(ctx, user, nil, true); err != nil {
			t.Fatal(err)
		}
		p, err := svc.Upload(ctx, user, "cover", "cover.png", bytes.NewReader(img.Bytes()))
		if err != nil || p.Cover == nil || p.Cover.Key != "" || !p.Completed {
			t.Fatalf("cover upload: %v", err)
		}
		if _, _, err = svc.Open(ctx, other, "cover"); !errors.Is(err, ErrNotFound) {
			t.Fatalf("another account accessed cover: %v", err)
		}
		p, err = NewService(repo, blobs).Get(ctx, user)
		if err != nil || p.Cover == nil {
			t.Fatalf("cover metadata did not persist: %v", err)
		}
		p, err = svc.Delete(ctx, user, "cover")
		if err != nil || p.Cover != nil || !p.Completed {
			t.Fatalf("optional cover removal: %v", err)
		}
	}
}
