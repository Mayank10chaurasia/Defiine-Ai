package httpapi

import (
	"errors"
	"net/http"
	"strings"

	"defineai-backend/internal/models"
	"defineai-backend/internal/store"
)

type createInterviewRequest struct {
	CandidateName  string `json:"candidateName"`
	CandidateEmail string `json:"candidateEmail"`
	RoleID         string `json:"roleId"`
}

type respondInterviewRequest struct {
 store.Media
	Answer          string `json:"answer"`
	ResponseMode    string `json:"responseMode"`
	DurationSeconds int    `json:"durationSeconds"`
}

type completeInterviewRequest struct {
	IntegrityNote string                  `json:"integrityNote"`
	Turns         []models.TranscriptTurn `json:"turns"`
}

func (s *Server) handleListTemplates(w http.ResponseWriter, r *http.Request) {
 templates:=s.store.ListTemplates()
 ac:=s.resolveAuth(r)
 visible:=make([]models.InterviewTemplate,0,len(templates))
 for _,tpl:=range templates{
  owner:=ac.user!=nil&&ac.user.Role=="recruiter"&&tpl.HiringOwnerID==ac.user.ID
  if tpl.Draft&&!owner{continue}
  if !owner{tpl.Questions=[]models.InterviewQuestion{}}
  visible=append(visible,tpl)
 }
 writeJSON(w, http.StatusOK, map[string]any{
		"templates": visible,
	})
}

func (s *Server) handleListInterviews(w http.ResponseWriter, r *http.Request) {
	ac := s.resolveAuth(r)
	if (ac.hasHeader && ac.invalid) || (s.strictAuth && ac.user==nil) {
		writeError(w, http.StatusUnauthorized, "unauthorized", "Invalid or expired Bearer token.")
		return
	}
	sessions := s.store.ListInterviews(ac.user)
 if ac.user!=nil&&ac.user.Role=="candidate"{for i:=range sessions {sessions[i]=safeSession(sessions[i])}}
	writeJSON(w, http.StatusOK, map[string]any{"interviews": sessions})
}

func (s *Server) handleCreateInterview(w http.ResponseWriter, r *http.Request) {
	ac := s.resolveAuth(r)
	if (ac.hasHeader && ac.invalid) || (s.strictAuth && ac.user==nil) {
		writeError(w, http.StatusUnauthorized, "unauthorized", "Invalid or expired Bearer token.")
		return
	}

	var req createInterviewRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Request body must be valid JSON.")
		return
	}
	if strings.TrimSpace(req.CandidateName) == "" {
		writeError(w, http.StatusBadRequest, "invalid_name", "Candidate name is required.")
		return
	}
	if !isValidEmail(req.CandidateEmail) {
		writeError(w, http.StatusBadRequest, "invalid_email", "A valid candidate email is required.")
		return
	}
	if strings.TrimSpace(req.RoleID) == "" {
		writeError(w, http.StatusBadRequest, "invalid_role", "roleId is required.")
		return
	}

	userID := ""
	if ac.user != nil {
		if ac.user.Role!="candidate"||ac.user.VerificationPending {writeError(w,403,"forbidden","A verified candidate account is required to enter an interview.");return}
		userID = ac.user.ID
		req.CandidateName=ac.user.Name;req.CandidateEmail=ac.user.Email
	}

	sess, tpl, err := s.store.CreateInterview(userID, req.CandidateName, req.CandidateEmail, req.RoleID, ac.user!=nil)
	if err != nil {
		if errors.Is(err,store.ErrInterviewNotInvited){writeError(w,403,"invitation_required","An ATS score of at least 75% is required. Later rounds also require an invitation.");return}
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "template_not_found", "Interview template not found.")
			return
		}
		writeError(w, http.StatusInternalServerError, "create_interview_failed", "Failed to start interview session.")
		return
	}

	sess, err = s.store.OpenAIInterview(r.Context(),sess,tpl)
 if err!=nil {writeError(w,503,"interview_ai_unavailable","Unable to start the AI interview. Please retry.");return}
 var currentQ *models.InterviewQuestion
	if !sess.ReadyToComplete && sess.CurrentQuestionIndex>=0 && sess.CurrentQuestionIndex<len(tpl.Questions) {
		q := tpl.Questions[sess.CurrentQuestionIndex]
		if sess.ActiveFollowUp!=nil{q.Prompt=sess.ActiveFollowUp.Prompt;if ac.user!=nil&&ac.user.Role=="candidate"{q.Prompt=redactPrivateSignal(q.Prompt,sess.ActiveFollowUp.Reason)}}
		currentQ = &q
	}

	total:=len(tpl.Questions)
 index:=sess.CurrentQuestionIndex
 if sess.AIStage!=""{
  total+=2;index++
  if sess.AIStage=="INTRO"{index=0}
  if !sess.ReadyToComplete{currentQ=&models.InterviewQuestion{Prompt:sess.AIPrompt}}
 }
 if ac.user!=nil&&ac.user.Role=="candidate" {sess=safeSession(sess);tpl.Questions=[]models.InterviewQuestion{};if currentQ!=nil{currentQ=safeQuestion(currentQ)}}
 writeJSON(w, http.StatusCreated, map[string]any{
		"interview":       sess,
		"template":        tpl,
		"currentQuestion": currentQ,
		"questionIndex":   index,
		"totalQuestions":  total,
	})
}

