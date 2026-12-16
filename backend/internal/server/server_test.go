package server

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/yyek0/devops-project/backend/internal/database"
	"github.com/yyek0/devops-project/backend/internal/handler"
	"github.com/yyek0/devops-project/backend/internal/models"
	"go.uber.org/zap"
)

type storage struct {
	database.Storage
	err   error
	saved []models.Lead
}

func (s *storage) Ping(context.Context) error { return s.err }
func (s *storage) Create(_ context.Context, l models.Lead) (int, error) {
	if s.err != nil {
		return 0, s.err
	}
	s.saved = append(s.saved, l)
	return 7, nil
}

func TestAPI(t *testing.T) {
	db := &storage{}
	api := NewServer(&handler.Handlers{Database: db, Logger: zap.NewNop()}).Router()
	get := func(method, path, body string, want int) string {
		t.Helper()
		w := httptest.NewRecorder()
		api.ServeHTTP(w, httptest.NewRequest(method, path, strings.NewReader(body)))
		if w.Code != want {
			t.Fatalf("%s %s: got %d, want %d", method, path, w.Code, want)
		}
		return w.Body.String()
	}
	get("GET", "/health", "", http.StatusOK)
	get("GET", "/api/health", "", 200)
	const valid = `{"name":"Anna","phone":"+70000000000","consent":true}`
	for _, body := range []string{"{", valid + valid, `{"name":"Anna","phone":"+70000000000"}`, `{"name":"Anna","phone":"x","consent":true}`} {
		get("POST", "/api/leads", body, 400)
	}
	if len(db.saved) != 0 {
		t.Fatal("invalid lead saved")
	}
	body := get("POST", "/api/leads", valid, 201)
	if !strings.Contains(body, `"id":7`) || len(db.saved) != 1 || db.saved[0].ConsentAt == nil {
		t.Fatal(body)
	}
	db.err = errors.New("offline")
	get("GET", "/health", "", 503)
	get("POST", "/api/leads", valid, 500)
	for range 2 {
		metrics := get("GET", "/metrics", "", 200)
		for _, line := range []string{`leads_http_requests_total{code="400"} 4`, `leads_http_requests_total{code="503"} 1`, "leads_http_duration_seconds_count 9"} {
			if !strings.Contains(metrics, line) {
				t.Fatal(metrics)
			}
		}
	}
}
