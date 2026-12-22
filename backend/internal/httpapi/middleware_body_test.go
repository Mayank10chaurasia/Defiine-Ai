package httpapi

import (
	"bytes"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"

	"defineai-backend/internal/profile"
)

func TestProfileCoverBodyLimit(t *testing.T) {
	s := &Server{}
	handler := s.withMaxBody(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := io.Copy(io.Discard, r.Body); err != nil {
			w.WriteHeader(http.StatusRequestEntityTooLarge)
			return
		}
		w.WriteHeader(http.StatusOK)
	}))
	for _, tc := range []struct {
		path string
		size int
		want int
	}{
		{"/api/profile/files/cover", int(profile.MaxLogoBytes), http.StatusOK},
		{"/api/profile/files/cover", int(profile.MaxLogoBytes)+(64<<10)+1, http.StatusRequestEntityTooLarge},
		{"/api/profile/files/photo", int(profile.MaxLogoBytes), http.StatusOK},
		{"/api/profile", maxRequestBytes+1, http.StatusRequestEntityTooLarge},
	} {
		req := httptest.NewRequest(http.MethodPut, tc.path, bytes.NewReader(make([]byte, tc.size)))
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != tc.want { t.Errorf("%s size %d: got %d, want %d", tc.path,tc.size,rec.Code,tc.want) }
	}
}
