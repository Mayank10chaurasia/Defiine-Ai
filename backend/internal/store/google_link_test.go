package store

import (
	"errors"
	"path/filepath"
	"testing"
	"time"
)

func TestGoogleLinkPreservesPasswordRoleAndIdentity(t *testing.T) {
	path := filepath.Join(t.TempDir(), "store.json")
	st, err := New(path, "google-link-secret")
	if err != nil {
		t.Fatal(err)
	}
	email := "link-test@example.test"
	password := "ExamplePassword!"
	_, original, err := st.RegisterUser("Link user", email, password, "recruiter", "Test Company", false)
	if err != nil {
		t.Fatal(err)
	}
	var sessionID string
	for id, sess := range st.sessions {
		if sess.UserID == original.ID {
			sessionID = id
			break
		}
	}
	if sessionID == "" {
		t.Fatal("no registration session")
	}
	if _, _, err = st.UpsertGoogleOAuthUser("Link user", email, "existing", "google-sub-1", true); !errors.Is(err, ErrGoogleLinkRequired) {
		t.Fatalf("silent link allowed: %v", err)
	}
	if _, err = st.LinkGoogleAccount(original.ID, sessionID, "other@example.test", "google-sub-1"); !errors.Is(err, ErrGoogleLinkConflict) {
		t.Fatalf("mismatched email accepted: %v", err)
	}
	linked, err := st.LinkGoogleAccount(original.ID, sessionID, email, "google-sub-1")
	if err != nil || linked.ID != original.ID || !linked.GoogleConnected || !linked.HasPassword || linked.Role != original.Role || linked.AuthProvider != original.AuthProvider {
		t.Fatalf("incorrect link: %+v %v", linked, err)
	}
	if _, err = st.LinkGoogleAccount(original.ID, sessionID, email, "another-sub"); !errors.Is(err, ErrGoogleLinkConflict) {
		t.Fatalf("relink to different subject allowed: %v", err)
	}
	_, second, err := st.RegisterUser("Other user", "other@example.test", password, "candidate", "", false)
	if err != nil {
		t.Fatal(err)
	}
	var secondSession string
	for id, sess := range st.sessions {
		if sess.UserID == second.ID {
			secondSession = id
			break
		}
	}
	if _, err = st.LinkGoogleAccount(second.ID, secondSession, second.Email, "google-sub-1"); !errors.Is(err, ErrGoogleLinkConflict) {
		t.Fatalf("subject reused: %v", err)
	}
	if _, err = st.LinkGoogleAccount(second.ID, sessionID, second.Email, "other-sub"); !errors.Is(err, ErrRecentAuthentication) {
		t.Fatalf("cross-session link accepted: %v", err)
	}
	sess := st.sessions[secondSession]
	sess.CreatedAt = time.Now().Add(-16 * time.Minute).UTC().Format(time.RFC3339)
	st.sessions[secondSession] = sess
	if _, err = st.LinkGoogleAccount(second.ID, secondSession, second.Email, "other-sub"); !errors.Is(err, ErrRecentAuthentication) {
		t.Fatalf("stale session accepted: %v", err)
	}
	// Restart proves stable provider identity and password were persisted.
	st, err = New(path, "google-link-secret")
	if err != nil {
		t.Fatal(err)
	}
	_, user, err := st.UpsertGoogleOAuthUser("Link user", "changed@example.test", "existing", "google-sub-1", false)
	if err != nil || user.ID != original.ID || user.Email != email || user.Role != original.Role || user.AuthProvider != original.AuthProvider || !user.HasPassword {
		t.Fatalf("stable subject login failed: %+v %v", user, err)
	}
	if _, _, err = st.LoginUser(email, password); err != nil {
		t.Fatal("password login lost", err)
	}
	if _, _, err = st.UpsertGoogleOAuthUser("Link user", email, "existing", "different-sub", true); !errors.Is(err, ErrGoogleLinkConflict) {
		t.Fatalf("wrong subject accepted: %v", err)
	}
}
