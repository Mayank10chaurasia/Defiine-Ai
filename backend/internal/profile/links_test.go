package profile

import (
	"testing"
	"defineai-backend/internal/models"
)

func TestProfileLinksValidation(t *testing.T) {
	if !validateProfileLinks(map[string]string{"linkedin":"https://example.test/profile","github":""},[]models.ProfileLink{{Label:"Portfolio",URL:"https://example.test/work"}}) { t.Fatal("valid links rejected") }
	for _, raw := range []string{"javascript:alert(1)","//example.test","https://user:pass@example.test","https://","https://example.test/\n"} {
		if validateProfileLinks(map[string]string{"website":raw},nil) { t.Fatalf("invalid URL accepted: %q",raw) }
	}
	if validateProfileLinks(nil,[]models.ProfileLink{{Label:"Portfolio",URL:"https://example.test"},{Label:"portfolio",URL:"https://example.test/2"}}) {t.Fatal("duplicate labels accepted")}
	if validateProfileLinks(nil,[]models.ProfileLink{{Label:"",URL:"https://example.test"}}) {t.Fatal("empty custom label accepted")}
}
