package profile

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"hash/fnv"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"log"
	"math"
	"net/http"
	"net/url"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode"

	"defineai-backend/internal/models"
)

const (
	MaxLogoBytes   = 2 << 20
	MaxResumeBytes = 10 << 20
)

var (
	ErrInvalid    = errors.New("invalid profile details")
	ErrForbidden  = errors.New("file type does not belong to this role")
	ErrTooLarge   = errors.New("file exceeds size limit")
	ErrFileType   = errors.New("unsupported file format")
	ErrNotFound   = errors.New("file not found")
	ErrIncomplete = errors.New("upload the required profile file before completing setup")
)

type Service struct {
	repo  Repository
	blobs BlobStore
	locks [64]sync.Mutex // bounded striped locks: one account never races its own file replacement
}

func NewService(repo Repository, blobs BlobStore) *Service { return &Service{repo: repo, blobs: blobs} }

func (s *Service) lock(u models.User) func() {
	h := fnv.New32a()
	_, _ = h.Write([]byte(u.ID + ":" + u.Role))
	mutex := &s.locks[h.Sum32()%uint32(len(s.locks))]
	mutex.Lock()
	return mutex.Unlock
}

func (s *Service) cleanup(key string) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := s.blobs.Delete(ctx, key); err != nil {
		log.Print("profile file cleanup failed; check private storage for orphaned files")
	}
}

func (s *Service) get(ctx context.Context, u models.User) (models.AccountProfile, error) {
	p, err := s.repo.Get(ctx, u.ID, u.Role)
	if err != nil {
		return p, err
	}
	if p.Role == "" {
		p.Role = u.Role
	}
	if p.Role != u.Role {
		return models.AccountProfile{}, ErrForbidden
	}
	if p.Role == "candidate" && p.Candidate == nil {
		p.Candidate = &models.CandidateDetails{
			Grade10: models.AcademicResult{Unit: "percentage"}, Grade12: models.AcademicResult{Unit: "percentage"},
			Graduation: models.AcademicResult{Unit: "cgpa10"}, Semesters: []models.SemesterResult{},
		}
	}
	return p, nil
}

func (s *Service) Get(ctx context.Context, u models.User) (models.AccountProfile, error) {
	unlock := s.lock(u)
	defer unlock()
	p, err := s.get(ctx, u)
	return p.Public(), err
}

func normalizeResult(m *models.AcademicResult) bool {
	if m.Unit == "" {
		m.Unit = "percentage"
	}
	max := float64(100)
	switch m.Unit {
	case "percentage":
	case "cgpa10":
		max = 10
	case "cgpa4":
		max = 4
	default:
		return false
	}
	return m.Value == nil || (!math.IsNaN(*m.Value) && !math.IsInf(*m.Value, 0) && *m.Value >= 0 && *m.Value <= max)
}

