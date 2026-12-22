package store

import (
	"context"
	"fmt"
	"os"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/feature/dynamodb/attributevalue"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
	"github.com/internt/ai-interviewer-gateway/internal/models"
)

type DynamoStore struct {
	client *dynamodb.Client
	prefix string
}

func NewDynamoStore(ctx context.Context) (*DynamoStore, error) {
	region := os.Getenv("AWS_REGION")
	if region == "" {
		region = "us-east-1"
	}
	prefix := os.Getenv("DYNAMODB_TABLE_PREFIX")
	if prefix == "" {
		prefix = "interviewer_"
	}

	cfg, err := config.LoadDefaultConfig(ctx, config.WithRegion(region))
	if err != nil {
		return nil, fmt.Errorf("load aws config: %w", err)
	}

	endpoint := os.Getenv("DYNAMODB_ENDPOINT")
	var client *dynamodb.Client
	if endpoint != "" {
		client = dynamodb.NewFromConfig(cfg, func(o *dynamodb.Options) {
			o.BaseEndpoint = aws.String(endpoint)
		})
	} else {
		client = dynamodb.NewFromConfig(cfg)
	}

	return &DynamoStore{client: client, prefix: prefix}, nil
}

func (s *DynamoStore) TableName(suffix string) string {
	return s.prefix + suffix
}

func (s *DynamoStore) Ping(ctx context.Context) error {
	_, err := s.client.DescribeTable(ctx, &dynamodb.DescribeTableInput{
		TableName: aws.String(s.TableName("sessions")),
	})
	return err
}

func (s *DynamoStore) SaveSession(ctx context.Context, sess models.SessionRecord) error {
	item, err := attributevalue.MarshalMap(sess)
	if err != nil {
		return err
	}
	_, err = s.client.PutItem(ctx, &dynamodb.PutItemInput{
		TableName: aws.String(s.TableName("sessions")),
		Item:      item,
	})
	return err
}

func (s *DynamoStore) SaveTurn(ctx context.Context, turn models.TurnRecord) error {
	item, err := attributevalue.MarshalMap(turn)
	if err != nil {
		return err
	}
	_, err = s.client.PutItem(ctx, &dynamodb.PutItemInput{
		TableName: aws.String(s.TableName("turns")),
		Item:      item,
	})
	return err
}

func (s *DynamoStore) SaveTelemetryEvent(ctx context.Context, sessionID string, sample models.TelemetrySample) error {
	item, err := attributevalue.MarshalMap(sample)
	if err != nil {
		return err
	}
	item["session_id"] = &types.AttributeValueMemberS{Value: sessionID}
	_, err = s.client.PutItem(ctx, &dynamodb.PutItemInput{
		TableName: aws.String(s.TableName("telemetry")),
		Item:      item,
	})
	return err
}

func (s *DynamoStore) GetSessionReport(ctx context.Context, sessionID string) (*models.SessionRecord, []models.TurnRecord, error) {
	out, err := s.client.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(s.TableName("sessions")),
		Key: map[string]types.AttributeValue{
			"session_id": &types.AttributeValueMemberS{Value: sessionID},
		},
	})
	if err != nil {
		return nil, nil, err
	}
	if out.Item == nil {
		return nil, nil, fmt.Errorf("session not found")
	}
	var sess models.SessionRecord
	if err := attributevalue.UnmarshalMap(out.Item, &sess); err != nil {
		return nil, nil, err
	}

	turnsOut, err := s.client.Query(ctx, &dynamodb.QueryInput{
		TableName:              aws.String(s.TableName("turns")),
		KeyConditionExpression: aws.String("session_id = :sid"),
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":sid": &types.AttributeValueMemberS{Value: sessionID},
		},
	})
	if err != nil {
		return &sess, nil, err
	}
	var turns []models.TurnRecord
	if err := attributevalue.UnmarshalListOfMaps(turnsOut.Items, &turns); err != nil {
		return &sess, nil, err
	}
	return &sess, turns, nil
}
