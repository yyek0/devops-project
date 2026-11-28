package handler

import (
	"errors"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/yyek0/domobeton-website/internal/models"
)

var dashboardTimeZone = time.FixedZone("UTC+5", 5*60*60)

var manualLeadSources = map[string]string{
	"phone": "Звонок", "whatsapp": "WhatsApp", "office": "Офис",
	"avito": "Авито", "vk": "VK", "other": "Другое",
}

func phoneDigits(value string) string {
	var digits strings.Builder
	for _, char := range value {
		switch {
		case char >= '0' && char <= '9':
			digits.WriteRune(char)
		case unicode.IsSpace(char), strings.ContainsRune("+-().", char):
		default:
			return ""
		}
	}
	return digits.String()
}

func canonicalPhone(value string) (string, error) {
	digits := phoneDigits(value)
	if !strings.HasPrefix(strings.TrimSpace(value), "+") {
		switch {
		case len(digits) == 11 && digits[0] == '8':
			digits = "7" + digits[1:]
		case len(digits) == 10 && digits[0] == '9':
			digits = "7" + digits
		}
	}
	return digits, models.ValidateLeadPhone("+" + digits)
}

func (h *Handlers) HandleCreateManualLead(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Name    string `json:"name"`
		Phone   string `json:"phone"`
		Project string `json:"project"`
		Source  string `json:"source"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	if err := decodeJSONBody(r, &input); err != nil {
		h.respondWithError(w, "Неверный формат данных", http.StatusBadRequest, err)
		return
	}
	label, ok := manualLeadSources[input.Source]
	if !ok {
		h.respondWithError(w, "Выберите источник заявки", http.StatusBadRequest, errors.New("invalid manual lead source"))
		return
	}
	name := strings.TrimSpace(input.Name)
	if err := models.ValidateLeadName(name); err != nil {
		h.respondWithError(w, "Проверьте имя заявки", http.StatusBadRequest, err)
		return
	}
	digits, err := canonicalPhone(input.Phone)
	if err != nil {
		h.respondWithError(w, "Проверьте номер телефона", http.StatusBadRequest, err)
		return
	}
	project := strings.TrimSpace(input.Project)
	if utf8.RuneCountInString(project) > maxLeadProjectLength || strings.ContainsRune(project, 0) {
		h.respondWithError(w, "Проверьте название проекта (до 100 символов)", http.StatusBadRequest, errors.New("invalid lead project"))
		return
	}
	lead, err := h.Database.CreateManualLead(r.Context(), models.Lead{
		Name: name, Phone: "+" + digits, Project: project, Source: input.Source, CreatedAt: time.Now().UTC(),
	}, authenticatedIdentity(r).leadActor())
	if err != nil {
		h.respondWithError(w, "Не удалось сохранить заявку", http.StatusInternalServerError, err)
		return
	}
	h.notifyLead(lead, label)
	writeJSON(w, http.StatusCreated, map[string]any{"status": "success", "data": lead})
}

func (h *Handlers) HandleCheckLeadPhone(w http.ResponseWriter, r *http.Request) {
	digits, err := canonicalPhone(r.URL.Query().Get("phone"))
	if err != nil {
		h.respondWithError(w, "Проверьте номер телефона", http.StatusBadRequest, err)
		return
	}
	matches, err := h.Database.FindLeadsByPhone(r.Context(), digits)
	if err != nil {
		h.respondWithError(w, "Не удалось проверить номер телефона", http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, matches)
}

func parseLeadQuery(values url.Values, completedOnly bool) (models.LeadQuery, error) {
	search := strings.TrimSpace(values.Get("q"))
	query := models.LeadQuery{Search: search, PhoneDigits: phoneDigits(search), Status: values.Get("status"), CompletedOnly: completedOnly}
	if utf8.RuneCountInString(search) > 100 || strings.ContainsRune(search, 0) {
		return query, errors.New("invalid lead search")
	}
	if query.Status != "" && !validLeadStatus(query.Status) {
		return query, errors.New("invalid lead status filter")
	}
	if values.Has("limit") {
		limit, err := strconv.Atoi(values.Get("limit"))
		if err != nil || limit < 1 || limit > 100 {
			return query, errors.New("expected limit from 1 to 100")
		}
		query.Limit = &limit
	}
	if values.Has("offset") {
		offset, err := strconv.ParseInt(values.Get("offset"), 10, 32)
		if err != nil || offset < 0 {
			return query, errors.New("expected nonnegative offset")
		}
		query.Offset = int(offset)
	}
	return query, nil
}

func (h *Handlers) HandleGetAllLeads(w http.ResponseWriter, r *http.Request) {
	values := r.URL.Query()
	completedOnly := authenticatedIdentity(r).Role == "accountant"
	if values.Get("view") == "overview" {
		now := time.Now().In(dashboardTimeZone)
		midnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, dashboardTimeZone)
		overview, err := h.Database.GetLeadOverview(r.Context(), completedOnly, midnight.UTC(), midnight.AddDate(0, 0, 1).UTC())
		if err != nil {
			h.respondWithError(w, "Не удалось получить сводку", http.StatusInternalServerError, err)
			return
		}
		writeJSON(w, http.StatusOK, overview)
		return
	}
	query, err := parseLeadQuery(values, completedOnly)
	if err != nil {
		h.respondWithError(w, "Неверные параметры списка заявок", http.StatusBadRequest, err)
		return
	}
	leads, err := h.Database.GetAll(r.Context(), query)
	if err != nil {
		h.respondWithError(w, "Не удалось получить заявки", http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, leads)
}
