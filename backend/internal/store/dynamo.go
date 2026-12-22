package store

import (
	"bytes"
	"context"
	"encoding/csv"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"defineai-backend/internal/models"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
	"github.com/aws/smithy-go"
)

const (
	defaultDynamoTable             = "defineai_companies"
	defaultDynamoUsersTable        = "defineai_users"
	defaultDynamoCompaniesTable    = "defineai_companies"
	defaultDynamoJobsTable         = "defineai_jobs"
	defaultDynamoApplicationsTable = "defineai_applications"
	defaultDynamoInterviewsTable   = "defineai_interviews"
	defaultDynamoRegion            = "ap-south-1"
)

// DynamoConfig configures optional AWS DynamoDB persistence for Store.
type DynamoConfig struct {
	TableName             string
	UsersTableName        string
	CompaniesTableName    string
	JobsTableName         string
	ApplicationsTableName string
	InterviewsTableName   string
	Region                string
	AccessKeyID           string
	SecretAccessKey       string
	SessionToken          string
}

// Enabled reports whether DynamoDB persistence is configured.
func (c DynamoConfig) Enabled() bool {
	return (strings.TrimSpace(c.TableName) != "" || (strings.TrimSpace(c.UsersTableName) != "" && strings.TrimSpace(c.CompaniesTableName) != "")) &&
		strings.TrimSpace(c.Region) != "" &&
		strings.TrimSpace(c.AccessKeyID) != "" &&
		strings.TrimSpace(c.SecretAccessKey) != ""
}

// LoadDynamoConfig loads DynamoDB settings from env vars or an auto-discovered
// AWS credentials CSV in ../env or env.
func LoadDynamoConfig() DynamoConfig {
	disabled := strings.TrimSpace(os.Getenv("DISABLE_DYNAMODB"))
	if disabled == "1" || strings.EqualFold(disabled, "true") {
		return DynamoConfig{}
	}

	usersTable := strings.TrimSpace(os.Getenv("DYNAMODB_USERS_TABLE"))
	if usersTable == "" {
		usersTable = defaultDynamoUsersTable
	}
	companiesTable := strings.TrimSpace(os.Getenv("DYNAMODB_COMPANIES_TABLE"))
	if companiesTable == "" {
		companiesTable = strings.TrimSpace(os.Getenv("DYNAMODB_TABLE"))
	}
	if companiesTable == "" {
		companiesTable = defaultDynamoCompaniesTable
	}
	table := strings.TrimSpace(os.Getenv("DYNAMODB_TABLE"))
	if table == "" {
		table = companiesTable
	}
	jobsTable := strings.TrimSpace(os.Getenv("DYNAMODB_JOBS_TABLE"))
	if jobsTable == "" {
		jobsTable = defaultDynamoJobsTable
	}
	applicationsTable := strings.TrimSpace(os.Getenv("DYNAMODB_APPLICATIONS_TABLE"))
	if applicationsTable == "" {
		applicationsTable = defaultDynamoApplicationsTable
	}
	interviewsTable := strings.TrimSpace(os.Getenv("DYNAMODB_INTERVIEWS_TABLE"))
	if interviewsTable == "" {
		interviewsTable = defaultDynamoInterviewsTable
	}
	region := strings.TrimSpace(os.Getenv("AWS_REGION"))
	if region == "" {
		region = strings.TrimSpace(os.Getenv("AWS_DEFAULT_REGION"))
	}
	if region == "" {
		region = defaultDynamoRegion
	}

	keyID := strings.TrimSpace(os.Getenv("AWS_ACCESS_KEY_ID"))
	secret := strings.TrimSpace(os.Getenv("AWS_SECRET_ACCESS_KEY"))
	if keyID != "" && secret != "" {
		return DynamoConfig{
			TableName:             table,
			UsersTableName:        usersTable,
			CompaniesTableName:    companiesTable,
			JobsTableName:         jobsTable,
			ApplicationsTableName: applicationsTable,
			InterviewsTableName:   interviewsTable,
			Region:                region,
			AccessKeyID:           keyID,
			SecretAccessKey:       secret,
			SessionToken:          strings.TrimSpace(os.Getenv("AWS_SESSION_TOKEN")),
		}
	}

	candidates := []string{}
	if explicit := strings.TrimSpace(os.Getenv("AWS_CREDENTIALS_CSV")); explicit != "" {
		candidates = append(candidates, explicit)
	}
	for _, pattern := range []string{
		filepath.Join("..", "env", "AWS*.csv"),
		filepath.Join("env", "AWS*.csv"),
	} {
		if matches, err := filepath.Glob(pattern); err == nil {
			candidates = append(candidates, matches...)
		}
	}

	for _, path := range candidates {
		f, err := os.Open(path)
		if err != nil {
			continue
		}
		rows, err := csv.NewReader(f).ReadAll()
		_ = f.Close()
		if err != nil || len(rows) < 2 {
			continue
		}
		header := rows[0]
		data := rows[1]
		var csvKey, csvSecret string
		for i, col := range header {
			if i >= len(data) {
				break
			}
			cleanCol := strings.ToLower(strings.TrimSpace(strings.TrimPrefix(col, "\ufeff")))
			switch cleanCol {
			case "access key id":
				csvKey = strings.TrimSpace(data[i])
			case "secret access key":
				csvSecret = strings.TrimSpace(data[i])
			}
		}
		if csvKey != "" && csvSecret != "" {
			return DynamoConfig{
				TableName:             table,
				UsersTableName:        usersTable,
				CompaniesTableName:    companiesTable,
				JobsTableName:         jobsTable,
				ApplicationsTableName: applicationsTable,
				InterviewsTableName:   interviewsTable,
				Region:                region,
				AccessKeyID:           csvKey,
				SecretAccessKey:       csvSecret,
			}
		}
	}

	return DynamoConfig{}
}