func safeQuestion(q *models.InterviewQuestion)*models.InterviewQuestion {if q==nil{return nil};copy:=*q;copy.ExpectedSignals=nil;return &copy}
// API projection only: redact private rubric evidence explicitly identified by
// the existing engine. Do not generate replacement questions or mutate sessions.
func redactPrivateSignal(prompt,reason string) string {
 const prefix="Probe missing rubric signal: "
 if strings.HasPrefix(reason,prefix) {
  signal:=strings.TrimSpace(strings.TrimPrefix(reason,prefix))
  if signal!="" {return strings.ReplaceAll(prompt,signal,"[private criterion]")}
 }
 return prompt
}
func safeTurn(turn models.TranscriptTurn)models.TranscriptTurn{
 if turn.IsFollowUp{turn.Question=redactPrivateSignal(turn.Question,turn.FollowUpReason)}
 turn.Observations=nil;turn.RubricSignal="";turn.FollowUpReason=""
 return turn
}
func safeFollowUp(f *models.ActiveFollowUp)*models.ActiveFollowUp{
 if f==nil{return nil};copy:=*f;copy.Prompt=redactPrivateSignal(copy.Prompt,copy.Reason);copy.Reason="";return &copy
}
func safeSession(sess models.InterviewSession)models.InterviewSession {
 turns:=append([]models.TranscriptTurn(nil),sess.Turns...)
 for i:=range turns{turns[i]=safeTurn(turns[i])}
 sess.Turns=turns
 sess.ActiveFollowUp=safeFollowUp(sess.ActiveFollowUp)
 return sess
}
func (s *Server) ownsInterview(w http.ResponseWriter,r *http.Request,ac authContext,id string)bool{
 if ac.user==nil{return !s.strictAuth}
 sess,_,err:=s.store.GetInterview(id)
 if err!=nil||sess.UserID!=ac.user.ID{writeError(w,404,"interview_not_found","Interview session not found.");return false}
 return true
}
func (s *Server) handleGetInterview(w http.ResponseWriter, r *http.Request) {
	ac := s.resolveAuth(r)
	if (ac.hasHeader && ac.invalid) || (s.strictAuth && ac.user==nil) {
		writeError(w, http.StatusUnauthorized, "unauthorized", "Invalid or expired Bearer token.")
		return
	}
	id := r.PathValue("id")
 if !s.ownsInterview(w,r,ac,id){return}
	sess, tpl, err := s.store.GetInterview(id)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "interview_not_found", "Interview session not found.")
			return
		}
		writeError(w, http.StatusInternalServerError, "get_interview_failed", "Failed to load interview session.")
		return
	}
	if ac.user!=nil&&ac.user.Role=="candidate"{sess=safeSession(sess);tpl.Questions=[]models.InterviewQuestion{}}
 writeJSON(w, http.StatusOK, map[string]any{
		"interview": sess,
		"template":  tpl,
	})
}

