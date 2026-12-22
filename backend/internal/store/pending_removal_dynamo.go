package store

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"time"

	"defineai-backend/internal/models"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
)

// Keep the authoritative snapshot and pending account projections in one
// transaction. As with the existing snapshot store, deploy one writer only.
func (s *Store) persistPendingRemovalLocked(removed []models.StoredUser) error {
	snap := s.buildSnapshotLocked()
	if s.dynamo == nil {
		return s.persistLocalLocked(snap)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	items, err := s.dynamo.pendingRemovalItems(snap, removed)
	if err != nil { return err }
	snapshotPut := items[0].Put
	snapshotPut.ConditionExpression, snapshotPut.ExpressionAttributeValues = snapshotWriteCondition(s.dynamoTimestamp)
	if _, err := s.dynamo.client.TransactWriteItems(ctx, &dynamodb.TransactWriteItemsInput{
		TransactItems: items,
	}); err != nil {
		return fmt.Errorf("remove pending accounts: %w", err)
	}
	s.dynamoTimestamp = snapshotTimestamp(snapshotPut.Item)
	// Cloud state is authoritative. Never restore deleted accounts in memory
	// merely because refreshing the optional local mirror failed.
	if err := s.persistLocalLocked(snap); err != nil {
		log.Printf("pending account cleanup: local mirror refresh failed: %v", err)
	}
	return nil
}

func (d *DynamoBackend) pendingRemovalItems(snap snapshot, removed []models.StoredUser) ([]types.TransactWriteItem, error) {
	if len(removed) == 0 || len(removed) > 99 {
		return nil, fmt.Errorf("invalid pending removal batch size")
	}
	payload, err := json.Marshal(snap)
	if err != nil { return nil, err }
	items := []types.TransactWriteItem{{Put: &types.Put{
		TableName: aws.String(d.tableName),
		Item: map[string]types.AttributeValue{
			"pk": &types.AttributeValueMemberS{Value:"SNAPSHOT"},
			"sk": &types.AttributeValueMemberS{Value:"v1"},
			"payload": &types.AttributeValueMemberS{Value:string(payload)},
			"updatedAt": &types.AttributeValueMemberS{Value:time.Now().UTC().Format(time.RFC3339Nano)},
			"users": &types.AttributeValueMemberN{Value:fmt.Sprintf("%d",len(snap.Users))},
			"templates": &types.AttributeValueMemberN{Value:fmt.Sprintf("%d",len(snap.Templates))},
		},
	}}}
	for _, u := range removed {
		if !u.VerificationPending { return nil, ErrRegistrationVerified }
		table, pk := d.usersTable, "USER#"+u.ID
		if u.Role == "recruiter" { table, pk = d.companiesTable, "COMPANY#"+u.ID }
		items = append(items, types.TransactWriteItem{Delete: &types.Delete{
			TableName: aws.String(table),
			Key: map[string]types.AttributeValue{
				"pk": &types.AttributeValueMemberS{Value:pk},
				"sk": &types.AttributeValueMemberS{Value:"ACCOUNT"},
			},
			ConditionExpression: aws.String("attribute_not_exists(pk) OR verificationPending = :pending"),
			ExpressionAttributeValues: map[string]types.AttributeValue{
				":pending": &types.AttributeValueMemberBOOL{Value:true},
			},
		}})
	}
	return items,nil
}