func loadCustomCABundlePEM() []byte {
	for _, envName := range []string{"SSL_CERT_FILE", "CURL_CA_BUNDLE", "AWS_CA_BUNDLE"} {
		if certPath := strings.TrimSpace(os.Getenv(envName)); certPath != "" {
			if pemData, readErr := os.ReadFile(certPath); readErr == nil && len(pemData) > 0 {
				return pemData
			}
		}
	}
	return nil
}

// DynamoBackend persists Store snapshots and per-role user/company records in AWS DynamoDB.
type DynamoBackend struct {
	client            *dynamodb.Client
	tableName         string
	usersTable        string
	companiesTable    string
	jobsTable         string
	applicationsTable string
	interviewsTable   string
	region            string
}

// LoadAWSConfig shares the existing AWS credentials, region and custom CA
// configuration with both DynamoDB and private S3 storage.
func LoadAWSConfig(ctx context.Context, cfg DynamoConfig) (aws.Config, error) {
	if !cfg.Enabled() {
		return aws.Config{}, errors.New("AWS configuration is incomplete")
	}
	opts := []func(*config.LoadOptions) error{
		config.WithRegion(cfg.Region),
		config.WithCredentialsProvider(
			credentials.NewStaticCredentialsProvider(cfg.AccessKeyID, cfg.SecretAccessKey, cfg.SessionToken),
		),
	}
	if pemData := loadCustomCABundlePEM(); len(pemData) > 0 {
		opts = append(opts, config.WithCustomCABundle(bytes.NewReader(pemData)))
	}
	return config.LoadDefaultConfig(ctx, opts...)
}

// NewDynamoBackend constructs a DynamoDB persistence backend from cfg.
func NewDynamoBackend(ctx context.Context, cfg DynamoConfig) (*DynamoBackend, error) {
	awsCfg, err := LoadAWSConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("load aws config: %w", err)
	}
	usersTbl := cfg.UsersTableName
	if usersTbl == "" {
		usersTbl = cfg.TableName
	}
	companiesTbl := cfg.CompaniesTableName
	if companiesTbl == "" {
		companiesTbl = cfg.TableName
	}
	snapshotTable := strings.TrimSpace(cfg.TableName)
	if snapshotTable == "" {
		snapshotTable = companiesTbl
	}
	jobsTbl := strings.TrimSpace(cfg.JobsTableName)
	if jobsTbl == "" {
		jobsTbl = defaultDynamoJobsTable
	}
	appsTbl := strings.TrimSpace(cfg.ApplicationsTableName)
	if appsTbl == "" {
		appsTbl = defaultDynamoApplicationsTable
	}
	ivsTbl := strings.TrimSpace(cfg.InterviewsTableName)
	if ivsTbl == "" {
		ivsTbl = defaultDynamoInterviewsTable
	}
	return &DynamoBackend{
		client:            dynamodb.NewFromConfig(awsCfg),
		tableName:         snapshotTable,
		usersTable:        usersTbl,
		companiesTable:    companiesTbl,
		jobsTable:         jobsTbl,
		applicationsTable: appsTbl,
		interviewsTable:   ivsTbl,
		region:            cfg.Region,
	}, nil
}

