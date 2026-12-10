package store

import (
	"bytes"
	"context"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
)

const defaultS3Region = "ap-south-1"

// MediaFolders maps logical upload categories to S3 folder prefixes.
var MediaFolders = map[string]string{
	"company-logo":        "company-logos",
	"candidate-logo":      "candidate-logos",
	"resume":              "resumes",
	"interview-recording": "interview-recordings",
}

// S3Config configures AWS S3 media storage.
type S3Config struct {
	Bucket          string
	Region          string
	AccessKeyID     string
	SecretAccessKey string
}

// Enabled reports whether S3 media storage is configured.
func (c S3Config) Enabled() bool {
	return strings.TrimSpace(c.Bucket) != "" &&
		strings.TrimSpace(c.Region) != "" &&
		strings.TrimSpace(c.AccessKeyID) != "" &&
		strings.TrimSpace(c.SecretAccessKey) != ""
}

// LoadS3Config loads S3 settings from env vars and optional AWS CSV in ../env or env.
func LoadS3Config() S3Config {
	disabled := strings.TrimSpace(os.Getenv("DISABLE_S3"))
	if disabled == "1" || strings.EqualFold(disabled, "true") {
		return S3Config{}
	}

	bucket := strings.TrimSpace(os.Getenv("S3_BUCKET"))
	if bucket == "" {
		return S3Config{}
	}
	region := strings.TrimSpace(os.Getenv("AWS_REGION"))
	if region == "" {
		region = strings.TrimSpace(os.Getenv("AWS_DEFAULT_REGION"))
	}
	if region == "" {
		region = defaultS3Region
	}

	keyID := strings.TrimSpace(os.Getenv("AWS_ACCESS_KEY_ID"))
	secret := strings.TrimSpace(os.Getenv("AWS_SECRET_ACCESS_KEY"))
	if keyID != "" && secret != "" {
		return S3Config{
			Bucket:          bucket,
			Region:          region,
			AccessKeyID:     keyID,
			SecretAccessKey: secret,
		}
	}

	for _, pattern := range []string{
		filepath.Join("..", "env", "AWS*.csv"),
		filepath.Join("env", "AWS*.csv"),
	} {
		matches, err := filepath.Glob(pattern)
		if err != nil {
			continue
		}
		for _, path := range matches {
			f, err := os.Open(path)
			if err != nil {
				continue
			}
			rows, err := csv.NewReader(f).ReadAll()
			_ = f.Close()
			if err != nil || len(rows) < 2 {
				continue
			}
			var csvKey, csvSecret string
			for i, col := range rows[0] {
				if i >= len(rows[1]) {
					break
				}
				cleanCol := strings.ToLower(strings.TrimSpace(strings.TrimPrefix(col, "\ufeff")))
				switch cleanCol {
				case "access key id":
					csvKey = strings.TrimSpace(rows[1][i])
				case "secret access key":
					csvSecret = strings.TrimSpace(rows[1][i])
				}
			}
			if csvKey != "" && csvSecret != "" {
				return S3Config{
					Bucket:          bucket,
					Region:          region,
					AccessKeyID:     csvKey,
					SecretAccessKey: csvSecret,
				}
			}
		}
	}

	return S3Config{}
}

// S3ObjectInfo describes an uploaded or listed object in S3.
type S3ObjectInfo struct {
	Key         string `json:"key"`
	Bucket      string `json:"bucket"`
	Category    string `json:"category"`
	Folder      string `json:"folder"`
	URL         string `json:"url"`
	ContentType string `json:"contentType,omitempty"`
	Size        int64  `json:"size"`
	UploadedAt  string `json:"uploadedAt,omitempty"`
}

// S3Backend wraps an AWS S3 client for folder-organized media storage.
type S3Backend struct {
	client *s3.Client
	bucket string
	region string
}

// NewS3Backend initializes an S3Backend from cfg.
func NewS3Backend(ctx context.Context, cfg S3Config) (*S3Backend, error) {
	if !cfg.Enabled() {
		return nil, errors.New("s3 config is incomplete")
	}
	opts := []func(*config.LoadOptions) error{
		config.WithRegion(cfg.Region),
		config.WithCredentialsProvider(
			credentials.NewStaticCredentialsProvider(cfg.AccessKeyID, cfg.SecretAccessKey, ""),
		),
	}
	if pemData := loadCustomCABundlePEM(); len(pemData) > 0 {
		opts = append(opts, config.WithCustomCABundle(bytes.NewReader(pemData)))
	}
	awsCfg, err := config.LoadDefaultConfig(ctx, opts...)
	if err != nil {
		return nil, fmt.Errorf("load aws s3 config: %w", err)
	}
	return &S3Backend{
		client: s3.NewFromConfig(awsCfg),
		bucket: cfg.Bucket,
		region: cfg.Region,
	}, nil
}