func validateDegree(d *models.DegreeRecord) bool {
	if len(d.ID) > 80 || len(d.Institution) > 160 || len(d.Name) > 120 || !normalizeResult(&d.Overall) {
		return false
	}
	if d.Status != "not_started" && d.Status != "pursuing" && d.Status != "completed" {
		return false
	}
	if d.TotalSemesters < 1 || d.TotalSemesters > 12 || d.CompletedSemesters < 0 || d.CompletedSemesters > d.TotalSemesters || len(d.Semesters) > 12 {
		return false
	}
	if d.Status == "completed" && d.CompletedSemesters != d.TotalSemesters {
		return false
	}
	seen := map[int]bool{}
	for i := range d.Semesters {
		row := &d.Semesters[i]
		if row.Semester < 1 || row.Semester > d.TotalSemesters || seen[row.Semester] || !normalizeResult(&row.AcademicResult) {
			return false
		}
		seen[row.Semester] = true
	}
	return true
}
func validateDetails(d *models.CandidateDetails) error {
	if d == nil || !validateCareer(&d.CareerProfile) || !validateProfileLinks(d.Links, d.CustomLinks) {
		return ErrInvalid
	}
	if d.UndergraduateStatus != "" && !validateDegree(&models.DegreeRecord{ID: "ug", Institution: d.College, Name: d.Degree, Status: d.UndergraduateStatus, TotalSemesters: d.UndergraduateTotalSemesters, CompletedSemesters: d.UndergraduateCompletedSemesters, Overall: d.Graduation, Semesters: d.Semesters}) {
		return ErrInvalid
	}
	if d.Postgraduate != nil && !validateDegree(d.Postgraduate) {
		return ErrInvalid
	}
	if len(d.AdditionalDegrees) > 8 {
		return ErrInvalid
	}
	degreeIDs := map[string]bool{}
	for i := range d.AdditionalDegrees {
		degree := &d.AdditionalDegrees[i]
		if degree.ID == "" || degreeIDs[degree.ID] || !validateDegree(degree) {
			return ErrInvalid
		}
		degreeIDs[degree.ID] = true
	}

	for _, v := range []*string{&d.School, &d.HigherSecondarySchool, &d.College, &d.Degree, &d.Address} {
		*v = strings.TrimSpace(*v)
		if len(*v) > 600 {
			return ErrInvalid
		}
	}
	if len(d.Address) > 600 || len(d.School) > 160 || len(d.HigherSecondarySchool) > 160 || len(d.College) > 160 || len(d.Degree) > 120 {
		return ErrInvalid
	}
	if d.DateOfBirth != "" {
		dob, err := time.Parse("2006-01-02", d.DateOfBirth)
		if err != nil || dob.After(time.Now()) || dob.Year() < 1900 {
			return ErrInvalid
		}
	}
	if !normalizeResult(&d.Grade10) || !normalizeResult(&d.Grade12) || !normalizeResult(&d.Graduation) || len(d.Semesters) > 12 {
		return ErrInvalid
	}
	seen := map[int]bool{}
	for i := range d.Semesters {
		row := &d.Semesters[i]
		if row.Semester < 1 || row.Semester > 12 || seen[row.Semester] || !normalizeResult(&row.AcademicResult) {
			return ErrInvalid
		}
		seen[row.Semester] = true
	}
	sort.Slice(d.Semesters, func(i, j int) bool { return d.Semesters[i].Semester < d.Semesters[j].Semester })
	if d.Semesters == nil {
		d.Semesters = []models.SemesterResult{}
	}
	return nil
}

// Update preserves file metadata; clients cannot inject file keys or another user's identity.
func (s *Service) Update(ctx context.Context, u models.User, details *models.CandidateDetails, complete bool, company ...*models.CompanyDetails) (models.AccountProfile, error) {
	unlock := s.lock(u)
	defer unlock()
	p, err := s.get(ctx, u)
	if err != nil {
		return p, err
	}
	if u.Role == "candidate" {
		if len(company) > 0 && company[0] != nil {
			return p, ErrForbidden
		}
		if details != nil {
			if err := validateDetails(details); err != nil {
				return p, err
			}
			p.Candidate = details
		}
	} else if u.Role != "recruiter" || details != nil {
		return p, ErrForbidden
	} else if len(company) > 0 && company[0] != nil {
		c := company[0]
		if len(c.Industry) > 120 || len(c.Location) > 160 || len(c.Address) > 600 || len(c.Website) > 240 || len(c.Size) > 32 || len(c.Description) > 1200 {
			return p, ErrInvalid
		}
		if c.Website != "" {
			uri, e := url.Parse(c.Website)
			if e != nil || uri.Host == "" || uri.User != nil || (uri.Scheme != "https" && uri.Scheme != "http") {
				return p, ErrInvalid
			}
		}
		if !validateProfileLinks(c.Links, c.CustomLinks) {
			return p, ErrInvalid
		}
		p.Company = c
	}
	if complete && ((u.Role == "candidate" && p.Resume == nil) || (u.Role == "recruiter" && p.Logo == nil)) {
		return p, ErrIncomplete
	}
	if complete {
		p.Completed = true
	}
	p.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	if err = s.repo.Save(ctx, u.ID, u.Role, p); err != nil {
		return models.AccountProfile{}, err
	}
	return p.Public(), nil
}

func fileSlot(p *models.AccountProfile, kind string) (**models.ProfileFile, int64, error) {
	if kind == "cover" && (p.Role == "candidate" || p.Role == "recruiter") {
		return &p.Cover, MaxLogoBytes, nil
	}
	if p.Role == "candidate" && kind == "photo" {
		return &p.Photo, MaxLogoBytes, nil
	}
	if p.Role == "candidate" && kind == "resume" {
		return &p.Resume, MaxResumeBytes, nil
	}
	if p.Role == "candidate" && kind == "resume_json" {
		return &p.ResumeJSONFile, MaxLogoBytes, nil
	}
	if p.Role == "recruiter" && kind == "logo" {
		return &p.Logo, MaxLogoBytes, nil
	}
	return nil, 0, ErrForbidden
}

