package handler

import (
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/yyek0/devops-project/backend/internal/database"
	"github.com/yyek0/devops-project/backend/internal/models"
)

func (h *Handlers) HandlePatchLead(w http.ResponseWriter, r *http.Request) {
	id, err := positiveQueryID(r, "id")
	if err != nil {
		h.respondWithError(w, "Неверный ID заявки", http.StatusBadRequest, err)
		return
	}
	var patch models.LeadPatch
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	if err := decodeJSONBody(r, &patch); err != nil {
		h.respondWithError(w, "Неверный формат данных", http.StatusBadRequest, err)
		return
	}
	if message, err := validateLeadPatch(patch); err != nil {
		h.respondWithError(w, message, http.StatusBadRequest, err)
		return
	}
	lead, err := h.Database.PatchLead(r.Context(), id, patch, authenticatedIdentity(r).leadActor())
	h.respondLeadActivity(w, err, "Не удалось обновить заявку", http.StatusOK, map[string]any{"status": "success", "data": lead})
}

func validateLeadPatch(patch models.LeadPatch) (string, error) {
	if patch.Name == nil && patch.Phone == nil && patch.Project == nil && patch.Status == nil && patch.Pinned == nil {
		return "Укажите поля для обновления", errors.New("empty lead patch")
	}
	if patch.Name != nil {
		*patch.Name = strings.TrimSpace(*patch.Name)
		if err := models.ValidateLeadName(*patch.Name); err != nil {
			return "Проверьте имя заявки", err
		}
	}
	if patch.Phone != nil {
		*patch.Phone = strings.TrimSpace(*patch.Phone)
		if err := models.ValidateLeadPhone(*patch.Phone); err != nil {
			return "Проверьте номер телефона", err
		}
	}
	if patch.Project != nil {
		*patch.Project = strings.TrimSpace(*patch.Project)
		if utf8.RuneCountInString(*patch.Project) > maxLeadProjectLength || strings.ContainsRune(*patch.Project, 0) {
			return "Проверьте название проекта (до 100 символов)", errors.New("invalid lead project")
		}
	}
	if patch.Status != nil && !validLeadStatus(*patch.Status) {
		return "Недопустимый статус заявки", errors.New("invalid lead status")
	}
	return "", nil
}

func validLeadStatus(status string) bool {
	switch status {
	case "new", "contacted", "estimate", "contract", "building", "done":
		return true
	default:
		return false
	}
}

func (h *Handlers) HandleGetLeadComments(w http.ResponseWriter, r *http.Request) {
	id, err := positiveQueryID(r, "lead_id")
	if err != nil {
		h.respondWithError(w, "Неверный ID заявки", http.StatusBadRequest, err)
		return
	}
	comments, err := h.Database.GetLeadComments(r.Context(), id, authenticatedIdentity(r).Role == "accountant")
	h.respondLeadActivity(w, err, "Не удалось получить комментарии", http.StatusOK, comments)
}

func (h *Handlers) HandleCreateLeadComment(w http.ResponseWriter, r *http.Request) {
	id, err := positiveQueryID(r, "lead_id")
	if err != nil {
		h.respondWithError(w, "Неверный ID заявки", http.StatusBadRequest, err)
		return
	}
	var input struct {
		Text string `json:"text"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 32<<10)
	if err := decodeJSONBody(r, &input); err != nil {
		h.respondWithError(w, "Неверный формат комментария", http.StatusBadRequest, err)
		return
	}
	text := strings.TrimSpace(input.Text)
	if text == "" || utf8.RuneCountInString(text) > 4000 || strings.ContainsRune(text, 0) {
		h.respondWithError(w, "Введите комментарий до 4000 символов", http.StatusBadRequest, errors.New("invalid comment text"))
		return
	}
	comment, err := h.Database.AddLeadComment(r.Context(), id, text, authenticatedIdentity(r).leadActor())
	h.respondLeadActivity(w, err, "Не удалось добавить комментарий", http.StatusCreated, comment)
}

func (h *Handlers) HandleGetLeadEvents(w http.ResponseWriter, r *http.Request) {
	id, err := positiveQueryID(r, "lead_id")
	if err != nil {
		h.respondWithError(w, "Неверный ID заявки", http.StatusBadRequest, err)
		return
	}
	events, err := h.Database.GetLeadEvents(r.Context(), id, authenticatedIdentity(r).Role == "accountant")
	h.respondLeadActivity(w, err, "Не удалось получить историю", http.StatusOK, events)
}

func (h *Handlers) respondLeadActivity(w http.ResponseWriter, err error, message string, status int, value any) {
	switch {
	case errors.Is(err, database.ErrLeadNotFound):
		h.respondWithError(w, "Заявка не найдена", http.StatusNotFound, err)
	case err != nil:
		h.respondWithError(w, message, http.StatusInternalServerError, err)
	default:
		writeJSON(w, status, value)
	}
}