func (d *DynamoBackend) readSnapshot(ctx context.Context, projection string) (map[string]types.AttributeValue, error) {
	out, err := d.client.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(d.tableName),
		Key: map[string]types.AttributeValue{
			"pk": &types.AttributeValueMemberS{Value: "SNAPSHOT"},
			"sk": &types.AttributeValueMemberS{Value: "v1"},
		},
		ConsistentRead:       aws.Bool(true),
		ProjectionExpression: aws.String(projection),
	})
	if err != nil {
		return nil, err
	}
	if len(out.Item) == 0 {
		return nil, ErrNotFound
	}
	return out.Item, nil
}

func snapshotTimestamp(item map[string]types.AttributeValue) string {
	value, _ := item["updatedAt"].(*types.AttributeValueMemberS)
	if value == nil {
		return ""
	}
	return value.Value
}

func (d *DynamoBackend) LoadSnapshot(ctx context.Context) (snapshot, string, error) {
	item, err := d.readSnapshot(ctx, "payload,updatedAt")
	if err != nil {
		return snapshot{}, "", err
	}
	rawAttr, ok := item["payload"].(*types.AttributeValueMemberS)
	if !ok || strings.TrimSpace(rawAttr.Value) == "" {
		return snapshot{}, "", fmt.Errorf("DynamoDB snapshot payload is missing")
	}
	var snap snapshot
	if err := json.Unmarshal([]byte(rawAttr.Value), &snap); err != nil {
		return snapshot{}, "", err
	}
	return snap, snapshotTimestamp(item), nil
}

func snapshotWriteCondition(previous string) (*string, map[string]types.AttributeValue) {
	if previous == "" {
		return aws.String("attribute_not_exists(updatedAt)"), nil
	}
	return aws.String("updatedAt = :previous"), map[string]types.AttributeValue{
		":previous": &types.AttributeValueMemberS{Value: previous},
	}
}

// SaveSnapshot commits only if the server's snapshot is still current.
func (d *DynamoBackend) SaveSnapshot(ctx context.Context, snap snapshot, previous string) (string, error) {
	payload, err := json.Marshal(snap)
	if err != nil {
		return "", err
	}
	timestamp := time.Now().UTC().Format(time.RFC3339Nano)
	condition, values := snapshotWriteCondition(previous)
	_, err = d.client.PutItem(ctx, &dynamodb.PutItemInput{
		TableName:                 aws.String(d.tableName),
		ConditionExpression:       condition,
		ExpressionAttributeValues: values,
		Item: map[string]types.AttributeValue{
			"pk":        &types.AttributeValueMemberS{Value: "SNAPSHOT"},
			"sk":        &types.AttributeValueMemberS{Value: "v1"},
			"payload":   &types.AttributeValueMemberS{Value: string(payload)},
			"updatedAt": &types.AttributeValueMemberS{Value: timestamp},
			"users":     &types.AttributeValueMemberN{Value: fmt.Sprintf("%d", len(snap.Users))},
			"templates": &types.AttributeValueMemberN{Value: fmt.Sprintf("%d", len(snap.Templates))},
		},
	})
	return timestamp, err
}

func nonEmpty(val, fallback string) string {
	if s := strings.TrimSpace(val); s != "" {
		return s
	}
	return fallback
}

type projectionKey struct {
	PK string
	SK string
}

func stringListAttr(items []string) []types.AttributeValue {
	out := make([]types.AttributeValue, 0, len(items))
	for _, s := range items {
		out = append(out, &types.AttributeValueMemberS{Value: s})
	}
	return out
}