func scopedObjectKey(userID, kind, mime, hexKey string) string {
	ext := ""
	switch mime {
	case "application/pdf":
		ext = ".pdf"
	case "image/png":
		ext = ".png"
	case "image/jpeg":
		ext = ".jpg"
	case "application/json":
		ext = ".json"
	}
	folder := "resumes"
	switch kind {
	case "cover":
		folder = "profile-covers"
	case "photo":
		folder = "candidate-logos"
	case "logo":
		folder = "company-logos"
	case "resume":
		folder = "resumes"
	case "resume_json":
		folder = "resumes-json"
	}
	if safeID.MatchString(userID) {
		return folder + "/" + userID + "/" + hexKey + ext
	}
	return hexKey
}

func cleanFilename(name string, mime string) string {
	name = filepath.Base(strings.ReplaceAll(name, "\\", "/"))
	name = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return -1
		}
		return r
	}, name)
	if name == "." || name == "" || len(name) > 160 {
		if mime == "application/pdf" {
			return "resume.pdf"
		}
		if mime == "image/png" {
			return "logo.png"
		}
		return "logo.jpg"
	}
	return name
}

func (s *Service) Upload(ctx context.Context, u models.User, kind, name string, src io.Reader) (models.AccountProfile, error) {
	if kind == "resume_json" {
		return models.AccountProfile{}, ErrFileType
	}
	unlock := s.lock(u)
	defer unlock()
	p, err := s.get(ctx, u)
	if err != nil {
		return p, err
	}
	slot, limit, err := fileSlot(&p, kind)
	if err != nil {
		return p, err
	}
	data, err := io.ReadAll(io.LimitReader(src, limit+1))
	if err != nil {
		return p, err
	}
	if int64(len(data)) > limit {
		return p, ErrTooLarge
	}
	mime := http.DetectContentType(data)
	if kind == "resume" {
		if mime != "application/pdf" || !bytes.HasPrefix(data, []byte("%PDF-")) {
			return p, ErrFileType
		}
	} else {
		if mime != "image/png" && mime != "image/jpeg" {
			return p, ErrFileType
		}
		cfg, _, e := image.DecodeConfig(bytes.NewReader(data))
		if e != nil || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > 4096 || cfg.Height > 4096 {
			return p, ErrFileType
		}
	}
	keyBytes := make([]byte, 16)
	if _, err = rand.Read(keyBytes); err != nil {
		return p, err
	}
	key := scopedObjectKey(u.ID, kind, mime, hex.EncodeToString(keyBytes))
	if err = s.blobs.Put(ctx, key, bytes.NewReader(data)); err != nil {
		return p, err
	}
	old := *slot
 var obsolete *models.ProfileFile
 if kind=="resume"&&old!=nil&&p.ResumeJSON!=nil&&p.ResumeJSON.ExtractedFromUpload{
  obsolete=p.ResumeJSONFile
  p.ResumeJSON,p.ResumeJSONFile=nil,nil
 }
 now := time.Now().UTC().Format(time.RFC3339)
	*slot = &models.ProfileFile{Key: key, Name: cleanFilename(name, mime), ContentType: mime, Size: int64(len(data)), UpdatedAt: now}
	p.UpdatedAt = now
	if err = s.repo.Save(ctx, u.ID, u.Role, p); err != nil {
		s.cleanup(key)
		return models.AccountProfile{}, err
	}
	if obsolete!=nil{s.cleanup(obsolete.Key)}
 if old!=nil{s.cleanup(old.Key)}
 return p.Public(),nil
}

func (s *Service) Open(ctx context.Context, u models.User, kind string) (models.ProfileFile, io.ReadSeekCloser, error) {
	return s.openFile(ctx,u,kind,false)
}

// OpenShared reads only photo, cover and résumé when the candidate explicitly permits
// sharing documents. The caller must separately validate the application owner.
func (s *Service) OpenShared(ctx context.Context, u models.User, kind string) (models.ProfileFile, io.ReadSeekCloser, error) {
	if u.Role!="candidate" || (kind!="photo" && kind!="resume" && kind!="cover") {return models.ProfileFile{},nil,ErrNotFound}
	return s.openFile(ctx,u,kind,true)
}

