package httpapi

import (
	"fmt"
	"io"
	"net/http"
	"strings"

	"defineai-backend/internal/store"
)

const maxMediaUploadBytes = 25 << 20 // 25 MiB

func (s *Server) handleMediaUpload(w http.ResponseWriter, r *http.Request) {
	if s.s3 == nil {
		writeError(w, http.StatusServiceUnavailable, "s3_unconfigured", "AWS S3 media storage is not configured on the server.")
		return
	}

	if err := r.ParseMultipartForm(maxMediaUploadBytes); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_multipart", "Request must be multipart/form-data within 25 MiB.")
		return
	}

	category := strings.ToLower(strings.TrimSpace(r.FormValue("category")))
	if _, ok := store.MediaFolders[category]; !ok {
		writeError(w, http.StatusBadRequest, "invalid_category", "Category must be one of: company-logo, candidate-logo, resume, interview-recording.")
		return
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "missing_file", "A 'file' field is required.")
		return
	}
	defer file.Close()

	ownerID := "public"
	if authCtx := s.resolveAuth(r); authCtx.user != nil && authCtx.user.ID != "" {
		ownerID = authCtx.user.ID
	} else if customOwner := strings.TrimSpace(r.FormValue("ownerId")); customOwner != "" {
		ownerID = customOwner
	}

	ct := strings.TrimSpace(header.Header.Get("Content-Type"))
	info, err := s.s3.Upload(r.Context(), category, ownerID, header.Filename, ct, file, header.Size)
	if err != nil {
		writeError(w, http.StatusBadGateway, "s3_upload_failed", fmt.Sprintf("Failed to upload file to S3: %v", err))
		return
	}

	writeJSON(w, http.StatusCreated, info)
}

func (s *Server) handleMediaFile(w http.ResponseWriter, r *http.Request) {
	if s.s3 == nil {
		writeError(w, http.StatusServiceUnavailable, "s3_unconfigured", "AWS S3 media storage is not configured on the server.")
		return
	}

	key := strings.TrimSpace(r.URL.Query().Get("key"))
	if !store.IsAllowedMediaKey(key) {
		writeError(w, http.StatusBadRequest, "invalid_key", "Invalid or disallowed S3 media key.")
		return
	}

	body, ct, length, err := s.s3.Download(r.Context(), key)
	if err != nil {
		writeError(w, http.StatusNotFound, "media_not_found", "Requested media object was not found.")
		return
	}
	defer body.Close()

	w.Header().Set("Content-Type", ct)
	w.Header().Set("Cache-Control", "public, max-age=3600")
	if length > 0 {
		w.Header().Set("Content-Length", fmt.Sprintf("%d", length))
	}
	w.WriteHeader(http.StatusOK)
	_, _ = io.Copy(w, body)
}

func (s *Server) handleMediaList(w http.ResponseWriter, r *http.Request) {
	if s.s3 == nil {
		writeError(w, http.StatusServiceUnavailable, "s3_unconfigured", "AWS S3 media storage is not configured on the server.")
		return
	}

	category := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("category")))
	if _, ok := store.MediaFolders[category]; !ok {
		writeError(w, http.StatusBadRequest, "invalid_category", "Category must be one of: company-logo, candidate-logo, resume, interview-recording.")
		return
	}

	ownerID := strings.TrimSpace(r.URL.Query().Get("ownerId"))
	if ownerID == "" {
		if authCtx := s.resolveAuth(r); authCtx.user != nil {
			ownerID = authCtx.user.ID
		}
	}

	items, err := s.s3.ListByCategory(r.Context(), category, ownerID)
	if err != nil {
		writeError(w, http.StatusBadGateway, "s3_list_failed", "Failed to list media objects from S3.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"bucket":   s.s3.Bucket(),
		"category": category,
		"items":    items,
	})
}
