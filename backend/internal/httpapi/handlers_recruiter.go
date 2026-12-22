package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"mime"
	"time"
	"strings"

	"defineai-backend/internal/models"
	"defineai-backend/internal/profile"
	"defineai-backend/internal/store"
)

// An authenticated recruiter is scoped to their own records. Only the
// explicitly unauthenticated non-strict demo retains its legacy global view.
func (s *Server) hiringScope(r *http.Request) []string {
	if account:=s.resolveAuth(r).user; account!=nil { return []string{account.ID} }
	return nil
}

func (s *Server) handleRecruiterDashboard(w http.ResponseWriter, r *http.Request) {
	if !s.checkRecruiterAccess(w, r) {
		return
	}
	tpls, cands, reqs, vs := s.store.GetDashboard(s.hiringScope(r)...)
	writeJSON(w, http.StatusOK, map[string]any{
		"templates":     tpls,
		"candidates":    cands,
		"requisitions":  reqs,
		"voiceSettings": vs,
	})
}

func (s *Server) handleListRequisitions(w http.ResponseWriter, r *http.Request) {
	if !s.checkRecruiterAccess(w, r) {
		return
	}
	_, _, reqs, _ := s.store.GetDashboard(s.hiringScope(r)...)
	writeJSON(w, http.StatusOK, map[string]any{"requisitions": reqs})
}

func (s *Server) handleCreateOrUpdateRequisition(w http.ResponseWriter, r *http.Request) {
	if !s.checkRecruiterAccess(w, r) {
		return
	}

	var raw map[string]json.RawMessage
	if err := decodeJSON(r, &raw); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Request body must be valid JSON.")
		return
	}

	if tplIDRaw, ok := raw["templateId"]; ok {
		var tplID string
		_ = json.Unmarshal(tplIDRaw, &tplID)
		var openPos int
		if opRaw, ok := raw["openPositions"]; ok {
			_ = json.Unmarshal(opRaw, &openPos)
		}
		reqSum, tpl, err := s.store.UpdateRequisitionPositions(tplID, openPos, s.hiringScope(r)...)
		if err != nil {
			if errors.Is(err, store.ErrNotFound) {
				writeError(w, http.StatusNotFound, "template_not_found", "Requisition template not found.")
				return
			}
			writeError(w, http.StatusInternalServerError, "requisition_update_failed", "Failed to update requisition.")
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"requisition": reqSum,
			"template":    tpl,
		})
		return
	}

	rawBytes, _ := json.Marshal(raw)
	var tpl models.InterviewTemplate
	if err := json.Unmarshal(rawBytes, &tpl); err != nil || strings.TrimSpace(tpl.RoleTitle) == "" || (!tpl.Draft && len(tpl.Questions) == 0) {
		writeError(w, http.StatusBadRequest, "invalid_template", "Provide either templateId or a valid template with roleTitle and questions.")
		return
	}
	tpl.HiringOwnerID = ""
	if account := s.resolveAuth(r).user; account != nil {
		tpl.HiringOwnerID = account.ID
	}
	saved, isNew, err := s.store.UpsertTemplate(tpl,s.hiringScope(r)...)
	if err != nil {
		if errors.Is(err,store.ErrNotFound) {writeError(w,404,"template_not_found","Template not found.");return}
		if errors.Is(err,store.ErrInvalidPosting) {writeError(w,400,"invalid_posting","Check posting dates, internship duration and job link.");return}
		writeError(w, http.StatusInternalServerError, "requisition_create_failed", "Failed to create requisition.")
		return
	}
	_, cands, _, _ := s.store.GetDashboard(s.hiringScope(r)...)
	reqs := store.ComputeRequisitions([]models.InterviewTemplate{saved}, cands)
	status := http.StatusOK
	if isNew {
		status = http.StatusCreated
	}
	writeJSON(w, status, map[string]any{
		"requisition": reqs[0],
		"template":    saved,
	})
}

