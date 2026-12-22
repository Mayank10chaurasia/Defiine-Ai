package httpapi

import (
	"bytes"
	"defineai-backend/internal/profile"
	"defineai-backend/internal/workbench"
	"errors"
	"io"
	"net/http"
	"path/filepath"
	"strings"
)

func workbenchError(w http.ResponseWriter, err error) {
	if errors.Is(err, workbench.ErrUnavailable) {
		writeError(w, 503, "service_not_configured", "The requested AI service has not been connected.")
		return
	}
	writeError(w, 502, "analysis_unavailable", "The analysis service could not complete the request. Try again later.")
}
func (s *Server) handleWorkbench(w http.ResponseWriter, r *http.Request) {
	u, _, ok := s.requireAuth(w, r)
	if !ok {
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	kind := r.PathValue("kind")
	if kind == "agent" {
		var req workbench.AgentRequest
		if decodeJSON(r, &req) != nil || len(req.Role) > 160 || strings.TrimSpace(req.Role) == "" || len(req.Turns) > 40 {
			writeError(w, 400, "invalid_agent_input", "Provide a role and a valid conversation.")
			return
		}
		for i, t := range req.Turns {
			expected := "agent"
			if i%2 == 1 {
				expected = "user"
			}
			if t.Speaker != expected || strings.TrimSpace(t.Text) == "" || len(t.Text) > 4000 {
				writeError(w, 400, "invalid_agent_input", "Invalid conversation turn.")
				return
			}
		}
		if len(req.Turns)%2 != 0 {
			writeError(w, 400, "invalid_agent_input", "A user response is required.")
			return
		}
		out, err := s.workbench.Agent(r.Context(), req)
		if err != nil {
			workbenchError(w, err)
			return
		}
		writeJSON(w, 200, out)
		return
	}
	if kind != "extract" && kind != "ats" {
		writeError(w, 404, "unknown_tool", "Unknown recruitment tool.")
		return
	}
	if err := r.ParseMultipartForm(256 << 10); err != nil {
		writeError(w, 400, "invalid_upload", "Choose a supported document up to 10 MB.")
		return
	}
	defer r.MultipartForm.RemoveAll()
	desc := strings.TrimSpace(r.FormValue("description"))
	if len(desc) > 12000 || (kind == "ats" && desc == "") {
		writeError(w, 400, "invalid_description", "Provide a job description up to 12,000 characters.")
		return
	}
	var src io.Reader
	filename := "resume.pdf"
	f, header, err := r.FormFile("file")
	if err == nil {
		defer f.Close()
		if !isSupportedAnalysisFile(header.Filename) {
			writeError(w, 400, "invalid_file", "Choose a PDF, DOCX, TXT, PNG, or JPEG file no larger than 10 MB.")
			return
		}
		src = f
		filename = filepath.Base(header.Filename)
	} else if errors.Is(err, http.ErrMissingFile) && u.Role == "candidate" && s.profiles != nil {
		_, saved, openErr := s.profiles.Open(r.Context(), *u, "resume")
		if openErr != nil {
			profileError(w, openErr)
			return
		}
		defer saved.Close()
		src = saved
	} else {
		writeError(w, 400, "missing_file", "Upload a resume file.")
		return
	}
	data, err := io.ReadAll(io.LimitReader(src, profile.MaxResumeBytes+1))
	if err != nil || int64(len(data)) > profile.MaxResumeBytes {
		writeError(w, 400, "invalid_file", "Choose a supported file no larger than 10 MB.")
		return
	}
	out, err := s.workbench.Analyze(r.Context(), kind, bytes.NewReader(data), filename, desc)
	if err != nil {
		workbenchError(w, err)
		return
	}
	writeJSON(w, 200, out)
}

func isSupportedAnalysisFile(filename string) bool {
	switch strings.ToLower(filepath.Ext(strings.TrimSpace(filename))) {
	case ".pdf", ".docx", ".txt", ".md", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tif", ".tiff":
		return true
	default:
		return false
	}
}