// Bucket returns the configured S3 bucket name.
func (b *S3Backend) Bucket() string {
	if b == nil {
		return ""
	}
	return b.bucket
}

func sanitizeMediaSegment(raw, fallback string) string {
	base := filepath.Base(strings.TrimSpace(raw))
	if base == "" || base == "." || base == "/" || base == "\\" {
		base = fallback
	}
	var out strings.Builder
	for _, r := range base {
		switch {
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9', r == '.', r == '-', r == '_':
			out.WriteRune(r)
		default:
			out.WriteByte('_')
		}
	}
	cleaned := strings.Trim(out.String(), "._")
	if cleaned == "" {
		return fallback
	}
	return cleaned
}

// IsAllowedMediaKey reports whether an S3 key resides in one of the 4 allowed media folders.
func IsAllowedMediaKey(key string) bool {
	if strings.Contains(key, "..") {
		return false
	}
	for _, folder := range MediaFolders {
		if strings.HasPrefix(key, folder+"/") && len(key) > len(folder)+1 {
			return true
		}
	}
	return false
}

// Upload stores a file in S3 under <folder>/<ownerID>/<timestamp>-<filename>.
func (b *S3Backend) Upload(ctx context.Context, category, ownerID, filename, contentType string, body io.Reader, size int64) (S3ObjectInfo, error) {
	folder, ok := MediaFolders[strings.ToLower(strings.TrimSpace(category))]
	if !ok {
		return S3ObjectInfo{}, fmt.Errorf("unsupported media category: %s", category)
	}
	safeOwner := sanitizeMediaSegment(ownerID, "public")
	safeName := sanitizeMediaSegment(filename, "upload.bin")
	now := time.Now().UTC()
	key := fmt.Sprintf("%s/%s/%d-%s", folder, safeOwner, now.UnixMilli(), safeName)

	ct := strings.TrimSpace(contentType)
	if ct == "" {
		ct = "application/octet-stream"
	}

	input := &s3.PutObjectInput{
		Bucket:      aws.String(b.bucket),
		Key:         aws.String(key),
		Body:        body,
		ContentType: aws.String(ct),
	}
	if size >= 0 {
		input.ContentLength = aws.Int64(size)
	}

	if _, err := b.client.PutObject(ctx, input); err != nil {
		return S3ObjectInfo{}, err
	}

	return S3ObjectInfo{
		Key:         key,
		Bucket:      b.bucket,
		Category:    category,
		Folder:      folder,
		URL:         "/api/media/file?key=" + url.QueryEscape(key),
		ContentType: ct,
		Size:        size,
		UploadedAt:  now.Format(time.RFC3339),
	}, nil
}

// Download fetches an object stream and content type from S3.
func (b *S3Backend) Download(ctx context.Context, key string) (io.ReadCloser, string, int64, error) {
	if !IsAllowedMediaKey(key) {
		return nil, "", 0, errors.New("invalid media key")
	}
	out, err := b.client.GetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(b.bucket),
		Key:    aws.String(key),
	})
	if err != nil {
		return nil, "", 0, err
	}
	ct := "application/octet-stream"
	if out.ContentType != nil && strings.TrimSpace(*out.ContentType) != "" {
		ct = *out.ContentType
	}
	var length int64
	if out.ContentLength != nil {
		length = *out.ContentLength
	}
	return out.Body, ct, length, nil
}

// ListByCategory lists stored objects under <folder>/<ownerID>/ (or <folder>/ if ownerID is empty).
func (b *S3Backend) ListByCategory(ctx context.Context, category, ownerID string) ([]S3ObjectInfo, error) {
	folder, ok := MediaFolders[strings.ToLower(strings.TrimSpace(category))]
	if !ok {
		return nil, fmt.Errorf("unsupported media category: %s", category)
	}
	prefix := folder + "/"
	if strings.TrimSpace(ownerID) != "" {
		prefix += sanitizeMediaSegment(ownerID, "public") + "/"
	}
	out, err := b.client.ListObjectsV2(ctx, &s3.ListObjectsV2Input{
		Bucket: aws.String(b.bucket),
		Prefix: aws.String(prefix),
	})
	if err != nil {
		return nil, err
	}
	items := make([]S3ObjectInfo, 0, len(out.Contents))
	for _, obj := range out.Contents {
		if obj.Key == nil || strings.HasSuffix(*obj.Key, "/") {
			continue
		}
		var sz int64
		if obj.Size != nil {
			sz = *obj.Size
		}
		var ts string
		if obj.LastModified != nil {
			ts = obj.LastModified.UTC().Format(time.RFC3339)
		}
		items = append(items, S3ObjectInfo{
			Key:        *obj.Key,
			Bucket:     b.bucket,
			Category:   category,
			Folder:     folder,
			URL:        "/api/media/file?key=" + url.QueryEscape(*obj.Key),
			Size:       sz,
			UploadedAt: ts,
		})
	}
	return items, nil
}
