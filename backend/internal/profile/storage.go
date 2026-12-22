package profile

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"regexp"

	"defineai-backend/internal/models"
)

var safeID = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,100}$`)
var safeKey = regexp.MustCompile(`^([a-f0-9]{32}|(candidate-logos|company-logos|resumes|resumes-json|profile-covers|job-images)/[a-zA-Z0-9_-]{1,100}/[a-f0-9]{32}(\.[a-z0-9]{2,5})?)$`)

// Repository keeps profile metadata separate from the existing global snapshot.
type Repository interface {
	Get(context.Context, string, string) (models.AccountProfile, error)
	Save(context.Context, string, string, models.AccountProfile) error
}

// BlobStore abstracts private bytes; production uses S3. DiskBlobs is retained
// solely for existing unit tests and explicit migration of legacy data.
type BlobStore interface {
	Put(context.Context, string, io.Reader) error
	Open(context.Context, string) (io.ReadSeekCloser, error)
	Delete(context.Context, string) error
}

type DiskRepository struct{ root string }
type DiskBlobs struct{ root string }

func NewDiskRepository(root string) (*DiskRepository, error) {
	if err := os.MkdirAll(root, 0o700); err != nil {
		return nil, err
	}
	return &DiskRepository{root: root}, nil
}

func NewDiskBlobs(root string) (*DiskBlobs, error) {
	if err := os.MkdirAll(root, 0o700); err != nil {
		return nil, err
	}
	return &DiskBlobs{root: root}, nil
}

func (r *DiskRepository) path(userID, role string) (string, error) {
	if !safeID.MatchString(userID) || (role != "candidate" && role != "recruiter") {
		return "", errors.New("invalid profile identity")
	}
	return filepath.Join(r.root, userID+"-"+role+".json"), nil
}

func (r *DiskRepository) Get(ctx context.Context, userID, role string) (models.AccountProfile, error) {
	if err := ctx.Err(); err != nil {
		return models.AccountProfile{}, err
	}
	path, err := r.path(userID, role)
	if err != nil {
		return models.AccountProfile{}, err
	}
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return models.AccountProfile{}, nil
	}
	if err != nil {
		return models.AccountProfile{}, err
	}
	var result models.AccountProfile
	err = json.Unmarshal(data, &result)
	return result, err
}

func (r *DiskRepository) Save(ctx context.Context, userID, role string, p models.AccountProfile) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	path, err := r.path(userID, role)
	if err != nil {
		return err
	}
	file, err := os.CreateTemp(r.root, ".profile-")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	defer file.Close()
	if err := json.NewEncoder(file).Encode(p); err != nil {
		return err
	}
	if err := file.Sync(); err != nil {
		return err
	}
	if err := file.Close(); err != nil {
		return err
	}
	return os.Rename(file.Name(), path)
}

func (b *DiskBlobs) path(key string) (string, error) {
	if !safeKey.MatchString(key) {
		return "", errors.New("invalid blob key")
	}
	full := filepath.Join(b.root, filepath.FromSlash(key))
	if err := os.MkdirAll(filepath.Dir(full), 0o700); err != nil {
		return "", err
	}
	return full, nil
}

func (b *DiskBlobs) Put(ctx context.Context, key string, src io.Reader) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	path, err := b.path(key)
	if err != nil {
		return err
	}
	file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		return err
	}
	success := false
	defer func() {
		_ = file.Close()
		if !success {
			_ = os.Remove(path)
		}
	}()
	if _, err = io.Copy(file, src); err != nil {
		return err
	}
	if err = file.Sync(); err != nil {
		return err
	}
	if err = file.Close(); err != nil {
		return err
	}
	success = true
	return nil
}

func (b *DiskBlobs) Open(ctx context.Context, key string) (io.ReadSeekCloser, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	path, err := b.path(key)
	if err != nil {
		return nil, err
	}
	return os.Open(path)
}

func (b *DiskBlobs) Delete(ctx context.Context, key string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	path, err := b.path(key)
	if err != nil {
		return err
	}
	err = os.Remove(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	return err
}
