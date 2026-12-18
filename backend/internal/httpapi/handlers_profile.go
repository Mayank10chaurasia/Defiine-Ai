package httpapi

import (
	"errors"
	"mime"
	"net/http"
	"time"

	"defineai-backend/internal/models"
	"defineai-backend/internal/profile"
	"defineai-backend/internal/store"
)

func (s *Server) profileUser(w http.ResponseWriter, r *http.Request) (*models.User, bool) {
	u, _, ok := s.requireAuth(w, r)
	if !ok {
		return nil, false
	}
	if s.profiles == nil {
		writeError(w, http.StatusServiceUnavailable, "profile_unavailable", "Profile storage is not configured.")
		return nil, false
	}
	w.Header().Set("Cache-Control", "no-store")
	return u, true
}

func profileError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, profile.ErrStorageUnavailable):
		writeError(w, http.StatusServiceUnavailable, "storage_unavailable", "Private S3 storage is not configured. Contact your administrator.")
	case errors.Is(err, profile.ErrForbidden):
		writeError(w, http.StatusForbidden, "forbidden", "This file is not available for your account role.")
	case errors.Is(err, profile.ErrTooLarge):
		writeError(w, http.StatusRequestEntityTooLarge, "file_too_large", "The file exceeds the allowed size.")
	case errors.Is(err, profile.ErrFileType):
		writeError(w, http.StatusUnsupportedMediaType, "invalid_file_type", "Choose a PNG or JPEG image, or a PDF resume.")
	case errors.Is(err, profile.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "No file has been uploaded.")
	case errors.Is(err, profile.ErrIncomplete):
		writeError(w, http.StatusBadRequest, "profile_incomplete", "Upload the required file before completing setup.")
	case errors.Is(err, profile.ErrInvalid):
		writeError(w, http.StatusBadRequest, "invalid_profile", "Check dates, grade scales, semester numbers and field lengths.")
	default:
		writeError(w, http.StatusInternalServerError, "profile_storage_error", "Unable to save or retrieve your profile.")
	}
}

func (s *Server) handleProfile(w http.ResponseWriter, r *http.Request) {
	u, ok := s.profileUser(w, r)
	if !ok {
		return
	}
	p, err := s.profiles.Get(r.Context(), *u)
	if err != nil {
		profileError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"profile": p})
}

func (s *Server) handleUpdateProfile(w http.ResponseWriter, r *http.Request) {
	u, ok := s.profileUser(w, r)
	if !ok {
		return
	}
	var req struct {
		Candidate     *models.CandidateDetails `json:"candidate"`
		Complete      bool                     `json:"complete"`
		Company       *models.CompanyDetails   `json:"company"`
		RecruiterName *string                  `json:"recruiterName"`
		CompanyName   *string                  `json:"companyName"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Invalid profile details.")
		return
	}
	if req.RecruiterName != nil || req.CompanyName != nil {
		if u.Role != "recruiter" || u.VerificationPending || req.Candidate != nil {
			profileError(w, profile.ErrForbidden)
			return
		}
		updated, err := s.store.UpdateRecruiterIdentity(u.ID, req.RecruiterName, req.CompanyName)
		if err != nil {
			if errors.Is(err, store.ErrInvalidRecruiterIdentity) {
				writeError(w, 400, "invalid_recruiter_identity", "Enter a valid recruiter and company name (up to 120 characters).")
			} else {
				profileError(w, err)
			}
			return
		}
		u = &updated
	}
	p, err := s.profiles.Update(r.Context(), *u, req.Candidate, req.Complete, req.Company)
	if err != nil {
		profileError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"profile": p})
}

func (s *Server) handleUploadProfileFile(w http.ResponseWriter, r *http.Request) {
	u, ok := s.profileUser(w, r)
	if !ok {
		return
	}
	kind := r.PathValue("kind")
	if !(kind == "cover" && (u.Role == "candidate" || u.Role == "recruiter")) && (kind != "logo" || u.Role != "recruiter") && ((kind != "resume" && kind != "photo") || u.Role != "candidate") {
		profileError(w, profile.ErrForbidden)
		return
	}
	if err := r.ParseMultipartForm(profile.MaxResumeBytes + (64 << 10)); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			profileError(w, profile.ErrTooLarge)
			return
		}
		writeError(w, http.StatusBadRequest, "invalid_upload", "Send one multipart file in the file field.")
		return
	}
	defer r.MultipartForm.RemoveAll()
	if len(r.MultipartForm.File) != 1 || len(r.MultipartForm.File["file"]) != 1 {
		writeError(w, http.StatusBadRequest, "invalid_upload", "Send exactly one file.")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "missing_file", "Select a file.")
		return
	}
	defer file.Close()
	p, err := s.profiles.Upload(r.Context(), *u, kind, header.Filename, file)
	if err != nil {
		profileError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"profile": p})
}

func (s *Server) handleDownloadProfileFile(w http.ResponseWriter, r *http.Request) {
	u, ok := s.profileUser(w, r)
	if !ok {
		return
	}
	kind := r.PathValue("kind")
	meta, file, err := s.profiles.Open(r.Context(), *u, kind)
	if err != nil {
		profileError(w, err)
		return
	}
	defer file.Close()
	mode := "attachment"
	if kind == "logo" || kind == "photo" || kind == "cover" {
		mode = "inline"
	}
	w.Header().Set("Content-Type", meta.ContentType)
	w.Header().Set("Content-Disposition", mime.FormatMediaType(mode, map[string]string{"filename": meta.Name}))
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; sandbox")
	http.ServeContent(w, r, meta.Name, time.Time{}, file)
}

func (s *Server) handleDeleteProfileFile(w http.ResponseWriter, r *http.Request) {
	u, ok := s.profileUser(w, r)
	if !ok {
		return
	}
	p, err := s.profiles.Delete(r.Context(), *u, r.PathValue("kind"))
	if err != nil {
		profileError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"profile": p})
}

func (s *Server) handleProfileFileURL(w http.ResponseWriter, r *http.Request) {
	u, ok := s.profileUser(w, r)
	if !ok {
		return
	}
	signed, err := s.profiles.DownloadURL(r.Context(), *u, r.PathValue("kind"))
	if err != nil {
		profileError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"url": signed, "expiresIn": int(profile.S3URLLifetime.Seconds())})
}

func (s *Server) handleGetResumeJSON(w http.ResponseWriter, r *http.Request) {
	u, ok := s.profileUser(w, r)
	if !ok {
		return
	}
	if u.Role != "candidate" {
		profileError(w, profile.ErrForbidden)
		return
	}
	p, err := s.profiles.Get(r.Context(), *u)
	if err != nil {
		profileError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"resumeJson": p.ResumeJSON, "resumeJsonFile": p.ResumeJSONFile})
}

func (s *Server) handlePutResumeJSON(w http.ResponseWriter, r *http.Request) {
	u, ok := s.profileUser(w, r)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 256*1024)
	var doc models.ResumeDocument
	if err := decodeJSON(r, &doc); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Invalid resume JSON payload.")
		return
	}
	p, err := s.profiles.SaveResumeJSON(r.Context(), *u, doc)
	if err != nil {
		profileError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"profile": p})
}
