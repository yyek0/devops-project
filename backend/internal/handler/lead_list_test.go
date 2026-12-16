package handler

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
	"time"

	"github.com/yyek0/devops-project/backend/internal/database"
	"github.com/yyek0/devops-project/backend/internal/models"
	"go.uber.org/zap"
)

type leadListStorage struct {
	database.Storage
	query    models.LeadQuery
	pageRead bool
}

func (s *leadListStorage) GetAll(_ context.Context, query models.LeadQuery) ([]models.Lead, error) {
	s.query = query
	return []models.Lead{{ID: 42}}, nil
}

func (s *leadListStorage) GetLeadPage(_ context.Context, query models.LeadQuery) (models.LeadPage, error) {
	s.query = query
	s.pageRead = true
	return models.LeadPage{Items: []models.Lead{{ID: 42}}, Total: 25, Sources: []string{"site"}}, nil
}

func TestLeadPageFiltersAndLegacyResponse(t *testing.T) {
	storage := &leadListStorage{}
	handler := &Handlers{Database: storage, Logger: zap.NewNop()}
	values := url.Values{
		"view": {"page"}, "q": {"№ 42"}, "status": {"done"}, "source": {"site"}, "sort": {"oldest"},
		"date_from": {"2026-11-30"}, "date_to": {"2026-12-01"}, "limit": {"20"}, "offset": {"20"},
	}
	request := httptest.NewRequest(http.MethodGet, "/api/leads?"+values.Encode(), nil)
	request = request.WithContext(context.WithValue(request.Context(), authIdentityKey{}, authIdentity{User: models.User{Role: "accountant"}}))
	response := httptest.NewRecorder()
	handler.HandleGetAllLeads(response, request)
	if response.Code != http.StatusOK || !storage.pageRead {
		t.Fatalf("page view returned %d: %s", response.Code, response.Body.String())
	}
	var page models.LeadPage
	if err := json.Unmarshal(response.Body.Bytes(), &page); err != nil || len(page.Items) != 1 || page.Total != 25 || len(page.Sources) != 1 {
		t.Fatalf("invalid page response %s: %v", response.Body.String(), err)
	}
	q := storage.query
	if q.Number != 42 || q.Status != "done" || q.Source != "site" || q.Sort != "oldest" || !q.CompletedOnly || q.Offset != 20 || q.Limit == nil || *q.Limit != 20 {
		t.Fatalf("unexpected query: %+v", q)
	}
	if q.From == nil || !q.From.Equal(time.Date(2026, 11, 29, 19, 0, 0, 0, time.UTC)) ||
		q.Before == nil || !q.Before.Equal(time.Date(2026, 12, 1, 19, 0, 0, 0, time.UTC)) {
		t.Fatalf("unexpected date boundaries: %v, %v", q.From, q.Before)
	}

	storage.pageRead = false
	response = httptest.NewRecorder()
	handler.HandleGetAllLeads(response, httptest.NewRequest(http.MethodGet, "/api/leads?q=42&limit=1&sort=oldest", nil))
	var legacy []models.Lead
	if err := json.Unmarshal(response.Body.Bytes(), &legacy); err != nil || response.Code != http.StatusOK || len(legacy) != 1 {
		t.Fatalf("invalid legacy response %d %s: %v", response.Code, response.Body.String(), err)
	}
	if storage.pageRead || storage.query.Number != 0 || storage.query.PhoneDigits != "42" || storage.query.Sort != "" {
		t.Fatalf("legacy request changed semantics: %+v", storage.query)
	}
}

func TestLeadPageRejectsInvalidFilters(t *testing.T) {
	for _, query := range []string{
		"sort=up",
		"date_from=2026-02-29",
		"date_from=2026-12-02&date_to=2026-12-01",
		"source=%00",
	} {
		t.Run(query, func(t *testing.T) {
			storage := &leadListStorage{}
			handler := &Handlers{Database: storage, Logger: zap.NewNop()}
			response := httptest.NewRecorder()
			handler.HandleGetAllLeads(response, httptest.NewRequest(http.MethodGet, "/api/leads?view=page&"+query, nil))
			if response.Code != http.StatusBadRequest || storage.pageRead {
				t.Fatalf("want 400 before storage; received %d %s", response.Code, response.Body.String())
			}
		})
	}
}
