package store

import (
	"defineai-backend/internal/models"
	"testing"
	"time"
)

func TestScreeningLeaseAndDelayedRetry(t *testing.T) {
	st, err := New("", "test-secret")
	if err != nil {
		t.Fatal(err)
	}
	user := st.users[1].ToPublic()
	role := st.templates[0].ID
	app, _, err := st.QueueApplication(user, role, ScreeningTask{ResumeKey: "test"})
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	first, err := st.ClaimScreening(now)
	if err != nil || first == nil {
		t.Fatal("expected a worker claim")
	}
	if other, _ := st.ClaimScreening(now); other != nil {
		t.Fatal("second worker acquired live claim")
	}
	now = now.Add(7 * time.Minute)
	for i := 0; i < 3; i++ {
		claim, err := st.ClaimScreening(now)
		if err != nil || claim == nil {
			t.Fatal("claim did not recover")
		}
		if _, done, err := st.FinishScreening(first, &models.ATSScreening{Score: 90}, now); err != nil || done {
			t.Fatal("expired claim changed result")
		}
		if _, done, err := st.FinishScreening(claim, nil, now); err != nil || done {
			t.Fatal("failed attempt should retry")
		}
		if st.HasDueScreening(now) {
			t.Fatal("retry must wait")
		}
		now = now.Add(15 * time.Second << i)
	}
	current, _ := st.FindApplication(user.ID, role)
	if current.ATSDecision != "delayed" || current.ID != app.ID {
		t.Fatal("expected delayed status")
	}
	if _, err := st.ScheduleInterview(app.ID, models.InterviewSchedule{}); err == nil {
		t.Fatal("pending schedule accepted")
	}
	claim, err := st.ClaimScreening(now)
	if err != nil || claim == nil {
		t.Fatal("retry did not resume")
	}
	rejected := "Rejected"
	if _, err := st.UpdateCandidate(app.ID, &rejected, nil); err != nil {
		t.Fatal(err)
	}
	final, done, err := st.FinishScreening(claim, &models.ATSScreening{Score: 95}, now)
	if err != nil || !done || final.Status != rejected || final.ATSScore != nil {
		t.Fatal("late score overrode recruiter decision")
	}
}
