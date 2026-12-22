package store

import (
	"testing"
	"defineai-backend/internal/models"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
)

func TestPendingRemovalTransactionKeys(t *testing.T) {
	d := &DynamoBackend{tableName:"companies", usersTable:"users", companiesTable:"companies"}
	candidate := models.StoredUser{}
	candidate.ID, candidate.Role, candidate.VerificationPending = "one", "candidate", true
	recruiter := models.StoredUser{}
	recruiter.ID, recruiter.Role, recruiter.VerificationPending = "two", "recruiter", true
	items, err := d.pendingRemovalItems(snapshot{}, []models.StoredUser{candidate,recruiter})
	if err != nil || len(items)!=3 { t.Fatalf("unexpected transaction: %v",err) }
	if items[0].Put==nil || aws.ToString(items[0].Put.TableName)!="companies" { t.Fatal("missing snapshot write") }
	for i, want := range []struct{table,pk string}{{"users","USER#one"},{"companies","COMPANY#two"}} {
		del := items[i+1].Delete
		if del==nil || aws.ToString(del.TableName)!=want.table || del.Key["pk"].(*types.AttributeValueMemberS).Value!=want.pk || del.Key["sk"].(*types.AttributeValueMemberS).Value!="ACCOUNT" { t.Fatal("incorrect deletion key") }
		if del.ConditionExpression==nil { t.Fatal("missing pending-account condition") }
	}
	candidate.VerificationPending=false
	if _,err:=d.pendingRemovalItems(snapshot{},[]models.StoredUser{candidate});err!=ErrRegistrationVerified { t.Fatalf("verified account not protected: %v",err) }
}