func (s *Server) handleRespondInterview(w http.ResponseWriter, r *http.Request) {
	ac := s.resolveAuth(r)
	if (ac.hasHeader && ac.invalid) || (s.strictAuth && ac.user==nil) {
		writeError(w, http.StatusUnauthorized, "unauthorized", "Invalid or expired Bearer token.")
		return
	}
	id := r.PathValue("id")
 if !s.ownsInterview(w,r,ac,id){return}

	var req respondInterviewRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "Request body must be valid JSON.")
		return
	}
	if len(req.Samples)>1200 || len(req.Audio)>8<<20 || (req.Audio!="" && req.ResponseMode!="voice"){writeError(w,400,"invalid_media","Invalid interview media.");return}
 if strings.TrimSpace(req.Answer) == "" && req.Audio=="" {
		writeError(w, http.StatusBadRequest, "empty_answer", "Answer cannot be empty.")
		return
	}
	mode := strings.TrimSpace(req.ResponseMode)
	if mode == "" {
		mode = "tts"
	}
	if !models.ValidResponseModes[mode] {
		writeError(w, http.StatusBadRequest, "invalid_response_mode", "responseMode must be 'tts', 'voice', or 'edited-tts'.")
		return
	}

	res, err := s.store.RespondWithMedia(r.Context(),id, req.Answer, mode, req.DurationSeconds,req.Media)
	if err != nil {
		switch {
		case errors.Is(err, store.ErrNotFound):
			writeError(w, http.StatusNotFound, "interview_not_found", "Interview session not found.")
		case errors.Is(err,store.ErrSessionPaused):
			writeError(w,409,"session_paused","The recruiter paused this interview.")
		case errors.Is(err,store.ErrSessionTerminated):
			writeError(w,409,"session_terminated","The recruiter ended this interview.")
		case errors.Is(err,store.ErrInterviewNotInvited):
			writeError(w,403,"invitation_required","This round is no longer available.")
		case errors.Is(err, store.ErrSessionCompleted):
			writeError(w, http.StatusConflict, "session_completed", "Interview session is already completed.")
		case errors.Is(err,store.ErrAI):
   writeError(w,503,"ai_unavailable","The interview service is unavailable. Retry this answer.")
  case errors.Is(err,store.ErrChanged):
   writeError(w,409,"session_changed","The interview changed. Reopen it to continue.")
  case errors.Is(err,store.ErrVoice):
   writeError(w,422,"speech_unavailable","Speech could not be transcribed. Retry or use text.")
  default:
   writeError(w, http.StatusInternalServerError, "respond_failed", "Failed to evaluate response.")
		}
		return
	}

	if ac.user!=nil&&ac.user.Role=="candidate"{res.Interview=safeSession(res.Interview);res.Turn=safeTurn(res.Turn);res.Evaluation=models.TurnEvaluation{TurnScore:res.Turn.TurnScore};res.NextQuestion=safeQuestion(res.NextQuestion);res.FollowUp=safeFollowUp(res.FollowUp)}
 writeJSON(w, http.StatusOK, res)
}

func (s *Server) handleCompleteInterview(w http.ResponseWriter, r *http.Request) {
	ac := s.resolveAuth(r)
	if (ac.hasHeader && ac.invalid) || (s.strictAuth && ac.user==nil) {
		writeError(w, http.StatusUnauthorized, "unauthorized", "Invalid or expired Bearer token.")
		return
	}
	id := r.PathValue("id")
 if !s.ownsInterview(w,r,ac,id){return}

	var req completeInterviewRequest
	if r.ContentLength != 0 {
		_ = decodeJSON(r, &req)
	}

	if ac.user!=nil&&ac.user.Role=="candidate"{req.Turns=nil}
 sess, cand, eval, alreadyCompleted, err := s.store.CompleteInterview(id, req.IntegrityNote, req.Turns, ac.user!=nil&&ac.user.Role=="candidate")
	if err != nil {
		switch {
		case errors.Is(err, store.ErrNotFound):
			writeError(w, http.StatusNotFound, "interview_not_found", "Interview session not found.")
		case errors.Is(err,store.ErrSessionPaused):
			writeError(w,409,"session_paused","The recruiter paused this interview.")
		case errors.Is(err,store.ErrSessionTerminated):
			writeError(w,409,"session_terminated","The recruiter ended this interview.")
		case errors.Is(err,store.ErrInterviewNotInvited):
			writeError(w,403,"invitation_required","This round is no longer available.")
		case errors.Is(err,store.ErrInterviewNotReady):
			writeError(w,409,"interview_not_ready","Complete the interview questions before submitting.")
		case errors.Is(err, store.ErrNoTurns):
			writeError(w, http.StatusBadRequest, "no_turns", "At least one response is required to complete an interview.")
		default:
			writeError(w, http.StatusInternalServerError, "complete_failed", "Failed to complete interview.")
		}
		return
	}

	status := http.StatusCreated
	if alreadyCompleted {
		status = http.StatusOK
	}
	if ac.user!=nil&&ac.user.Role=="candidate"{sess=safeSession(sess);cand=applicantRecord(cand);eval=models.FinalInterviewEvaluation{OverallScore:eval.OverallScore}}
 writeJSON(w, status, map[string]any{
		"interview":  sess,
		"candidate":  cand,
		"evaluation": eval,
	})
}