func buildJobProjectionItem(j models.InterviewTemplate, now string) map[string]types.AttributeValue {
	raw, _ := json.Marshal(j)
	status := "Open"
	if j.Closed {
		status = "Closed"
	} else if j.Draft {
		status = "Draft"
	}
	return map[string]types.AttributeValue{
		"pk":             &types.AttributeValueMemberS{Value: "JOB#" + j.ID},
		"sk":             &types.AttributeValueMemberS{Value: "META"},
		"id":             &types.AttributeValueMemberS{Value: j.ID},
		"recruiterId":    &types.AttributeValueMemberS{Value: nonEmpty(j.HiringOwnerID, "system")},
		"title":          &types.AttributeValueMemberS{Value: j.RoleTitle},
		"department":     &types.AttributeValueMemberS{Value: j.Department},
		"seniority":      &types.AttributeValueMemberS{Value: j.Seniority},
		"location":       &types.AttributeValueMemberS{Value: j.Location},
		"workMode":       &types.AttributeValueMemberS{Value: j.WorkMode},
		"employmentType": &types.AttributeValueMemberS{Value: j.EmploymentType},
		"experience":     &types.AttributeValueMemberS{Value: j.ExperienceRequired},
		"salaryCurrency": &types.AttributeValueMemberS{Value: j.SalaryCurrency},
		"salaryMin":      &types.AttributeValueMemberN{Value: fmt.Sprintf("%d", j.SalaryMin)},
		"salaryMax":      &types.AttributeValueMemberN{Value: fmt.Sprintf("%d", j.SalaryMax)},
		"openings":       &types.AttributeValueMemberN{Value: fmt.Sprintf("%d", j.OpenPositions)},
		"deadline":       &types.AttributeValueMemberS{Value: j.ApplicationDeadline},
		"status":         &types.AttributeValueMemberS{Value: status},
		"draft":          &types.AttributeValueMemberBOOL{Value: j.Draft},
		"closed":         &types.AttributeValueMemberBOOL{Value: j.Closed},
		"createdAt":      &types.AttributeValueMemberS{Value: nonEmpty(j.PostingStartDate, now)},
		"updatedAt":      &types.AttributeValueMemberS{Value: now},
		"payload":        &types.AttributeValueMemberS{Value: string(raw)},
	}
}

func buildApplicationProjectionItem(c models.CandidateRecord, now string) map[string]types.AttributeValue {
	raw, _ := json.Marshal(c)
	item := map[string]types.AttributeValue{
		"pk":             &types.AttributeValueMemberS{Value: "APP#" + c.ID},
		"sk":             &types.AttributeValueMemberS{Value: "META"},
		"id":             &types.AttributeValueMemberS{Value: c.ID},
		"jobId":          &types.AttributeValueMemberS{Value: nonEmpty(c.RoleID, "unknown")},
		"candidateId":    &types.AttributeValueMemberS{Value: nonEmpty(c.ApplicantID, nonEmpty(c.Email, c.ID))},
		"recruiterId":    &types.AttributeValueMemberS{Value: nonEmpty(c.HiringOwnerID, "system")},
		"candidateName":  &types.AttributeValueMemberS{Value: c.Name},
		"candidateEmail": &types.AttributeValueMemberS{Value: strings.ToLower(strings.TrimSpace(c.Email))},
		"roleTitle":      &types.AttributeValueMemberS{Value: c.RoleTitle},
		"overallScore":   &types.AttributeValueMemberN{Value: fmt.Sprintf("%d", c.OverallScore)},
		"interviewRound": &types.AttributeValueMemberN{Value: fmt.Sprintf("%d", c.InterviewRound)},
		"status":         &types.AttributeValueMemberS{Value: nonEmpty(c.Status, "Applied")},
		"summary":        &types.AttributeValueMemberS{Value: c.Summary},
		"recruiterNotes": &types.AttributeValueMemberS{Value: c.RecruiterNotes},
		"createdAt":      &types.AttributeValueMemberS{Value: nonEmpty(c.AppliedAt, now)},
		"updatedAt":      &types.AttributeValueMemberS{Value: now},
		"payload":        &types.AttributeValueMemberS{Value: string(raw)},
	}
	if c.ATSScore != nil {
		item["atsScore"] = &types.AttributeValueMemberN{Value: strconv.FormatFloat(*c.ATSScore, 'f', -1, 64)}
	}
	if strings.TrimSpace(c.ATSDecision) != "" {
		item["atsDecision"] = &types.AttributeValueMemberS{Value: c.ATSDecision}
	}
	if strings.TrimSpace(c.ATSScreenedAt) != "" {
		item["atsScreenedAt"] = &types.AttributeValueMemberS{Value: c.ATSScreenedAt}
	}
	if len(c.ATSMatchedSkills) > 0 {
		item["atsMatchedSkills"] = &types.AttributeValueMemberL{Value: stringListAttr(c.ATSMatchedSkills)}
	}
	if len(c.ATSMissingSkills) > 0 {
		item["atsMissingSkills"] = &types.AttributeValueMemberL{Value: stringListAttr(c.ATSMissingSkills)}
	}
	if c.InterviewSchedule != nil {
		if schedRaw, err := json.Marshal(c.InterviewSchedule); err == nil && len(schedRaw) > 0 {
			item["interviewSchedule"] = &types.AttributeValueMemberS{Value: string(schedRaw)}
		}
	}
	if strings.TrimSpace(c.InterviewedAt) != "" {
		item["interviewedAt"] = &types.AttributeValueMemberS{Value: c.InterviewedAt}
	}
	return item
}