func (s *Service) openFile(ctx context.Context, u models.User, kind string, shared bool) (models.ProfileFile, io.ReadSeekCloser, error) {
	unlock := s.lock(u)
	defer unlock()
	p, err := s.get(ctx, u)
	if err != nil {
		return models.ProfileFile{}, nil, err
	}
	if shared && (p.Candidate==nil || !p.Candidate.ShareCareerProfile || !p.Candidate.ShareDocuments) {return models.ProfileFile{},nil,ErrNotFound}
	slot, _, err := fileSlot(&p, kind)
	if err != nil {
		return models.ProfileFile{}, nil, err
	}
	if *slot == nil {
		return models.ProfileFile{}, nil, ErrNotFound
	}
	f, err := s.blobs.Open(ctx, (*slot).Key)
	if err != nil {
		return models.ProfileFile{}, nil, err
	}
	return **slot, f, nil
}

func (s *Service) Delete(ctx context.Context, u models.User, kind string) (models.AccountProfile, error) {
	unlock := s.lock(u)
	defer unlock()
	p, err := s.get(ctx, u)
	if err != nil {
		return p, err
	}
	slot, _, err := fileSlot(&p, kind)
	if err != nil {
		return p, err
	}
	old := *slot
 var obsolete *models.ProfileFile
 if kind=="resume"&&p.ResumeJSON!=nil&&p.ResumeJSON.ExtractedFromUpload{
  obsolete=p.ResumeJSONFile
  p.ResumeJSON,p.ResumeJSONFile=nil,nil
 }
 *slot = nil
	if kind == "resume_json" {
		p.ResumeJSON = nil
	} else if kind != "photo" && kind != "cover" {
		p.Completed = false
	}
	p.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	if err = s.repo.Save(ctx, u.ID, u.Role, p); err != nil {
		return models.AccountProfile{}, err
	}
	if old != nil {
		s.cleanup(old.Key)
	}
	if obsolete!=nil{s.cleanup(obsolete.Key)}
 return p.Public(),nil
}

// DownloadURL signs only the object identified by authenticated profile ownership;
// neither a raw object key nor an arbitrary bucket can be supplied by the caller.
func (s *Service) DownloadURL(ctx context.Context, u models.User, kind string) (string, error) {
	unlock := s.lock(u)
	defer unlock()
	p, err := s.get(ctx, u)
	if err != nil {
		return "", err
	}
	slot, _, err := fileSlot(&p, kind)
	if err != nil {
		return "", err
	}
	if *slot == nil {
		return "", ErrNotFound
	}
	signer, ok := s.blobs.(interface {
		PresignDownload(context.Context, string, string, string, string) (string, error)
	})
	if !ok {
		return "", ErrStorageUnavailable
	}
	mode := "attachment"
	if kind == "logo" || kind == "photo" || kind == "cover" {
		mode = "inline"
	}
	meta := *slot
	return signer.PresignDownload(ctx, meta.Key, meta.Name, meta.ContentType, mode)
}

// SaveResumeJSON persists structured candidate resume JSON in profile metadata
// and mirrors the JSON document into S3 resumes-json/<userId>/<key>.json when available.
func (s *Service) SaveResumeJSON(ctx context.Context, u models.User, doc models.ResumeDocument) (models.AccountProfile, error) {
 return s.saveResumeJSON(ctx,u,doc,"")
}

// Avoid overwriting an existing candidate document or attaching a result to a replaced upload.
func (s *Service) CacheExtractedResume(ctx context.Context,u models.User,key string,doc models.ResumeDocument)(models.AccountProfile,error){
 if key==""{return models.AccountProfile{},ErrInvalid}
 return s.saveResumeJSON(ctx,u,doc,key)
}

func (s *Service) saveResumeJSON(ctx context.Context,u models.User,doc models.ResumeDocument,sourceKey string)(models.AccountProfile,error){
	if u.Role != "candidate" {
		return models.AccountProfile{}, ErrForbidden
	}
	unlock := s.lock(u)
	defer unlock()
	p, err := s.get(ctx, u)
	if err != nil {
		return p, err
	}
	now := time.Now().UTC().Format(time.RFC3339)
	if sourceKey!="" {
  if p.Resume==nil||p.Resume.Key!=sourceKey{return models.AccountProfile{},ErrNotFound}
  if p.ResumeJSON!=nil{return p.Public(),nil}
 }
 doc.ExtractedFromUpload=sourceKey!=""
 doc.UpdatedAt = now
	rawBytes, err := json.MarshalIndent(doc, "", "  ")
	if err != nil {
		return p, ErrInvalid
	}
	if len(rawBytes) > 256*1024 {
		return p, ErrTooLarge
	}
	var newKey string
	old := p.ResumeJSONFile
	if _, isUnavailable := s.blobs.(UnavailableBlobs); !isUnavailable {
		keyBytes := make([]byte, 16)
		if _, err = rand.Read(keyBytes); err != nil {
			return p, err
		}
		newKey = scopedObjectKey(u.ID, "resume_json", "application/json", hex.EncodeToString(keyBytes))
		if err = s.blobs.Put(ctx, newKey, bytes.NewReader(rawBytes)); err != nil {
			return p, err
		}
		p.ResumeJSONFile = &models.ProfileFile{
			Key:         newKey,
			Name:        "resume.json",
			ContentType: "application/json",
			Size:        int64(len(rawBytes)),
			UpdatedAt:   now,
		}
	}
	p.ResumeJSON = &doc
	p.UpdatedAt = now
	if err = s.repo.Save(ctx, u.ID, u.Role, p); err != nil {
		if newKey != "" {
			s.cleanup(newKey)
		}
		return models.AccountProfile{}, err
	}
	if old != nil && newKey != "" {
		s.cleanup(old.Key)
	}
	return p.Public(), nil
}

