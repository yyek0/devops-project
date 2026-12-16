package handler

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/yyek0/devops-project/backend/internal/database"
	"github.com/yyek0/devops-project/backend/internal/models"
)

func positiveQueryID(r *http.Request, key string) (int, error) {
	id, err := strconv.ParseInt(r.URL.Query().Get(key), 10, 32)
	if err != nil || id <= 0 {
		return 0, errors.New("expected a positive integer query parameter: " + key)
	}
	return int(id), nil
}

func parseTaskDueAt(value string) (time.Time, error) {
	for _, layout := range []string{time.RFC3339Nano, "2006-01-02T15:04:05", "2006-01-02T15:04"} {
		if dueAt, err := time.Parse(layout, value); err == nil {
			return dueAt.UTC(), nil
		}
	}
	return time.Time{}, errors.New("invalid ISO 8601 due_at")
}

func (h *Handlers) HandleCreateTask(w http.ResponseWriter, r *http.Request) {
	var input struct {
		LeadID int32   `json:"lead_id"`
		Text   string  `json:"text"`
		DueAt  *string `json:"due_at"`
	}
	if err := decodeJSONBody(r, &input); err != nil {
		h.respondWithError(w, "Неверный формат задачи", http.StatusBadRequest, err)
		return
	}
	text := strings.TrimSpace(input.Text)
	if input.LeadID <= 0 || text == "" || strings.ContainsRune(text, 0) {
		h.respondWithError(w, "Укажите ID заявки и текст задачи", http.StatusBadRequest, errors.New("invalid lead_id or task text"))
		return
	}
	task := models.Task{LeadID: int(input.LeadID), Text: text}
	if input.DueAt != nil {
		dueAt, err := parseTaskDueAt(*input.DueAt)
		if err != nil {
			h.respondWithError(w, "Укажите срок в формате ISO 8601", http.StatusBadRequest, err)
			return
		}
		task.DueAt = &dueAt
	}
	created, err := h.Database.CreateTask(r.Context(), task)
	switch {
	case errors.Is(err, database.ErrLeadNotFound):
		h.respondWithError(w, "Заявка не найдена", http.StatusNotFound, err)
	case err != nil:
		h.respondWithError(w, "Не удалось создать задачу", http.StatusInternalServerError, err)
	default:
		writeJSON(w, http.StatusCreated, created)
	}
}

func (h *Handlers) HandleGetTasks(w http.ResponseWriter, r *http.Request) {
	leadID, err := positiveQueryID(r, "lead_id")
	if err != nil {
		h.respondWithError(w, "Неверный ID заявки", http.StatusBadRequest, err)
		return
	}
	if authenticatedIdentity(r).Role == "accountant" {
		lead, err := h.Database.Get(r.Context(), leadID)
		if errors.Is(err, pgx.ErrNoRows) || errors.Is(err, database.ErrLeadNotFound) {
			h.respondWithError(w, "Заявка не найдена", http.StatusNotFound, err)
			return
		}
		if err != nil {
			h.respondWithError(w, "Не удалось получить задачи", http.StatusInternalServerError, err)
			return
		}
		if lead.Status != "done" {
			h.respondWithError(w, "Заявка не найдена", http.StatusNotFound, database.ErrLeadNotFound)
			return
		}
	}
	tasks, err := h.Database.GetTasks(r.Context(), leadID)
	if err != nil {
		h.respondWithError(w, "Не удалось получить задачи", http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, tasks)
}

func (h *Handlers) HandlePatchTask(w http.ResponseWriter, r *http.Request) {
	id, err := positiveQueryID(r, "id")
	if err != nil {
		h.respondWithError(w, "Неверный ID задачи", http.StatusBadRequest, err)
		return
	}
	var input struct {
		Done *bool `json:"done"`
	}
	if err := decodeJSONBody(r, &input); err != nil {
		h.respondWithError(w, "Неверный формат задачи", http.StatusBadRequest, err)
		return
	}
	if input.Done == nil {
		h.respondWithError(w, "Укажите, выполнена ли задача", http.StatusBadRequest, errors.New("missing done value"))
		return
	}
	err = h.Database.UpdateTaskDone(r.Context(), id, *input.Done)
	h.respondTaskMutation(w, err, "Не удалось обновить задачу")
}

func (h *Handlers) HandleDeleteTask(w http.ResponseWriter, r *http.Request) {
	id, err := positiveQueryID(r, "id")
	if err != nil {
		h.respondWithError(w, "Неверный ID задачи", http.StatusBadRequest, err)
		return
	}
	err = h.Database.DeleteTask(r.Context(), id, authenticatedIdentity(r).leadActor())
	h.respondTaskMutation(w, err, "Не удалось удалить задачу")
}

func (h *Handlers) respondTaskMutation(w http.ResponseWriter, err error, errorMessage string) {
	switch {
	case errors.Is(err, database.ErrTaskNotFound):
		h.respondWithError(w, "Задача не найдена", http.StatusNotFound, err)
	case err != nil:
		h.respondWithError(w, errorMessage, http.StatusInternalServerError, err)
	default:
		writeJSON(w, http.StatusOK, map[string]string{"status": "success"})
	}
}
