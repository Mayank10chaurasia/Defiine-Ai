package store

import (
	"errors"
	"testing"
)

func TestOAuthCannotChangeExistingAccountRole(t *testing.T) {
	for _, provider := range []string{"google", "github"} {
		for _, role := range []string{"candidate", "recruiter"} {
			t.Run(provider+"/"+role, func(t *testing.T) {
				s, err := New("", "oauth-role-test-secret")
				if err != nil {
					t.Fatal(err)
				}
				email := "role-lock@example.test"
				_, original, err := s.RegisterUser("Role Lock", email, "ExamplePassword!", role, "", false)
				if err != nil {
					t.Fatal(err)
				}
				other := "recruiter"
				if role == "recruiter" {
					other = "candidate"
				}
				beforeSessions := len(s.sessions)
				token, _, err := s.UpsertOAuthUserWithProvider("Role Lock", email, other, provider)
				if !errors.Is(err, ErrOAuthRoleMismatch) || token != "" {
					t.Fatalf("expected role mismatch with no token, got %v", err)
				}
				if len(s.sessions) != beforeSessions {
					t.Fatal("mismatched OAuth created a session")
				}
				_, current, err := s.LoginUser(email, "ExamplePassword!")
				if err != nil || current.ID != original.ID || current.Role != role {
					t.Fatalf("existing password account changed: %v", err)
				}
			})
		}
	}
}

func TestOAuthRoleLockPreservesMatchingAccount(t *testing.T) {
	s, err := New("", "oauth-role-test-secret")
	if err != nil {
		t.Fatal(err)
	}
	_, first, err := s.UpsertOAuthUserWithProvider("Role Lock", "matching-role@example.test", "candidate", "google")
	if err != nil {
		t.Fatal(err)
	}
	_, second, err := s.UpsertOAuthUserWithProvider("Role Lock", "MATCHING-ROLE@example.test", "candidate", "google")
	if err != nil || first.ID != second.ID || second.Role != "candidate" {
		t.Fatalf("same-role OAuth should reuse original account: %v", err)
	}
}
