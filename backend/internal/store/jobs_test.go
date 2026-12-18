package store

import (
 "errors"
 "testing"
 "time"
 "defineai-backend/internal/models"
)
func TestJobPostingLifecycle(t *testing.T) {
 now:=time.Date(2026,12,11,23,59,0,0,time.UTC)
 for _,tc:=range []struct{start,end string;closed bool;positions int;want string}{
 {"2026-12-11","2026-12-11",false,1,"active"},
 {"2026-12-12","",false,1,"scheduled"},
 {"","2026-12-10",false,1,"expired"},
 {"","",true,1,"closed"},
 {"","",false,0,"closed"},
 } {
  job:=models.InterviewTemplate{PostingStartDate:tc.start,ApplicationDeadline:tc.end,Closed:tc.closed,OpenPositions:tc.positions}
  if got:=JobPostingState(job,now);got!=tc.want {t.Fatalf("state %s want %s",got,tc.want)}
 }
}
func TestExpiredAndClosedJobsRejectApplications(t *testing.T) {
 s,err:=New("","jobs-test-secret");if err!=nil {t.Fatal(err)}
 job:=models.InterviewTemplate{ID:"job-lifecycle",HiringOwnerID:"owner",RoleTitle:"Engineer",OpenPositions:1,ApplicationDeadline:"2000-01-01"}
 user:=models.User{ID:"applicant",Name:"Applicant",Email:"jobs@example.test",Role:"candidate"}
 if _,_,err=s.UpsertTemplate(job);err!=nil {t.Fatal(err)}
 if _,_,err=s.ApplyForJob(user,job.ID);!errors.Is(err,ErrNotFound) {t.Fatalf("expired application %v",err)}
 job.ApplicationDeadline="";job.Closed=true
 if _,_,err=s.UpsertTemplate(job,"owner");err!=nil {t.Fatal(err)}
 if _,_,err=s.ApplyForJob(user,job.ID);!errors.Is(err,ErrNotFound) {t.Fatalf("closed application %v",err)}
 job.Closed=false
 if _,_,err=s.UpsertTemplate(job,"owner");err!=nil {t.Fatal(err)}
 rec,created,err:=s.ApplyForJob(user,job.ID);if err!=nil||!created {t.Fatalf("relaunch %v",err)}
 job.Closed=true;job.HistoryHidden=true
 if _,_,err=s.UpsertTemplate(job,"owner");err!=nil {t.Fatal(err)}
 if err=s.DeleteTemplate(job.ID,"owner");!errors.Is(err,ErrJobHasApplications){t.Fatalf("unsafe delete %v",err)}
 records:=s.MyApplications(user.Email);if len(records)!=1||records[0].ID!=rec.ID {t.Fatal("application lost")}
}
func TestInvalidPostingDatesAndLinks(t *testing.T){
 for _,job:=range []models.InterviewTemplate{
  {PostingStartDate:"2026-02-30"},
  {PostingStartDate:"2027-01-02",ApplicationDeadline:"2027-01-01"},
  {InternshipDurationWeeks:261},
  {JobLink:"javascript:alert(1)"},
  {HistoryHidden:true,OpenPositions:1},
 } {if !errors.Is(validatePosting(job),ErrInvalidPosting){t.Fatalf("invalid posting accepted: %+v",job)}}
}
