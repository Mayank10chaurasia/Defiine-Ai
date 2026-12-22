package integration

import (
 "bytes"
 "context"
 "crypto/rand"
 "encoding/hex"
 "encoding/json"
 "errors"
 "io"
 "net/http"
 "net/http/httptest"
 "net/url"
 "os"
 "path/filepath"
 "strings"
 "testing"
 "time"

 "defineai-backend/internal/httpapi"
 "defineai-backend/internal/mailer"
 "defineai-backend/internal/profile"
 "defineai-backend/internal/store"
 "github.com/aws/aws-sdk-go-v2/aws"
 "github.com/aws/aws-sdk-go-v2/service/dynamodb"
 "github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
)

func optIn(t *testing.T,key string){
 t.Helper()
 if os.Getenv(key)!="1"{t.Skip("explicit staging opt-in required")}
}
func required(t *testing.T,key string)string{
 t.Helper()
 value:=strings.TrimSpace(os.Getenv(key))
 if value==""{t.Fatalf("missing configuration: %s",key)}
 return value
}
func stagingResource(t *testing.T,key string)string{
 t.Helper()
 name:=required(t,key)
 if !strings.HasPrefix(name,"defineai-staging-"){t.Fatalf("%s must identify a dedicated defineai-staging- resource",key)}
 return name
}
func randomID(t *testing.T)string{
 t.Helper()
 value:=make([]byte,16)
 if _,err:=rand.Read(value);err!=nil{t.Fatal("unable to generate test ID")}
 return hex.EncodeToString(value)
}

func TestStagingAWS(t *testing.T){
 optIn(t,"DEFINEAI_STAGING_AWS")
 users:=stagingResource(t,"DEFINEAI_STAGING_USERS_TABLE")
 companies:=stagingResource(t,"DEFINEAI_STAGING_COMPANIES_TABLE")
 snapshot:=stagingResource(t,"DEFINEAI_STAGING_SNAPSHOT_TABLE")
 bucket:=stagingResource(t,"DEFINEAI_STAGING_BUCKET")
 cfg:=store.DynamoConfig{Region:required(t,"AWS_REGION"),TableName:snapshot,UsersTableName:users,CompaniesTableName:companies,AccessKeyID:required(t,"AWS_ACCESS_KEY_ID"),SecretAccessKey:required(t,"AWS_SECRET_ACCESS_KEY"),SessionToken:os.Getenv("AWS_SESSION_TOKEN")}
 ctx,cancel:=context.WithTimeout(context.Background(),90*time.Second);defer cancel()
 awsCfg,err:=store.LoadAWSConfig(ctx,cfg)
 if err!=nil{t.Fatal("AWS configuration failed")}
 client:=dynamodb.NewFromConfig(awsCfg)
 seen:=map[string]bool{}
 for _,table:=range []string{users,companies,snapshot}{
  if seen[table]{continue};seen[table]=true
  t.Run("DynamoDB-"+table,func(t *testing.T){
   id:=randomID(t)
   key:=map[string]types.AttributeValue{"pk":&types.AttributeValueMemberS{Value:"STAGING_CHECK#"+id},"sk":&types.AttributeValueMemberS{Value:"probe"}}
   item:=map[string]types.AttributeValue{"pk":key["pk"],"sk":key["sk"],"payload":&types.AttributeValueMemberS{Value:id}}
   _,err:=client.PutItem(ctx,&dynamodb.PutItemInput{TableName:aws.String(table),Item:item,ConditionExpression:aws.String("attribute_not_exists(pk)")})
   if err!=nil{t.Fatal("conditional test item write failed")}
   t.Cleanup(func(){
    cleanup,cancel:=context.WithTimeout(context.Background(),20*time.Second);defer cancel()
    if _,err:=client.DeleteItem(cleanup,&dynamodb.DeleteItemInput{TableName:aws.String(table),Key:key});err!=nil{t.Error("test item cleanup failed")}
   })
   read,err:=client.GetItem(ctx,&dynamodb.GetItemInput{TableName:aws.String(table),Key:key,ConsistentRead:aws.Bool(true)})
   if err!=nil{t.Fatal("consistent read failed")}
   payload,ok:=read.Item["payload"].(*types.AttributeValueMemberS)
   if !ok||payload.Value!=id{t.Fatal("test payload mismatch")}
  })
 }
 t.Run("PrivateS3",func(t *testing.T){
  blobs,err:=profile.NewS3Blobs(bucket,awsCfg);if err!=nil{t.Fatal("S3 configuration failed")}
  key:="job-images/staging-check/"+randomID(t)+".png"
  // Valid one-pixel PNG; never upload real candidate data.
  payload:=[]byte{137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1,8,6,0,0,0,31,21,196,137,0,0,0,13,73,68,65,84,8,215,99,96,96,96,248,15,0,1,4,1,0,95,229,195,75,0,0,0,0,73,69,78,68,174,66,96,130}
  if err=blobs.Put(ctx,key,bytes.NewReader(payload));err!=nil{t.Fatal("private object upload failed")}
  deleted:=false
  t.Cleanup(func(){
   if deleted{return}
   cleanup,cancel:=context.WithTimeout(context.Background(),20*time.Second);defer cancel()
   if err:=blobs.Delete(cleanup,key);err!=nil{t.Error("test object cleanup failed")}
  })
  file,err:=blobs.Open(ctx,key);if err!=nil{t.Fatal("authenticated object read failed")}
  actual,err:=io.ReadAll(file);file.Close()
  if err!=nil||!bytes.Equal(actual,payload){t.Fatal("object payload mismatch")}
  signed,err:=blobs.PresignDownload(ctx,key,"staging.png","image/png","inline");if err!=nil{t.Fatal("presigned download failed")}
  req,err:=http.NewRequestWithContext(ctx,http.MethodGet,signed,nil);if err!=nil{t.Fatal("invalid download request")}
  transport:=awsCfg.HTTPClient
  if transport==nil{transport=&http.Client{Timeout:15*time.Second}}
  resp,err:=transport.Do(req);if err!=nil{t.Fatal("signed download failed")}
  actual,err=io.ReadAll(io.LimitReader(resp.Body,1024));resp.Body.Close()
  if err!=nil||resp.StatusCode!=200||!bytes.Equal(actual,payload){t.Fatal("signed download payload mismatch")}
  unsigned,err:=url.Parse(signed);if err!=nil{t.Fatal("invalid signed URL")};unsigned.RawQuery=""
  req,err=http.NewRequestWithContext(ctx,http.MethodGet,unsigned.String(),nil);if err!=nil{t.Fatal("invalid unsigned request")}
  resp,err=transport.Do(req);if err!=nil{t.Fatal("unsigned access check failed")};resp.Body.Close()
  if resp.StatusCode!=403{t.Fatalf("expected unsigned access denial; got HTTP %d",resp.StatusCode)}
  if err=blobs.Delete(ctx,key);err!=nil{t.Fatal("delete failed")}
  deleted=true
  if file,err=blobs.Open(ctx,key);!errors.Is(err,profile.ErrNotFound){
   if file!=nil{file.Close()};t.Fatal("deleted object did not return not found (check staging permissions)")
  }
 })
}

