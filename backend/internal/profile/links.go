package profile

import (
	"net/url"
	"strings"

	"defineai-backend/internal/models"
)

// Social links are optional. Only absolute HTTP(S) URLs without credentials
// are accepted, and field sizes are bounded before persistence.
func validProfileURL(value string) bool {
	if len(value) > 240 || strings.ContainsAny(value, "\r\n\t") { return false }
	parsed, err := url.Parse(value)
	return err == nil && parsed.Hostname() != "" && parsed.User == nil &&
		(parsed.Scheme == "https" || parsed.Scheme == "http")
}

func validateProfileLinks(links map[string]string, custom []models.ProfileLink) bool {
	if len(links) > 16 || len(custom) > 10 { return false }
	for label, value := range links {
		if strings.TrimSpace(label) == "" || len(label) > 40 { return false }
		if value != "" && !validProfileURL(value) { return false }
	}
	seen := make(map[string]bool, len(custom))
	for i := range custom {
		item := &custom[i]
		item.Label, item.URL = strings.TrimSpace(item.Label), strings.TrimSpace(item.URL)
		key := strings.ToLower(item.Label)
		if key == "" || len(item.Label) > 40 || seen[key] || !validProfileURL(item.URL) { return false }
		seen[key] = true
	}
	return true
}