func buildInterviewProjectionItem(iv models.InterviewSession, recruiterID, appID, now string) map[string]types.AttributeValue {
	raw, _ := json.Marshal(iv)
	item := map[string]types.AttributeValue{
		"pk":                &types.AttributeValueMemberS{Value: "INT#" + iv.ID},
		"sk":                &types.AttributeValueMemberS{Value: "META"},
		"id":                &types.AttributeValueMemberS{Value: iv.ID},
		"applicationId":     &types.AttributeValueMemberS{Value: appID},
		"jobId":             &types.AttributeValueMemberS{Value: nonEmpty(iv.RoleID, "unknown")},
		"candidateId":       &types.AttributeValueMemberS{Value: nonEmpty(iv.UserID, nonEmpty(iv.CandidateEmail, iv.ID))},
		"recruiterId":       &types.AttributeValueMemberS{Value: recruiterID},
		"candidateName":     &types.AttributeValueMemberS{Value: iv.CandidateName},
		"candidateEmail":    &types.AttributeValueMemberS{Value: strings.ToLower(strings.TrimSpace(iv.CandidateEmail))},
		"roleTitle":         &types.AttributeValueMemberS{Value: iv.RoleTitle},
		"startedAt":         &types.AttributeValueMemberS{Value: nonEmpty(iv.StartedAt, now)},
		"status":            &types.AttributeValueMemberS{Value: nonEmpty(iv.Status, "InProgress")},
		"currentTopicIndex": &types.AttributeValueMemberN{Value: fmt.Sprintf("%d", iv.CurrentQuestionIndex)},
		"turnsCount":        &types.AttributeValueMemberN{Value: fmt.Sprintf("%d", len(iv.Turns))},
		"round":             &types.AttributeValueMemberN{Value: fmt.Sprintf("%d", iv.Round)},
		"readyToComplete":   &types.AttributeValueMemberBOOL{Value: iv.ReadyToComplete},
		"completedAt":       &types.AttributeValueMemberS{Value: iv.CompletedAt},
		"updatedAt":         &types.AttributeValueMemberS{Value: now},
		"payload":           &types.AttributeValueMemberS{Value: string(raw)},
	}
	if strings.TrimSpace(iv.AIStage) != "" {
		item["aiStage"] = &types.AttributeValueMemberS{Value: iv.AIStage}
	}
	if strings.TrimSpace(iv.TerminatedAt) != "" {
		item["terminatedAt"] = &types.AttributeValueMemberS{Value: iv.TerminatedAt}
	}
	return item
}

func orphanDeleteRequests(existing []projectionKey, currentPKs map[string]struct{}, prefix string) []types.WriteRequest {
	var deletes []types.WriteRequest
	for _, k := range existing {
		if k.SK != "META" || !strings.HasPrefix(k.PK, prefix) {
			continue
		}
		if _, keep := currentPKs[k.PK]; keep {
			continue
		}
		deletes = append(deletes, types.WriteRequest{
			DeleteRequest: &types.DeleteRequest{
				Key: map[string]types.AttributeValue{
					"pk": &types.AttributeValueMemberS{Value: k.PK},
					"sk": &types.AttributeValueMemberS{Value: k.SK},
				},
			},
		})
	}
	return deletes
}

