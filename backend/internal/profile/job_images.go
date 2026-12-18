package profile

import (
 "bytes"
 "context"
 "crypto/rand"
 "encoding/binary"
 "encoding/hex"
 "image"
 "io"
 "net/http"
 "time"
 "defineai-backend/internal/models"
)

const MaxJobImageBytes=5<<20
func jobImageKey(jobID string,img models.JobImage)(string,error){
 if !safeID.MatchString(jobID)||len(img.ID)!=32{return "",ErrInvalid}
 if _,err:=hex.DecodeString(img.ID);err!=nil{return "",ErrInvalid}
 ext:=map[string]string{"image/png":".png","image/jpeg":".jpg","image/webp":".webp"}[img.ContentType]
 if ext==""{return "",ErrFileType}
 return "job-images/"+jobID+"/"+img.ID+ext,nil
}
// WebP is not registered in Go's standard image decoders. Validate its RIFF
// container, static bitstream header and bounded dimensions before storage.
func validStaticWebP(data []byte)bool{
 if len(data)<20||string(data[:4])!="RIFF"||string(data[8:12])!="WEBP"||uint64(binary.LittleEndian.Uint32(data[4:8]))+8!=uint64(len(data)){return false}
 w,h:=0,0
 for i:=12;i<len(data);{
  if i+8>len(data){return false}
  size:=uint64(binary.LittleEndian.Uint32(data[i+4:i+8]))
  end:=uint64(i)+8+size
  if end>uint64(len(data)){return false}
  chunk:=data[i+8:int(end)]
  switch string(data[i:i+4]){
  case "VP8X":
   if len(chunk)!=10||chunk[0]&2!=0{return false}
   cw:=1+int(chunk[4])+int(chunk[5])<<8+int(chunk[6])<<16
   ch:=1+int(chunk[7])+int(chunk[8])<<8+int(chunk[9])<<16
   if cw<1||cw>4096||ch<1||ch>4096{return false}
  case "VP8 ":
   if len(chunk)<10||chunk[0]&1!=0||!bytes.Equal(chunk[3:6],[]byte{0x9d,0x01,0x2a}){return false}
   w=int(binary.LittleEndian.Uint16(chunk[6:8])&0x3fff);h=int(binary.LittleEndian.Uint16(chunk[8:10])&0x3fff)
  case "VP8L":
   if len(chunk)<5||chunk[0]!=0x2f{return false}
   bits:=binary.LittleEndian.Uint32(chunk[1:5]);w=int(bits&0x3fff)+1;h=int((bits>>14)&0x3fff)+1
  case "ANIM","ANMF":return false
  }
  i=int(end+size%2);if i>len(data){return false}
 }
 return w>0&&w<=4096&&h>0&&h<=4096
}
func(s *Service) PutJobImage(ctx context.Context,jobID string,slot int,name string,src io.Reader)(models.JobImage,error){
 if slot<1||slot>4||!safeID.MatchString(jobID){return models.JobImage{},ErrInvalid}
 data,err:=io.ReadAll(io.LimitReader(src,MaxJobImageBytes+1));if err!=nil{return models.JobImage{},err}
 if len(data)>MaxJobImageBytes{return models.JobImage{},ErrTooLarge}
 mime:=http.DetectContentType(data)
 switch mime{
 case "image/png","image/jpeg":
  cfg,_,err:=image.DecodeConfig(bytes.NewReader(data));if err!=nil||cfg.Width<1||cfg.Width>4096||cfg.Height<1||cfg.Height>4096{return models.JobImage{},ErrFileType}
 case "image/webp":
  if !validStaticWebP(data){return models.JobImage{},ErrFileType}
 default:return models.JobImage{},ErrFileType
 }
 id:=make([]byte,16);if _,err=rand.Read(id);err!=nil{return models.JobImage{},err}
 img:=models.JobImage{Slot:slot,ID:hex.EncodeToString(id),Name:cleanFilename(name,mime),ContentType:mime,Size:int64(len(data)),UpdatedAt:time.Now().UTC().Format(time.RFC3339)}
 key,err:=jobImageKey(jobID,img);if err!=nil{return models.JobImage{},err}
 if err=s.blobs.Put(ctx,key,bytes.NewReader(data));err!=nil{return models.JobImage{},err}
 return img,nil
}
func(s *Service) OpenJobImage(ctx context.Context,jobID string,img models.JobImage)(io.ReadSeekCloser,error){
 key,err:=jobImageKey(jobID,img);if err!=nil{return nil,err};return s.blobs.Open(ctx,key)
}
func(s *Service) CleanupJobImage(jobID string,img models.JobImage){
 if key,err:=jobImageKey(jobID,img);err==nil{s.cleanup(key)}
}
