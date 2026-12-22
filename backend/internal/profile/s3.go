package profile

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/aws/signer/v4"
)

const S3URLLifetime = 5 * time.Minute
const s3Prefix = "profiles/"

var ErrStorageUnavailable = errors.New("private S3 storage is not configured")
var bucketName = regexp.MustCompile(`^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$`)
var regionName = regexp.MustCompile(`^[a-z]{2}(-[a-z0-9]+)+-[0-9]+$`)

type s3HTTPClient interface {
	Do(*http.Request) (*http.Response, error)
}

// S3Blobs writes validated objects directly to a private regional S3 bucket.
// Uses the AWS SDK v2 SigV4 signer already present in the Go module. No binary
// payload is written to local disk and no AWS secret is exposed to the client.
type S3Blobs struct {
	cfg      aws.Config
	bucket   string
	endpoint string
	client   s3HTTPClient
	signer   *v4.Signer
}

func NewS3Blobs(bucket string, cfg aws.Config) (*S3Blobs, error) {
	bucket = strings.TrimSpace(bucket)
	if !bucketName.MatchString(bucket) || strings.Contains(bucket, "..") ||
		!regionName.MatchString(cfg.Region) || cfg.Credentials == nil {
		return nil, errors.New("invalid AWS_S3_BUCKET, region, or AWS credentials configuration")
	}
	client := cfg.HTTPClient
	if client == nil {
		client = &http.Client{Timeout: 25 * time.Second}
	}
	return &S3Blobs{
		cfg: cfg, bucket: bucket, endpoint: "https://s3." + cfg.Region + ".amazonaws.com",
		client: client, signer: v4.NewSigner(),
	}, nil
}

func isScopedS3Key(key string) bool {
	for _, prefix := range []string{"candidate-logos/", "company-logos/", "resumes/", "resumes-json/", "profile-covers/", "job-images/"} {
		if strings.HasPrefix(key, prefix) {
			return true
		}
	}
	return false
}

func (b *S3Blobs) objectURL(key string) (*url.URL, error) {
	if !safeKey.MatchString(key) {
		return nil, errors.New("invalid blob key")
	}
	if isScopedS3Key(key) {
		return url.Parse(b.endpoint + "/" + b.bucket + "/" + key)
	}
	return url.Parse(b.endpoint + "/" + b.bucket + "/" + s3Prefix + key)
}

func payloadHash(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

func (b *S3Blobs) request(ctx context.Context, method, key string, payload []byte) (*http.Response, error) {
	target, err := b.objectURL(key)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, method, target.String(), bytes.NewReader(payload))
	if err != nil {
		return nil, err
	}
	hash := payloadHash(payload)
	req.Header.Set("X-Amz-Content-Sha256", hash)
	if method == http.MethodPut {
		req.Header.Set("Content-Type", http.DetectContentType(payload))
		req.Header.Set("X-Amz-Server-Side-Encryption", "AES256")
	}
	creds, err := b.cfg.Credentials.Retrieve(ctx)
	if err != nil {
		return nil, ErrStorageUnavailable
	}
	err = b.signer.SignHTTP(ctx, creds, req, hash, "s3", b.cfg.Region, time.Now().UTC(),
		func(o *v4.SignerOptions) { o.DisableURIPathEscaping = true })
	if err != nil {
		return nil, ErrStorageUnavailable
	}
	resp, err := b.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("S3 %s failed: %w", method, err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		resp.Body.Close()
		if resp.StatusCode == http.StatusNotFound && method == http.MethodGet {
			return nil, ErrNotFound
		}
		if resp.StatusCode == http.StatusNotFound && method == http.MethodDelete {
			return nil, nil
		}
		return nil, fmt.Errorf("S3 %s returned HTTP %d", method, resp.StatusCode)
	}
	return resp, nil
}

func (b *S3Blobs) Put(ctx context.Context, key string, src io.Reader) error {
	data, err := io.ReadAll(io.LimitReader(src, MaxResumeBytes+1))
	if err != nil {
		return err
	}
	if len(data) > MaxResumeBytes {
		return ErrTooLarge
	}
	resp, err := b.request(ctx, http.MethodPut, key, data)
	if resp != nil {
		resp.Body.Close()
	}
	return err
}

type memoryFile struct{ *bytes.Reader }

func (memoryFile) Close() error { return nil }

// Open preserves the existing authenticated binary response and supports Seek
// without a temp file. All uploaded files are constrained to at most 10 MiB.
func (b *S3Blobs) Open(ctx context.Context, key string) (io.ReadSeekCloser, error) {
	resp, err := b.request(ctx, http.MethodGet, key, nil)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, MaxResumeBytes+1))
	if err != nil {
		return nil, err
	}
	if len(data) > MaxResumeBytes {
		return nil, ErrTooLarge
	}
	return memoryFile{bytes.NewReader(data)}, nil
}

func (b *S3Blobs) Delete(ctx context.Context, key string) error {
	resp, err := b.request(ctx, http.MethodDelete, key, nil)
	if resp != nil {
		resp.Body.Close()
	}
	return err
}

// PresignDownload is called only after the profile service authorizes ownership.
// Signed response overrides ensure PDFs download rather than execute inline.
func (b *S3Blobs) PresignDownload(ctx context.Context, key, name, contentType, disposition string) (string, error) {
	target, err := b.objectURL(key)
	if err != nil {
		return "", err
	}
	q := target.Query()
	q.Set("X-Amz-Expires", "300")
	q.Set("response-content-type", contentType)
	q.Set("response-content-disposition", mime.FormatMediaType(disposition, map[string]string{"filename": name}))
	target.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target.String(), nil)
	if err != nil {
		return "", err
	}
	creds, err := b.cfg.Credentials.Retrieve(ctx)
	if err != nil {
		return "", ErrStorageUnavailable
	}
	signed, _, err := b.signer.PresignHTTP(ctx, creds, req, "UNSIGNED-PAYLOAD", "s3", b.cfg.Region, time.Now().UTC(),
		func(o *v4.SignerOptions) { o.DisableURIPathEscaping = true })
	return signed, err
}

// UnavailableBlobs allows the non-upload portions of the local app to start
// before the S3 bucket is configured. Uploads fail explicitly, never to disk.
type UnavailableBlobs struct{}

func (UnavailableBlobs) Put(context.Context, string, io.Reader) error { return ErrStorageUnavailable }
func (UnavailableBlobs) Open(context.Context, string) (io.ReadSeekCloser, error) {
	return nil, ErrStorageUnavailable
}
func (UnavailableBlobs) Delete(context.Context, string) error { return ErrStorageUnavailable }