func isDynamoAccessDenied(err error) bool {
	if err == nil {
		return false
	}
	var apiErr smithy.APIError
	if errors.As(err, &apiErr) {
		code := apiErr.ErrorCode()
		if code == "AccessDeniedException" || code == "AccessDenied" || strings.Contains(code, "AccessDenied") {
			return true
		}
	}
	return strings.Contains(err.Error(), "AccessDenied")
}

func (d *DynamoBackend) scanProjectionKeys(ctx context.Context, tableName, prefix string) ([]projectionKey, error) {
	var keys []projectionKey
	var startKey map[string]types.AttributeValue
	for {
		out, err := d.client.Scan(ctx, &dynamodb.ScanInput{
			TableName:            aws.String(tableName),
			ProjectionExpression: aws.String("pk, sk"),
			FilterExpression:     aws.String("begins_with(pk, :prefix) AND sk = :sk"),
			ExpressionAttributeValues: map[string]types.AttributeValue{
				":prefix": &types.AttributeValueMemberS{Value: prefix},
				":sk":     &types.AttributeValueMemberS{Value: "META"},
			},
			ExclusiveStartKey: startKey,
		})
		if err != nil {
			return nil, err
		}
		for _, item := range out.Items {
			pkAttr, okPK := item["pk"].(*types.AttributeValueMemberS)
			skAttr, okSK := item["sk"].(*types.AttributeValueMemberS)
			if okPK && okSK {
				keys = append(keys, projectionKey{PK: pkAttr.Value, SK: skAttr.Value})
			}
		}
		if len(out.LastEvaluatedKey) == 0 {
			break
		}
		startKey = out.LastEvaluatedKey
	}
	return keys, nil
}

func (d *DynamoBackend) writeDynamoBatch(ctx context.Context, tbl string, reqs []types.WriteRequest) error {
	for start := 0; start < len(reqs); start += 25 {
		end := start + 25
		if end > len(reqs) {
			end = len(reqs)
		}
		pending := map[string][]types.WriteRequest{tbl: reqs[start:end]}
		for attempt := 0; len(pending[tbl]) > 0; attempt++ {
			if attempt == 6 {
				return fmt.Errorf("DynamoDB still has %d unprocessed writes for %s", len(pending[tbl]), tbl)
			}
			if attempt > 0 {
				select {
				case <-ctx.Done():
					return ctx.Err()
				case <-time.After(25 * time.Millisecond << (attempt - 1)):
				}
			}
			out, batchErr := d.client.BatchWriteItem(ctx, &dynamodb.BatchWriteItemInput{RequestItems: pending})
			if batchErr != nil {
				return batchErr
			}
			pending = out.UnprocessedItems
		}
	}
	return nil
}

