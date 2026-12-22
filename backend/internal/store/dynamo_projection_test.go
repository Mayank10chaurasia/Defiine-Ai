package store

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"defineai-backend/internal/models"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
)

func newTestDynamoClient(url string) *dynamodb.Client {
	return dynamodb.NewFromConfig(aws.Config{
		Region:      "ap-south-1",
		Credentials: credentials.NewStaticCredentialsProvider("test", "test", ""),
	}, func(options *dynamodb.Options) {
		options.BaseEndpoint = aws.String(url)
	})
}

func TestBuildJobProjectionItem(t *testing.T) {
	item := buildJobProjectionItem(models.InterviewTemplate{
		ID:            "job-1",
		HiringOwnerID: "rec-42",
		RoleTitle:     "Backend Engineer",
	}, "2026-12-19T09:00:00Z")

	if _, hasOld := item["postedBy"]; hasOld {
		t.Fatal("expected postedBy to be removed from job projection")
	}
	got, ok := item["recruiterId"].(*types.AttributeValueMemberS)
	if !ok || got.Value != "rec-42" {
		t.Fatalf("expected recruiterId=rec-42, got %#v", item["recruiterId"])
	}

	fallback := buildJobProjectionItem(models.InterviewTemplate{ID: "job-2"}, "2026-12-19T09:00:00Z")
	if gotFallback, ok := fallback["recruiterId"].(*types.AttributeValueMemberS); !ok || gotFallback.Value != "system" {
		t.Fatalf("expected recruiterId=system fallback, got %#v", fallback["recruiterId"])
	}
}

func TestBuildApplicationProjectionItem(t *testing.T) {
	score := 87.5
	item := buildApplicationProjectionItem(models.CandidateRecord{
		ID:                "app-1",
		RoleID:            "job-1",
		ApplicantID:       "user-1",
		HiringOwnerID:     "rec-99",
		Name:              "Ada Lovelace",
		Email:             "Ada@Example.com",
		ATSScore:          &score,
		ATSDecision:       "accepted",
		ATSScreenedAt:     "2026-12-19T08:00:00Z",
		ATSMatchedSkills:  []string{"Go", "DynamoDB"},
		ATSMissingSkills:  []string{"Kubernetes"},
		InterviewSchedule: &models.InterviewSchedule{StartsAt: "2026-12-20T10:00:00Z", DurationMinutes: 45},
		InterviewedAt:     "2026-12-20T11:00:00Z",
	}, "2026-12-19T09:00:00Z")

	if _, hasOld := item["hiringOwnerId"]; hasOld {
		t.Fatal("expected hiringOwnerId to be removed from application projection")
	}
	if rec, ok := item["recruiterId"].(*types.AttributeValueMemberS); !ok || rec.Value != "rec-99" {
		t.Fatalf("expected recruiterId=rec-99, got %#v", item["recruiterId"])
	}
	if ats, ok := item["atsScore"].(*types.AttributeValueMemberN); !ok || ats.Value != "87.5" {
		t.Fatalf("expected atsScore=87.5, got %#v", item["atsScore"])
	}
	if dec, ok := item["atsDecision"].(*types.AttributeValueMemberS); !ok || dec.Value != "accepted" {
		t.Fatalf("expected atsDecision=accepted, got %#v", item["atsDecision"])
	}
	if scr, ok := item["atsScreenedAt"].(*types.AttributeValueMemberS); !ok || scr.Value != "2026-12-19T08:00:00Z" {
		t.Fatalf("expected atsScreenedAt, got %#v", item["atsScreenedAt"])
	}
	matched, ok := item["atsMatchedSkills"].(*types.AttributeValueMemberL)
	if !ok || len(matched.Value) != 2 {
		t.Fatalf("expected 2 atsMatchedSkills, got %#v", item["atsMatchedSkills"])
	}
	missing, ok := item["atsMissingSkills"].(*types.AttributeValueMemberL)
	if !ok || len(missing.Value) != 1 {
		t.Fatalf("expected 1 atsMissingSkills, got %#v", item["atsMissingSkills"])
	}
	if sched, ok := item["interviewSchedule"].(*types.AttributeValueMemberS); !ok || sched.Value == "" {
		t.Fatalf("expected non-empty interviewSchedule, got %#v", item["interviewSchedule"])
	}
	if ivAt, ok := item["interviewedAt"].(*types.AttributeValueMemberS); !ok || ivAt.Value != "2026-12-20T11:00:00Z" {
		t.Fatalf("expected interviewedAt, got %#v", item["interviewedAt"])
	}

	minimal := buildApplicationProjectionItem(models.CandidateRecord{ID: "app-2"}, "2026-12-19T09:00:00Z")
	for _, omitted := range []string{"atsScore", "atsDecision", "atsScreenedAt", "atsMatchedSkills", "atsMissingSkills", "interviewSchedule", "interviewedAt"} {
		if _, exists := minimal[omitted]; exists {
			t.Fatalf("expected %s to be omitted when empty/nil", omitted)
		}
	}
}

