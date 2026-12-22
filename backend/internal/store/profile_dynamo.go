package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"defineai-backend/internal/models"
	"defineai-backend/internal/profile"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
)

// ProfileRepository returns a per-account metadata repository backed by the
// configured DynamoDB table. Existing SNAPSHOT records remain untouched.
func (s *Store) ProfileRepository() profile.Repository {
	if s.dynamo == nil {
		return nil
	}
	return s.dynamo
}

func (d *DynamoBackend) profileTarget(userID, role string) (string, map[string]types.AttributeValue) {
	if role == "recruiter" {
		return d.companiesTable, map[string]types.AttributeValue{
			"pk": &types.AttributeValueMemberS{Value: "COMPANY#" + userID},
			"sk": &types.AttributeValueMemberS{Value: "PROFILE"},
		}
	}
	return d.usersTable, map[string]types.AttributeValue{
		"pk": &types.AttributeValueMemberS{Value: "USER#" + userID},
		"sk": &types.AttributeValueMemberS{Value: "PROFILE"},
	}
}

func (d *DynamoBackend) Get(ctx context.Context, userID, role string) (models.AccountProfile, error) {
	tbl, key := d.profileTarget(userID, role)
	out, err := d.client.GetItem(ctx, &dynamodb.GetItemInput{TableName: aws.String(tbl), Key: key, ConsistentRead: aws.Bool(true)})
	if err != nil {
		return models.AccountProfile{}, err
	}
	if len(out.Item) == 0 {
		// Existing installations may still have profiles under the snapshot table.
		out, err = d.client.GetItem(ctx, &dynamodb.GetItemInput{
			TableName: aws.String(d.tableName),
			Key: map[string]types.AttributeValue{
				"pk": &types.AttributeValueMemberS{Value: "PROFILE#" + userID},
				"sk": &types.AttributeValueMemberS{Value: "ROLE#" + role},
			},
			ConsistentRead: aws.Bool(true),
		})
		if err != nil {
			return models.AccountProfile{}, err
		}
		if len(out.Item) == 0 {
			return models.AccountProfile{}, nil
		}
	}
	attr, ok := out.Item["payload"].(*types.AttributeValueMemberS)
	if !ok {
		return models.AccountProfile{}, errors.New("invalid profile metadata")
	}
	var p models.AccountProfile
	err = json.Unmarshal([]byte(attr.Value), &p)
	return p, err
}

func (d *DynamoBackend) Save(ctx context.Context, userID, role string, p models.AccountProfile) error {
	data, err := json.Marshal(p)
	if err != nil {
		return err
	}
	// Leave headroom below DynamoDB's item limit for keys and metadata.
	if len(data) > 380*1024 {
		return profile.ErrTooLarge
	}
	tbl, item := d.profileTarget(userID, role)
	item["payload"] = &types.AttributeValueMemberS{Value: string(data)}
	item["role"] = &types.AttributeValueMemberS{Value: role}
	item["completed"] = &types.AttributeValueMemberBOOL{Value: p.Completed}
	if p.UpdatedAt != "" {
		item["updatedAt"] = &types.AttributeValueMemberS{Value: p.UpdatedAt}
	}
	if p.Cover != nil {
		item["coverKey"] = &types.AttributeValueMemberS{Value: p.Cover.Key}
	}
	if p.Photo != nil {
		item["photoKey"] = &types.AttributeValueMemberS{Value: p.Photo.Key}
	}
	if p.Resume != nil {
		item["resumeKey"] = &types.AttributeValueMemberS{Value: p.Resume.Key}
	}
	if p.ResumeJSONFile != nil {
		item["resumeJsonKey"] = &types.AttributeValueMemberS{Value: p.ResumeJSONFile.Key}
	}
	if p.ResumeJSON != nil {
		item["resumeSkillsCount"] = &types.AttributeValueMemberN{Value: fmt.Sprintf("%d", len(p.ResumeJSON.Skills))}
		extractedAt := p.UpdatedAt
		if p.ResumeJSONFile != nil && p.ResumeJSONFile.UpdatedAt != "" {
			extractedAt = p.ResumeJSONFile.UpdatedAt
		}
		if extractedAt != "" {
			item["resumeExtractedAt"] = &types.AttributeValueMemberS{Value: extractedAt}
		}
	}
	if p.Logo != nil {
		item["logoKey"] = &types.AttributeValueMemberS{Value: p.Logo.Key}
	}
	if p.Company != nil {
		if p.Company.Industry != "" {
			item["industry"] = &types.AttributeValueMemberS{Value: p.Company.Industry}
		}
		if p.Company.Location != "" {
			item["location"] = &types.AttributeValueMemberS{Value: p.Company.Location}
		}
		if p.Company.Address != "" {
			item["address"] = &types.AttributeValueMemberS{Value: p.Company.Address}
		}
		if p.Company.Website != "" {
			item["website"] = &types.AttributeValueMemberS{Value: p.Company.Website}
		}
		if p.Company.Size != "" {
			item["size"] = &types.AttributeValueMemberS{Value: p.Company.Size}
		}
		if p.Company.Description != "" {
			item["description"] = &types.AttributeValueMemberS{Value: p.Company.Description}
		}
	}
	if p.Candidate != nil {
		if p.Candidate.Headline != "" {
			item["headline"] = &types.AttributeValueMemberS{Value: p.Candidate.Headline}
		}
		if p.Candidate.Location != "" {
			item["location"] = &types.AttributeValueMemberS{Value: p.Candidate.Location}
		}
		if p.Candidate.College != "" {
			item["college"] = &types.AttributeValueMemberS{Value: p.Candidate.College}
		}
		if p.Candidate.Degree != "" {
			item["degree"] = &types.AttributeValueMemberS{Value: p.Candidate.Degree}
		}
		if p.Candidate.School != "" {
			item["school"] = &types.AttributeValueMemberS{Value: p.Candidate.School}
		}
		if p.Candidate.HigherSecondarySchool != "" {
			item["higherSecondarySchool"] = &types.AttributeValueMemberS{Value: p.Candidate.HigherSecondarySchool}
		}
		if p.Candidate.DateOfBirth != "" {
			item["dateOfBirth"] = &types.AttributeValueMemberS{Value: p.Candidate.DateOfBirth}
		}
		if p.Candidate.Address != "" {
			item["address"] = &types.AttributeValueMemberS{Value: p.Candidate.Address}
		}
		item["shareCareerProfile"] = &types.AttributeValueMemberBOOL{Value: p.Candidate.ShareCareerProfile}
		item["shareLinks"] = &types.AttributeValueMemberBOOL{Value: p.Candidate.ShareLinks}
		item["shareDocuments"] = &types.AttributeValueMemberBOOL{Value: p.Candidate.ShareDocuments}
	}
	_, err = d.client.PutItem(ctx, &dynamodb.PutItemInput{TableName: aws.String(tbl), Item: item})
	return err
}