func (s *Server) handlePatchRequisition(w http.ResponseWriter, r *http.Request) {
	if !s.checkRecruiterAccess(w, r) {
		return
	}
	id := r.PathValue("id")
	var body struct {
		OpenPositions int `json:"openPositions"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Request body must be valid JSON.")
		return
	}
	reqSum, _, err := s.store.UpdateRequisitionPositions(id, body.OpenPositions, s.hiringScope(r)...)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "requisition_not_found", "Requisition not found.")
			return
		}
		writeError(w, http.StatusInternalServerError, "requisition_patch_failed", "Failed to update requisition.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"requisition": reqSum})
}

func (s *Server) handleListCandidates(w http.ResponseWriter, r *http.Request) {
	if !s.checkRecruiterAccess(w, r) {
		return
	}
	q := r.URL.Query()
	cands := s.store.ListCandidates(q.Get("roleId"), q.Get("status"), q.Get("q"), s.hiringScope(r)...)
	writeJSON(w, http.StatusOK, map[string]any{"candidates": cands})
}

func (s *Server) handlePatchCandidate(w http.ResponseWriter, r *http.Request) {
	if !s.checkRecruiterAccess(w, r) {
		return
	}
	id := r.PathValue("id")
	var body struct {
		Status         *string `json:"status"`
		RecruiterNotes *string `json:"recruiterNotes"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Request body must be valid JSON.")
		return
	}
	if body.Status != nil && !models.ValidCandidateStatuses[*body.Status] {
		writeError(w, http.StatusBadRequest, "invalid_status", "Invalid candidate status.")
		return
	}
	updated, changed, err := s.store.UpdateCandidateWithChange(id, body.Status, body.RecruiterNotes, s.hiringScope(r)...)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "candidate_not_found", "Candidate not found.")
			return
		}
		if errors.Is(err,store.ErrInterviewNotReady){writeError(w,409,"interview_not_ready","An interview must be completed first.");return}
		if errors.Is(err, store.ErrScreeningPending) {
			writeError(w, http.StatusConflict, "ats_pending", "Wait for ATS screening before advancing this application.")
			return
		}
		writeError(w, http.StatusInternalServerError, "candidate_patch_failed", "Failed to update candidate.")
		return
	}
	delivery:="not_needed"
 if changed {
  if recruiter:=s.resolveAuth(r).user;recruiter!=nil{
   delivery="unavailable"
   if applicant,ok:=s.store.CareerProfileApplicant(recruiter.ID,updated.ID);ok{
    delivery=s.sendApplicationNotice(r,applicant.Email,updated.RoleTitle,updated.Status)
   }
  }
 }
 writeJSON(w, http.StatusOK, map[string]any{"candidate": updated,"emailDelivery":delivery})
}

func (s *Server) handleListScorecards(w http.ResponseWriter, r *http.Request) {
	if !s.checkRecruiterAccess(w, r) {
		return
	}
	candID := r.URL.Query().Get("candidateId")
	cands := s.store.ListCandidates("", "", "", s.hiringScope(r)...)
	if candID != "" {
		filtered := make([]models.CandidateRecord, 0, 1)
		for _, c := range cands {
			if c.ID == candID {
				filtered = append(filtered, c)
			}
		}
		cands = filtered
	}
	writeJSON(w, http.StatusOK, map[string]any{"scorecards": cands})
}

func (s *Server) handleCreateScorecard(w http.ResponseWriter, r *http.Request) {
	if !s.checkRecruiterAccess(w, r) {
		return
	}
	if len(s.hiringScope(r))>0 {writeError(w,403,"scorecard_requires_interview","Scorecards are created by completed interviews.");return}
	var cand models.CandidateRecord
	if err := decodeJSON(r, &cand); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Request body must be valid JSON.")
		return
	}
	if strings.TrimSpace(cand.Name) == "" || strings.TrimSpace(cand.Email) == "" {
		writeError(w, http.StatusBadRequest, "invalid_candidate", "Candidate name and email are required.")
		return
	}
	saved, err := s.store.CreateScorecard(cand)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "scorecard_create_failed", "Failed to save scorecard.")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"candidate": saved})
}

func (s *Server) handleRecruiterListTemplates(w http.ResponseWriter, r *http.Request) {
	if !s.checkRecruiterAccess(w, r) {
		return
	}
	tpls,_,_,_:=s.store.GetDashboard(s.hiringScope(r)...)
	writeJSON(w, http.StatusOK, map[string]any{"templates": tpls})
}

func (s *Server) handleRecruiterUpsertTemplate(w http.ResponseWriter, r *http.Request) {
	if !s.checkRecruiterAccess(w, r) {
		return
	}
	var tpl models.InterviewTemplate
	if err := decodeJSON(r, &tpl); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Request body must be valid JSON.")
		return
	}
	if strings.TrimSpace(tpl.RoleTitle) == "" || (!tpl.Draft && len(tpl.Questions) == 0) {
		writeError(w, http.StatusBadRequest, "invalid_template", "roleTitle and at least one question are required.")
		return
	}
	tpl.HiringOwnerID = ""
	if account := s.resolveAuth(r).user; account != nil {
		tpl.HiringOwnerID = account.ID
	}
	saved, isNew, err := s.store.UpsertTemplate(tpl,s.hiringScope(r)...)
	if err != nil {
		if errors.Is(err,store.ErrNotFound) {writeError(w,404,"template_not_found","Template not found.");return}
		if errors.Is(err,store.ErrInvalidPosting) {writeError(w,400,"invalid_posting","Check posting dates, internship duration and job link.");return}
		writeError(w, http.StatusInternalServerError, "template_save_failed", "Failed to save template.")
		return
	}
	status := http.StatusOK
	if isNew {
		status = http.StatusCreated
	}
	writeJSON(w, status, map[string]any{"template": saved})
}