func validateCareer(c *models.CareerProfile) bool {
	if len(c.Experience) > 20 || len(c.Certifications) > 20 || len(c.CustomSections)>12 {
		return false
	}
	bounded := func(value *string, limit int, required bool) bool {
		*value = strings.TrimSpace(*value)
		return len(*value) <= limit && (!required || *value != "")
	}
	if !bounded(&c.Headline, 160, false) || !bounded(&c.About, 1600, false) || !bounded(&c.Location, 120, false) {
		return false
	}
	icons:=map[string]bool{"file":true,"briefcase":true,"award":true,"book":true,"code":true,"heart":true,"star":true,"globe":true,"graduation":true}
 sectionIDs:=map[string]bool{}
 for i:=range c.CustomSections {
  v:=&c.CustomSections[i]
  if !safeID.MatchString(v.ID)||sectionIDs[v.ID]||!bounded(&v.Title,80,true)||!icons[v.Icon]||len(v.Entries)>12{return false}
  sectionIDs[v.ID]=true
  if v.Entries==nil {v.Entries=[]models.CustomProfileEntry{}}
  ids:=map[string]bool{}
  for j:=range v.Entries {e:=&v.Entries[j];if !safeID.MatchString(e.ID)||ids[e.ID]||!bounded(&e.Title,120,true)||!bounded(&e.Description,1000,false){return false};ids[e.ID]=true}
 }
 date := func(value string) bool {
		t, err := time.Parse("2006-01", value)
		return err == nil && t.Year() >= 1900 && t.Year() <= 2100
	}
	identifiers := make(map[string]bool)
	for i := range c.Experience {
		v := &c.Experience[i]
		if !safeID.MatchString(v.ID) || identifiers[v.ID] || !bounded(&v.Title, 120, true) ||
			!bounded(&v.Company, 120, true) || !bounded(&v.Description, 1000, false) ||
			!date(v.StartMonth) || (v.EndMonth != "" && (!date(v.EndMonth) || v.EndMonth < v.StartMonth)) {
			return false
		}
		identifiers[v.ID] = true
	}
	clear(identifiers)
	for i := range c.Certifications {
		v := &c.Certifications[i]
		if !safeID.MatchString(v.ID) || identifiers[v.ID] || !bounded(&v.Name, 140, true) ||
			!bounded(&v.Issuer, 120, true) || (v.IssuedMonth != "" && !date(v.IssuedMonth)) ||
			!bounded(&v.URL, 300, false) {
			return false
		}
		if v.URL != "" {
			parsed, err := url.Parse(v.URL)
			if err != nil || parsed.Host == "" || parsed.User != nil || (parsed.Scheme != "https" && parsed.Scheme != "http") {
				return false
			}
		}
		identifiers[v.ID] = true
	}
	return true
}

// SaveScreeningResume preserves the submitted PDF independently of profile edits.
func (s *Service) SaveScreeningResume(ctx context.Context, userID string, data []byte) (string, error) {
	var id [16]byte
	if _, err := rand.Read(id[:]); err != nil {
		return "", err
	}
	key := scopedObjectKey(userID, "resume", "application/pdf", hex.EncodeToString(id[:]))
	return key, s.blobs.Put(ctx, key, bytes.NewReader(data))
}

func (s *Service) OpenScreeningResume(ctx context.Context, key string) (io.ReadSeekCloser, error) {
	return s.blobs.Open(ctx, key)
}

func (s *Service) RemoveScreeningResume(key string) {
	s.cleanup(key)
}