func TestStagingSMTP(t *testing.T){
 optIn(t,"DEFINEAI_STAGING_SMTP")
 for _,key:=range []string{"SMTP_HOST","SMTP_USERNAME","SMTP_PASSWORD","SMTP_FROM","PUBLIC_APP_URL"}{required(t,key)}
 recipient:=required(t,"DEFINEAI_STAGING_MAIL_TO")
 sender,err:=mailer.FromEnvironment();if err!=nil||sender==nil{t.Fatal("SMTP configuration failed")}
 notices,ok:=sender.(mailer.ApplicationNoticeSender);if !ok{t.Fatal("application mail transport unavailable")}
 ctx,cancel:=context.WithTimeout(context.Background(),30*time.Second);defer cancel()
 if err:=notices.SendApplicationNotice(ctx,recipient,"[STAGING TEST - no real application]","submitted");err!=nil{t.Fatal("SMTP test message not accepted")}
 t.Log("SMTP accepted test message; verify receipt in the designated test mailbox")
}

func TestStagingOAuthConfiguration(t *testing.T){
 optIn(t,"DEFINEAI_STAGING_OAUTH")
 for _,key:=range []string{"GOOGLE_OAUTH_CLIENT_ID","GOOGLE_OAUTH_CLIENT_SECRET","GOOGLE_OAUTH_REDIRECT_URI","GITHUB_OAUTH_CLIENT_ID","GITHUB_OAUTH_CLIENT_SECRET","GITHUB_OAUTH_REDIRECT_URI"}{required(t,key)}
 google:=httpapi.LoadGoogleOAuthConfig();github:=httpapi.LoadGitHubOAuthConfig()
 if !google.Enabled()||!github.Enabled(){t.Fatal("OAuth disabled or configuration incomplete")}
 st,err:=store.New(filepath.Join(t.TempDir(),"oauth.json"),"");if err!=nil{t.Fatal("isolated OAuth fixture failed")}
 handler:=httpapi.NewServer(st,httpapi.Config{StrictAuth:true,GoogleOAuth:google,GitHubOAuth:github}).Handler()
 for _,p:=range []struct{name,host,id,redirect string}{{"google","accounts.google.com",google.ClientID,google.RedirectURI},{"github","github.com",github.ClientID,github.RedirectURI}}{
  t.Run(p.name,func(t *testing.T){
   callback,err:=url.Parse(p.redirect)
   if err!=nil||callback.Host==""||callback.User!=nil||callback.Path!="/signup"||(callback.Scheme!="https"&&!(callback.Scheme=="http"&&(callback.Hostname()=="localhost"||callback.Hostname()=="127.0.0.1"))){t.Fatal("invalid application callback URI")}
   request:=httptest.NewRequest(http.MethodGet,"/api/auth/"+p.name+"/start?role=existing",nil);rec:=httptest.NewRecorder();handler.ServeHTTP(rec,request)
   var result struct{Configured bool;AuthURL string}
   if rec.Code!=200||json.Unmarshal(rec.Body.Bytes(),&result)!=nil||!result.Configured{t.Fatal("OAuth authorization start failed")}
   target,err:=url.Parse(result.AuthURL)
   if err!=nil||target.Scheme!="https"||target.Hostname()!=p.host||target.User!=nil{t.Fatal("unexpected OAuth provider")}
   q:=target.Query()
   if q.Get("client_id")!=p.id||q.Get("redirect_uri")!=p.redirect||q.Get("state")==""||q.Has("client_secret"){t.Fatal("invalid authorization URL")}
  })
 }
}