func (s *Server) handleRecruiterDeleteTemplate(w http.ResponseWriter, r *http.Request) {
	if !s.checkRecruiterAccess(w, r) {
		return
	}
	id := r.PathValue("id")
	if err := s.store.DeleteTemplate(id,s.hiringScope(r)...); err != nil {
		switch {
		case errors.Is(err,store.ErrJobHasImages):
			writeError(w,http.StatusConflict,"job_has_images","Remove the posting images before deleting this job.")
		case errors.Is(err, store.ErrJobHasApplications):
			writeError(w,http.StatusConflict,"job_has_applications","Close this posting to retain its applications and interview history.")
		case errors.Is(err, store.ErrLastTemplate):
			writeError(w, http.StatusBadRequest, "last_template", "Cannot delete the last remaining template.")
		case errors.Is(err, store.ErrNotFound):
			writeError(w, http.StatusNotFound, "template_not_found", "Template not found.")
		default:
			writeError(w, http.StatusInternalServerError, "template_delete_failed", "Failed to delete template.")
		}
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"deletedId": id})
}

func (s *Server) handleUpdateVoiceSettings(w http.ResponseWriter, r *http.Request) {
	if !s.checkRecruiterAccess(w, r) {
		return
	}
	var patch map[string]json.RawMessage
	if err := decodeJSON(r, &patch); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Request body must be valid JSON.")
		return
	}
	vs, err := s.store.UpdateVoiceSettings(patch)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "voice_settings_failed", "Failed to update voice settings.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"voiceSettings": vs})
}

func (s *Server) handleResetDemo(w http.ResponseWriter, r *http.Request) {
	if !s.checkRecruiterAccess(w, r) {
		return
	}
	if len(s.hiringScope(r))>0 {writeError(w,403,"demo_only","Demo reset is not available for authenticated accounts.");return}
	tpls, cands, reqs, vs, err := s.store.ResetDemoData()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "reset_failed", "Failed to reset demo data.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"templates":     tpls,
		"candidates":    cands,
		"requisitions":  reqs,
		"voiceSettings": vs,
	})
}

func (s *Server) handleRecruiterCareerProfile(w http.ResponseWriter, r *http.Request) {
	recruiter, _, ok := s.requireAuth(w, r)
	if !ok {
		return
	}
	if recruiter.Role != "recruiter" {
		writeError(w, http.StatusForbidden, "forbidden", "Recruiter role is required.")
		return
	}
	applicant, permitted := s.store.CareerProfileApplicant(recruiter.ID, r.PathValue("id"))
	if !permitted {
		writeJSON(w, http.StatusOK, map[string]any{"profile": nil})
		return
	}
	if s.profiles == nil {
		writeError(w, http.StatusServiceUnavailable, "profile_unavailable", "Profile storage is unavailable.")
		return
	}
	account, err := s.profiles.Get(r.Context(), applicant)
	if err != nil {
		profileError(w, err)
		return
	}
	shared := account.SharedCareer()
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, map[string]any{"profile": shared})
}

func (s *Server) handleRecruiterSharedFile(w http.ResponseWriter,r *http.Request) {
	recruiter,ok:=s.profileUser(w,r)
	if !ok {return}
	if recruiter.Role!="recruiter" {writeError(w,403,"forbidden","Recruiter role is required.");return}
	applicant,permitted:=s.store.CareerProfileApplicant(recruiter.ID,r.PathValue("id"))
	if !permitted {profileError(w,profile.ErrNotFound);return}
	kind:=r.PathValue("kind")
	meta,file,err:=s.profiles.OpenShared(r.Context(),applicant,kind)
	if err!=nil {profileError(w,err);return}
	defer file.Close()
	mode:="attachment"
	if kind=="photo" || kind=="cover" {mode="inline"}
	w.Header().Set("Content-Type",meta.ContentType)
	w.Header().Set("Content-Disposition",mime.FormatMediaType(mode,map[string]string{"filename":meta.Name}))
	w.Header().Set("X-Content-Type-Options","nosniff")
	w.Header().Set("Content-Security-Policy","default-src 'none'; sandbox")
	http.ServeContent(w,r,meta.Name,time.Time{},file)
}
