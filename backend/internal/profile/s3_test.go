package profile

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/credentials"
)

func TestS3BlobsPrivateRoundTrip(t *testing.T) {
	ctx := context.Background()
	key := strings.Repeat("a", 32)
	content := "%PDF-1.7 private test"
	var stored string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/private-test/profiles/"+key {
			t.Errorf("unexpected object path: %s", r.URL.Path)
		}
		if !strings.HasPrefix(r.Header.Get("Authorization"), "AWS4-HMAC-SHA256 ") {
			t.Error("S3 request was not signed")
		}
		switch r.Method {
		case http.MethodPut:
			if r.Header.Get("X-Amz-Server-Side-Encryption") != "AES256" {
				t.Error("missing server-side encryption")
			}
			b, err := io.ReadAll(r.Body)
			if err != nil {
				t.Error(err)
			}
			stored = string(b)
			w.WriteHeader(http.StatusOK)
		case http.MethodGet:
			if stored == "" {
				http.NotFound(w, r)
				return
			}
			_, _ = io.WriteString(w, stored)
		case http.MethodDelete:
			stored = ""
			w.WriteHeader(http.StatusNoContent)
		default:
			w.WriteHeader(http.StatusMethodNotAllowed)
		}
	}))
	defer server.Close()
	blobs, err := NewS3Blobs("private-test", aws.Config{
		Region: "ap-south-1",
		Credentials: credentials.NewStaticCredentialsProvider("test-access", "test-secret", ""),
		HTTPClient: server.Client(),
	})
	if err != nil {
		t.Fatal(err)
	}
	blobs.endpoint = server.URL
	if err := blobs.Put(ctx, key, strings.NewReader(content)); err != nil {
		t.Fatal(err)
	}
	f, err := blobs.Open(ctx, key)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	data, err := io.ReadAll(f)
	if err != nil || string(data) != content {
		t.Fatalf("unexpected content: %q (%v)", data, err)
	}
	if _, err := f.Seek(0, io.SeekStart); err != nil {
		t.Fatal(err)
	}
	signed, err := blobs.PresignDownload(ctx, key, "resume.pdf", "application/pdf", "attachment")
	if err != nil {
		t.Fatal(err)
	}
	target, err := url.Parse(signed)
	if err != nil {
		t.Fatal(err)
	}
	q := target.Query()
	if q.Get("X-Amz-Expires") != "300" || q.Get("X-Amz-Signature") == "" ||
		!strings.HasPrefix(q.Get("response-content-disposition"), "attachment;") {
		t.Fatal("invalid signed download parameters")
	}
	if err := blobs.Delete(ctx, key); err != nil {
		t.Fatal(err)
	}
	if _, err := blobs.Open(ctx, key); !errors.Is(err, ErrNotFound) {
		t.Fatalf("deleted object: %v", err)
	}
	if _, err := blobs.Open(ctx, "../foreign-object"); err == nil {
		t.Fatal("invalid object key accepted")
	}
}

func TestUnavailableBlobsDoesNotAcceptUploads(t *testing.T) {
	if err := (UnavailableBlobs{}).Put(context.Background(), strings.Repeat("a", 32), strings.NewReader("file")); !errors.Is(err, ErrStorageUnavailable) {
		t.Fatalf("expected explicit storage error, got %v", err)
	}
}