// ProjectTables projects users, jobs, applications, and interviews from snap into
// their dedicated DynamoDB tables, and removes orphaned META projections.
func (d *DynamoBackend) ProjectTables(ctx context.Context, snap snapshot) error {
	now := time.Now().UTC().Format(time.RFC3339)
	batches := map[string][]types.WriteRequest{}
	deleteBatches := map[string][]types.WriteRequest{}
	for _, u := range snap.Users {
		provider := strings.TrimSpace(u.AuthProvider)
		if provider == "" {
			provider = "define"
		}
		tbl := d.usersTable
		pkVal := "USER#" + u.ID
		if u.Role == "recruiter" {
			tbl = d.companiesTable
			pkVal = "COMPANY#" + u.ID
		}
		item := map[string]types.AttributeValue{
			"pk":                  &types.AttributeValueMemberS{Value: pkVal},
			"sk":                  &types.AttributeValueMemberS{Value: "ACCOUNT"},
			"id":                  &types.AttributeValueMemberS{Value: u.ID},
			"name":                &types.AttributeValueMemberS{Value: u.Name},
			"email":               &types.AttributeValueMemberS{Value: strings.ToLower(strings.TrimSpace(u.Email))},
			"role":                &types.AttributeValueMemberS{Value: u.Role},
			"authProvider":        &types.AttributeValueMemberS{Value: provider},
			"verificationPending": &types.AttributeValueMemberBOOL{Value: u.VerificationPending},
			"createdAt":           &types.AttributeValueMemberS{Value: u.CreatedAt},
			"updatedAt":           &types.AttributeValueMemberS{Value: now},
		}
		if strings.TrimSpace(u.Company) != "" {
			item["companyName"] = &types.AttributeValueMemberS{Value: u.Company}
		}
		batches[tbl] = append(batches[tbl], types.WriteRequest{
			PutRequest: &types.PutRequest{Item: item},
		})
	}

	if d.jobsTable != "" {
		currentPKs := make(map[string]struct{}, len(snap.Templates))
		for _, j := range snap.Templates {
			currentPKs["JOB#"+j.ID] = struct{}{}
			batches[d.jobsTable] = append(batches[d.jobsTable], types.WriteRequest{
				PutRequest: &types.PutRequest{Item: buildJobProjectionItem(j, now)},
			})
		}
		existing, scanErr := d.scanProjectionKeys(ctx, d.jobsTable, "JOB#")
		if scanErr != nil {
			if isDynamoAccessDenied(scanErr) {
				log.Printf("orphan cleanup scan skipped for %s: %v", d.jobsTable, scanErr)
			} else {
				return scanErr
			}
		} else if deletes := orphanDeleteRequests(existing, currentPKs, "JOB#"); len(deletes) > 0 {
			deleteBatches[d.jobsTable] = append(deleteBatches[d.jobsTable], deletes...)
		}
	}

	if d.applicationsTable != "" {
		currentPKs := make(map[string]struct{}, len(snap.Candidates))
		for _, c := range snap.Candidates {
			currentPKs["APP#"+c.ID] = struct{}{}
			batches[d.applicationsTable] = append(batches[d.applicationsTable], types.WriteRequest{
				PutRequest: &types.PutRequest{Item: buildApplicationProjectionItem(c, now)},
			})
		}
		existing, scanErr := d.scanProjectionKeys(ctx, d.applicationsTable, "APP#")
		if scanErr != nil {
			if isDynamoAccessDenied(scanErr) {
				log.Printf("orphan cleanup scan skipped for %s: %v", d.applicationsTable, scanErr)
			} else {
				return scanErr
			}
		} else if deletes := orphanDeleteRequests(existing, currentPKs, "APP#"); len(deletes) > 0 {
			deleteBatches[d.applicationsTable] = append(deleteBatches[d.applicationsTable], deletes...)
		}
	}

	if d.interviewsTable != "" {
		appOwner := map[string]string{}
		for _, c := range snap.Candidates {
			appOwner[c.ID] = c.HiringOwnerID
		}
		currentPKs := make(map[string]struct{}, len(snap.Interviews))
		for _, iv := range snap.Interviews {
			currentPKs["INT#"+iv.ID] = struct{}{}
			appID := nonEmpty(iv.ApplicationID, nonEmpty(iv.CandidateRecordID, iv.ID))
			recruiterID := nonEmpty(appOwner[appID], "system")
			batches[d.interviewsTable] = append(batches[d.interviewsTable], types.WriteRequest{
				PutRequest: &types.PutRequest{Item: buildInterviewProjectionItem(iv, recruiterID, appID, now)},
			})
		}
		existing, scanErr := d.scanProjectionKeys(ctx, d.interviewsTable, "INT#")
		if scanErr != nil {
			if isDynamoAccessDenied(scanErr) {
				log.Printf("orphan cleanup scan skipped for %s: %v", d.interviewsTable, scanErr)
			} else {
				return scanErr
			}
		} else if deletes := orphanDeleteRequests(existing, currentPKs, "INT#"); len(deletes) > 0 {
			deleteBatches[d.interviewsTable] = append(deleteBatches[d.interviewsTable], deletes...)
		}
	}

	for tbl, reqs := range batches {
		if err := d.writeDynamoBatch(ctx, tbl, reqs); err != nil {
			return err
		}
	}
	for tbl, reqs := range deleteBatches {
		if err := d.writeDynamoBatch(ctx, tbl, reqs); err != nil {
			if isDynamoAccessDenied(err) {
				log.Printf("orphan cleanup delete skipped for %s: %v", tbl, err)
				continue
			}
			return err
		}
	}
	return nil
}