func TestBuildInterviewProjectionItem(t *testing.T) {
	item := buildInterviewProjectionItem(models.InterviewSession{
		ID:                   "iv-1",
		RoleID:               "job-1",
		UserID:               "user-1",
		StartedAt:            "2026-12-19T08:30:00Z",
		CurrentQuestionIndex: 3,
		Turns:                make([]models.TranscriptTurn, 4),
		Round:                2,
		AIStage:              "deep_dive",
		ReadyToComplete:      true,
		TerminatedAt:         "2026-12-19T08:50:00Z",
	}, "rec-99", "app-1", "2026-12-19T09:00:00Z")

	for _, oldKey := range []string{"companyId", "date", "questionNumber", "totalQuestions"} {
		if _, hasOld := item[oldKey]; hasOld {
			t.Fatalf("expected old key %s to be removed", oldKey)
		}
	}
	if rec, ok := item["recruiterId"].(*types.AttributeValueMemberS); !ok || rec.Value != "rec-99" {
		t.Fatalf("expected recruiterId=rec-99, got %#v", item["recruiterId"])
	}
	if st, ok := item["startedAt"].(*types.AttributeValueMemberS); !ok || st.Value != "2026-12-19T08:30:00Z" {
		t.Fatalf("expected startedAt, got %#v", item["startedAt"])
	}
	if idx, ok := item["currentTopicIndex"].(*types.AttributeValueMemberN); !ok || idx.Value != "3" {
		t.Fatalf("expected currentTopicIndex=3, got %#v", item["currentTopicIndex"])
	}
	if cnt, ok := item["turnsCount"].(*types.AttributeValueMemberN); !ok || cnt.Value != "4" {
		t.Fatalf("expected turnsCount=4, got %#v", item["turnsCount"])
	}
	if rnd, ok := item["round"].(*types.AttributeValueMemberN); !ok || rnd.Value != "2" {
		t.Fatalf("expected round=2, got %#v", item["round"])
	}
	if stage, ok := item["aiStage"].(*types.AttributeValueMemberS); !ok || stage.Value != "deep_dive" {
		t.Fatalf("expected aiStage=deep_dive, got %#v", item["aiStage"])
	}
	if ready, ok := item["readyToComplete"].(*types.AttributeValueMemberBOOL); !ok || !ready.Value {
		t.Fatalf("expected readyToComplete=true, got %#v", item["readyToComplete"])
	}
	if term, ok := item["terminatedAt"].(*types.AttributeValueMemberS); !ok || term.Value != "2026-12-19T08:50:00Z" {
		t.Fatalf("expected terminatedAt, got %#v", item["terminatedAt"])
	}

	minimal := buildInterviewProjectionItem(models.InterviewSession{ID: "iv-2"}, "system", "iv-2", "2026-12-19T09:00:00Z")
	for _, omitted := range []string{"aiStage", "terminatedAt"} {
		if _, exists := minimal[omitted]; exists {
			t.Fatalf("expected %s to be omitted when empty", omitted)
		}
	}
}

