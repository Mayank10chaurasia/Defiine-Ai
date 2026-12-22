package store

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"defineai-backend/internal/models"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
)

func TestRefreshFromDynamoLoadsNewPosting(t *testing.T) {
	payload, err := json.Marshal(snapshot{Templates: []models.InterviewTemplate{
		{ID: "new-posting", RoleTitle: "Junior Software Developer", OpenPositions: 1},
	}})
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			ProjectionExpression string
			ConsistentRead       bool
		}
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil || !input.ConsistentRead {
			t.Error("expected a strongly consistent snapshot read")
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		item := map[string]map[string]string{
			"updatedAt": {"S": "new-timestamp"},
		}
		if input.ProjectionExpression == "payload,updatedAt" {
			item["payload"] = map[string]string{"S": string(payload)}
		}
		w.Header().Set("Content-Type", "application/x-amz-json-1.0")
		if err := json.NewEncoder(w).Encode(map[string]any{"Item": item}); err != nil {
			t.Error(err)
		}
	}))
	defer server.Close()

	client := dynamodb.NewFromConfig(aws.Config{
		Region:      "ap-south-1",
		Credentials: credentials.NewStaticCredentialsProvider("test", "test", ""),
	}, func(options *dynamodb.Options) {
		options.BaseEndpoint = aws.String(server.URL)
	})
	st := &Store{
		dynamo:             &DynamoBackend{client: client, tableName: "test"},
		dynamoTimestamp:    "old-timestamp",
		authSecretOverride: "local-test-override",
	}
	if err := st.RefreshFromDynamo(context.Background()); err != nil {
		t.Fatal(err)
	}
	jobs := st.ListTemplates()
	if len(jobs) != 1 || jobs[0].ID != "new-posting" || st.dynamoTimestamp != "new-timestamp" {
		t.Fatalf("new posting was not loaded: %+v", jobs)
	}
	if st.authSecret != st.authSecretOverride {
		t.Fatal("snapshot refresh discarded the configured auth secret")
	}
}
