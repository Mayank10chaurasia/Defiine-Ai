package store

import (
 "errors"
 "net/url"
 "strings"
 "time"
 "defineai-backend/internal/models"
)

var ErrInvalidPosting = errors.New("invalid posting dates or job details")
var ErrJobHasApplications = errors.New("job has applications; close the posting instead")

// Posting dates are inclusive calendar dates in UTC. Empty dates mean no limit.
func JobPostingState(job models.InterviewTemplate, now time.Time) string {
 if job.Draft{return "draft"}
 if job.Closed || job.OpenPositions <= 0 {return "closed"}
 today := now.UTC().Format("2006-01-02")
 if job.ApplicationDeadline!="" && today>job.ApplicationDeadline {return "expired"}
 if job.PostingStartDate!="" && today<job.PostingStartDate {return "scheduled"}
 return "active"
}

func validatePosting(job models.InterviewTemplate) error {
 for _, value := range []string{job.PostingStartDate,job.ApplicationDeadline,job.InternshipStartDate} {
  if value!="" { parsed,err:=time.Parse("2006-01-02",value); if err!=nil || parsed.Format("2006-01-02")!=value {return ErrInvalidPosting} }
 }
 if job.PostingStartDate!="" && job.ApplicationDeadline!="" && job.PostingStartDate>job.ApplicationDeadline {return ErrInvalidPosting}
 if job.InternshipDurationWeeks<0 || job.InternshipDurationWeeks>260 {return ErrInvalidPosting}
 if job.InternshipStartDate!="" && job.ApplicationDeadline!="" && job.InternshipStartDate<job.ApplicationDeadline {return ErrInvalidPosting}
 if job.HistoryHidden && (JobPostingState(job,time.Now())=="active" || JobPostingState(job,time.Now())=="scheduled") {return ErrInvalidPosting}
 if strings.TrimSpace(job.JobLink)!="" {
  u,err:=url.Parse(job.JobLink)
  if err!=nil || u.Hostname()=="" || u.User!=nil || (u.Scheme!="https" && u.Scheme!="http") || len(job.JobLink)>1000 {return ErrInvalidPosting}
 }
 return nil
}
