package httpapi

import (
 "strings"
 "testing"
 "defineai-backend/internal/models"
)
func TestCandidateProjectionRedactsPrivateSignalsWithoutMutatingEngineOutput(t *testing.T){
 const signal="private scoring criterion"
 const prompt="Follow-up about private scoring criterion, with examples?"
 const reason="Probe missing rubric signal: "+signal
 f:=&models.ActiveFollowUp{Prompt:prompt,Reason:reason}
 turn:=models.TranscriptTurn{IsFollowUp:true,Question:prompt,FollowUpReason:reason,RubricSignal:signal}
 original:=models.InterviewSession{ActiveFollowUp:f,Turns:[]models.TranscriptTurn{turn}}
 safe:=safeSession(original)
 if strings.Contains(safe.ActiveFollowUp.Prompt,signal)||strings.Contains(safe.Turns[0].Question,signal)||safe.ActiveFollowUp.Reason!=""||safe.Turns[0].RubricSignal!=""{t.Fatal("private criterion exposed")}
 if original.ActiveFollowUp.Prompt!=prompt||original.ActiveFollowUp.Reason!=reason||original.Turns[0].Question!=prompt{t.Fatal("engine output mutated")}
 plain:=&models.ActiveFollowUp{Prompt:"Explain your approach.",Reason:"Other reason"}
 if safeFollowUp(plain).Prompt!=plain.Prompt{t.Fatal("ordinary prompt changed")}
}