func TestProfileSavePromotesResumeMetadata(t *testing.T) {
	var captured map[string]map[string]any
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Item map[string]map[string]any `json:"Item"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Error(err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		captured = body.Item
		w.Header().Set("Content-Type", "application/x-amz-json-1.0")
		_, _ = w.Write([]byte(`{}`))
	}))
	defer server.Close()

	d := &DynamoBackend{
		client:         newTestDynamoClient(server.URL),
		usersTable:     "defineai_users",
		companiesTable: "defineai_companies",
	}

	err := d.Save(context.Background(), "u-1", "candidate", models.AccountProfile{
		Role:           "candidate",
		UpdatedAt:      "2026-12-19T07:00:00Z",
		ResumeJSONFile: &models.ProfileFile{Key: "k1", UpdatedAt: "2026-12-19T08:15:00Z"},
		ResumeJSON:     &models.ResumeDocument{Skills: []string{"Go", "SQL", "AWS"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if captured["resumeSkillsCount"]["N"] != "3" {
		t.Fatalf("expected resumeSkillsCount=3, got %#v", captured["resumeSkillsCount"])
	}
	if captured["resumeExtractedAt"]["S"] != "2026-12-19T08:15:00Z" {
		t.Fatalf("expected resumeExtractedAt from ResumeJSONFile, got %#v", captured["resumeExtractedAt"])
	}

	// Fallback to p.UpdatedAt when ResumeJSONFile is nil.
	err = d.Save(context.Background(), "u-1", "candidate", models.AccountProfile{
		Role:       "candidate",
		UpdatedAt:  "2026-12-19T07:00:00Z",
		ResumeJSON: &models.ResumeDocument{Skills: []string{"Go"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if captured["resumeExtractedAt"]["S"] != "2026-12-19T07:00:00Z" {
		t.Fatalf("expected resumeExtractedAt fallback to p.UpdatedAt, got %#v", captured["resumeExtractedAt"])
	}
}

func TestOrphanDeleteRequests(t *testing.T) {
	existing := []projectionKey{
		{PK: "JOB#keep", SK: "META"},
		{PK: "JOB#stale", SK: "META"},
		{PK: "JOB#other", SK: "ACCOUNT"},
		{PK: "APP#stale", SK: "META"},
	}
	current := map[string]struct{}{
		"JOB#keep": {},
	}
	deletes := orphanDeleteRequests(existing, current, "JOB#")
	if len(deletes) != 1 {
		t.Fatalf("expected 1 delete request, got %d", len(deletes))
	}
	pk := deletes[0].DeleteRequest.Key["pk"].(*types.AttributeValueMemberS).Value
	if pk != "JOB#stale" {
		t.Fatalf("expected JOB#stale delete, got %s", pk)
	}
}

func TestProjectTablesOrphanCleanupAndAccessDenied(t *testing.T) {
	t.Run("deletes orphans", func(t *testing.T) {
		var mu sync.Mutex
		var deletedPKs []string
		var putPKs []string

		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			target := r.Header.Get("X-Amz-Target")
			w.Header().Set("Content-Type", "application/x-amz-json-1.0")
			switch target {
			case "DynamoDB_20120810.Scan":
				var req struct {
					TableName string `json:"TableName"`
				}
				_ = json.NewDecoder(r.Body).Decode(&req)
				items := []map[string]map[string]string{}
				switch req.TableName {
				case "defineai_jobs":
					items = append(items,
						map[string]map[string]string{"pk": {"S": "JOB#j1"}, "sk": {"S": "META"}},
						map[string]map[string]string{"pk": {"S": "JOB#orphan"}, "sk": {"S": "META"}},
					)
				case "defineai_applications":
					items = append(items,
						map[string]map[string]string{"pk": {"S": "APP#orphan"}, "sk": {"S": "META"}},
					)
				}
				_ = json.NewEncoder(w).Encode(map[string]any{"Items": items})
			case "DynamoDB_20120810.BatchWriteItem":
				var req struct {
					RequestItems map[string][]struct {
						PutRequest    *struct{ Item map[string]map[string]string }
						DeleteRequest *struct{ Key map[string]map[string]string }
					}
				}
				_ = json.NewDecoder(r.Body).Decode(&req)
				mu.Lock()
				for _, writes := range req.RequestItems {
					for _, wr := range writes {
						if wr.PutRequest != nil {
							putPKs = append(putPKs, wr.PutRequest.Item["pk"]["S"])
						}
						if wr.DeleteRequest != nil {
							deletedPKs = append(deletedPKs, wr.DeleteRequest.Key["pk"]["S"])
						}
					}
				}
				mu.Unlock()
				_ = json.NewEncoder(w).Encode(map[string]any{"UnprocessedItems": map[string]any{}})
			}
		}))
		defer server.Close()

		d := &DynamoBackend{
			client:            newTestDynamoClient(server.URL),
			usersTable:        "defineai_users",
			companiesTable:    "defineai_companies",
			jobsTable:         "defineai_jobs",
			applicationsTable: "defineai_applications",
			interviewsTable:   "defineai_interviews",
		}
		err := d.ProjectTables(context.Background(), snapshot{
			Templates: []models.InterviewTemplate{{ID: "j1", RoleTitle: "Eng"}},
		})
		if err != nil {
			t.Fatal(err)
		}
		if len(putPKs) != 1 || putPKs[0] != "JOB#j1" {
			t.Fatalf("expected JOB#j1 put, got %v", putPKs)
		}
		if len(deletedPKs) != 2 {
			t.Fatalf("expected 2 orphan deletes, got %v", deletedPKs)
		}
	})

	t.Run("scan access denied does not fail puts", func(t *testing.T) {
		var putCount int
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			target := r.Header.Get("X-Amz-Target")
			w.Header().Set("Content-Type", "application/x-amz-json-1.0")
			if target == "DynamoDB_20120810.Scan" {
				w.WriteHeader(http.StatusBadRequest)
				_ = json.NewEncoder(w).Encode(map[string]string{
					"__type":  "com.amazon.coral.service#AccessDeniedException",
					"message": "not authorized to perform dynamodb:Scan",
				})
				return
			}
			putCount++
			_ = json.NewEncoder(w).Encode(map[string]any{"UnprocessedItems": map[string]any{}})
		}))
		defer server.Close()

		d := &DynamoBackend{
			client:            newTestDynamoClient(server.URL),
			usersTable:        "defineai_users",
			companiesTable:    "defineai_companies",
			jobsTable:         "defineai_jobs",
			applicationsTable: "defineai_applications",
			interviewsTable:   "defineai_interviews",
		}
		err := d.ProjectTables(context.Background(), snapshot{
			Templates: []models.InterviewTemplate{{ID: "j1", RoleTitle: "Eng"}},
		})
		if err != nil {
			t.Fatalf("expected AccessDenied on Scan to be handled gracefully, got %v", err)
		}
		if putCount == 0 {
			t.Fatal("expected PutRequest BatchWriteItem to still execute")
		}
	})
}
