package handler

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"net/http"
	"os"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/yyek0/domobeton-website/internal/database"
	"github.com/yyek0/domobeton-website/internal/models"
	"go.uber.org/zap"
)

type Handlers struct {
	Database    database.Storage
	Logger      *zap.Logger
	RelayURL    string
	RelaySecret string
	jwtSecret   []byte
	serviceKey  []byte
}

type ErrorResponse struct {
	Status  string `json:"status"`
	Message string `json:"message"`
	ReqID   string `json:"req_id"`
}

func (h *Handlers) respondWithError(w http.ResponseWriter, userMsg string, statusCode int, realErr error) {
	// 1. Генерим уникальный ID ошибки
	reqID := fmt.Sprintf("REQ-%d", time.Now().UnixNano())

	h.Logger.Error("Сбой при обработке запроса",
		zap.String("req_id", reqID),
		zap.String("user_msg", userMsg),
		zap.Error(realErr),
	)

	response := ErrorResponse{
		Status:  "error",
		Message: userMsg,
		ReqID:   reqID,
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)
	json.NewEncoder(w).Encode(response)
}

func decodeJSONBody(r *http.Request, destination any) error {
	decoder := json.NewDecoder(r.Body)
	if err := decoder.Decode(destination); err != nil {
		return err
	}
	if err := decoder.Decode(new(json.RawMessage)); err != io.EOF {
		return errors.New("expected a single JSON object")
	}
	return nil
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(value)
}

func NewHandler(db database.Storage, lg *zap.Logger, relayURL, relaySecret, jwtSecret string) *Handlers {
	return &Handlers{
		Database:    db,
		Logger:      lg,
		RelayURL:    relayURL,
		RelaySecret: relaySecret,
		jwtSecret:   []byte(jwtSecret),
		serviceKey:  []byte(os.Getenv("SERVICE_KEY")),
	}
}

func (h *Handlers) HandleCheckHealth(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	if err := h.Database.Ping(ctx); err != nil {
		w.WriteHeader(http.StatusServiceUnavailable)
		return
	}
	w.WriteHeader(http.StatusOK)
}

func (h *Handlers) HandleCreateLead(w http.ResponseWriter, r *http.Request) {
	var input struct {
		models.Lead
		Message json.RawMessage `json:"message"`
	}
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		h.respondWithError(w, "Не удалось сохранить заявку", http.StatusBadRequest, err)
		return
	}
	lead := input.Lead

	if err := lead.Validate(); err != nil {
		h.respondWithError(w, "Неверный формат данных", http.StatusBadRequest, err)
		return
	}

	lead.Project = strings.TrimSpace(lead.Project)
	const maxProjectLength = 100
	projectRunes := []rune(lead.Project)
	if len(projectRunes) > maxProjectLength {
		lead.Project = strings.TrimSpace(string(projectRunes[:maxProjectLength]))
	}
	lead.Source = strings.TrimSpace(lead.Source)
	if lead.Source == "" {
		lead.Source = "site"
	}
	if utf8.RuneCountInString(lead.Source) > 50 {
		h.respondWithError(w, "Источник заявки должен содержать не более 50 символов", http.StatusBadRequest, errors.New("lead source exceeds 50 characters"))
		return
	}
	lead.CreatedAt = time.Now()

	id, err := h.Database.Create(r.Context(), lead)
	if err != nil {
		h.respondWithError(w, "Не удалось сохранить заявку", http.StatusInternalServerError, err)
		return
	}

	h.Logger.Info("Заявка успешно создана",
		zap.Int("lead_id", id),
		zap.String("name", lead.Name),
	)

	lead.ID = id

	if sheetsURL := os.Getenv("SHEETS_URL"); sheetsURL != "" {
		go func() {
			var message string
			if len(input.Message) > 0 {
				if err := json.Unmarshal(input.Message, &message); err != nil {
					h.Logger.Warn("sheets: неверный формат сообщения", zap.Error(err))
					return
				}
			}

			body, err := json.Marshal(map[string]any{
				"id":         lead.ID,
				"name":       lead.Name,
				"phone":      lead.Phone,
				"message":    message,
				"project":    lead.Project,
				"created_at": lead.CreatedAt.Format(time.RFC3339),
			})
			if err != nil {
				h.Logger.Warn("sheets: не удалось подготовить заявку", zap.Error(err))
				return
			}

			client := &http.Client{
				Timeout: 10 * time.Second,
			}
			resp, err := client.Post(sheetsURL, "application/json", bytes.NewReader(body))
			if err != nil {
				if cause := errors.Unwrap(err); cause != nil {
					err = cause
				}
				h.Logger.Warn("sheets: не удалось отправить заявку", zap.Error(err))
				return
			}
			if resp.StatusCode != http.StatusOK {
				h.Logger.Warn("sheets: неожиданный статус", zap.Int("status", resp.StatusCode))
			}
			if err := resp.Body.Close(); err != nil {
				h.Logger.Warn("sheets: не удалось закрыть ответ", zap.Error(err))
			}
		}()
	}

	if h.RelayURL != "" {
		go func() {
			phone := lead.Phone
			digits := strings.TrimPrefix(phone, "+")
			if len(digits) == 11 && (digits[0] == '7' || strings.HasPrefix(phone, "8")) {
				phone = fmt.Sprintf("+7 %s %s %s %s", digits[1:4], digits[4:7], digits[7:9], digits[9:11])
			}

			createdAt := lead.CreatedAt.In(time.FixedZone("UTC+5", 5*60*60)).Format("15:04 02.01")
			projectLine := ""
			if lead.Project != "" {
				projectLine = "\n" + html.EscapeString(lead.Project)
			}
			msg := fmt.Sprintf(
				"<b>Заявка %d</b>\n\n<code>%s</code>%s\n<blockquote>%s\n%s</blockquote>",
				lead.ID, html.EscapeString(phone), projectLine, html.EscapeString(lead.Name), createdAt,
			)
			body, _ := json.Marshal(map[string]string{"message": msg})
			req, err := http.NewRequest("POST", h.RelayURL+"/notify", bytes.NewReader(body))
			if err != nil {
				h.Logger.Warn("relay: не удалось создать запрос", zap.Error(err))
				return
			}
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("X-Relay-Secret", h.RelaySecret)
			resp, err := http.DefaultClient.Do(req)
			if err != nil {
				h.Logger.Warn("relay: не удалось отправить запрос", zap.Error(err))
				return
			}
			defer resp.Body.Close()
			if resp.StatusCode != http.StatusOK {
				h.Logger.Warn("relay: неожиданный статус", zap.Int("status", resp.StatusCode))
			}
		}()
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":  "success",
		"message": "Заявка успешно создана",
		"data":    lead,
	})

}

func (h *Handlers) HandleGetAllLeads(w http.ResponseWriter, r *http.Request) {
	leads, err := h.Database.GetAll(r.Context())
	if err != nil {
		h.respondWithError(w, "Не удалось получить все заявки", http.StatusInternalServerError, err)
		return
	}
	if authenticatedIdentity(r).role == "accountant" {
		leads = slices.DeleteFunc(leads, func(lead models.Lead) bool { return lead.Status != "done" })
	}

	h.Logger.Info("Успешно получены все заявки", zap.Int("count", len(leads)))

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	json.NewEncoder(w).Encode(leads)
}

func (h *Handlers) HandleGetLead(w http.ResponseWriter, r *http.Request) {
	idStr := r.URL.Query().Get("id")
	if idStr == "" {
		h.respondWithError(w, "Не передан ID заявки", http.StatusBadRequest, errors.New("empty id query parameter"))
		return
	}

	id, err := strconv.Atoi(idStr)
	if err != nil {
		h.respondWithError(w, "Неверный формат ID", http.StatusBadRequest, err)
		return
	}

	lead, err := h.Database.Get(r.Context(), id)

	if err != nil {
		h.respondWithError(w, "Заявка не найдена", http.StatusNotFound, err)
		return
	}
	if authenticatedIdentity(r).role == "accountant" && lead.Status != "done" {
		h.respondWithError(w, "Заявка не найдена", http.StatusNotFound, database.ErrLeadNotFound)
		return
	}

	h.Logger.Info("Заявка успешно получена", zap.Int("lead_id", id))

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	json.NewEncoder(w).Encode(lead)
}

func (h *Handlers) HandlePatchLead(w http.ResponseWriter, r *http.Request) {
	idStr := r.URL.Query().Get("id")
	if idStr == "" {
		h.respondWithError(w, "Не передан ID заявки", http.StatusBadRequest, errors.New("empty id query parameter"))
		return
	}

	id, err := strconv.Atoi(idStr)
	if err != nil {
		h.respondWithError(w, "Неверный формат ID", http.StatusBadRequest, err)
		return
	}

	var input struct {
		Status string `json:"status"`
	}
	decoder := json.NewDecoder(r.Body)
	if err := decoder.Decode(&input); err != nil {
		h.respondWithError(w, "Неверный формат данных", http.StatusBadRequest, err)
		return
	}
	if err := decoder.Decode(new(json.RawMessage)); err != io.EOF {
		h.respondWithError(w, "Неверный формат данных", http.StatusBadRequest, errors.New("expected a single JSON object"))
		return
	}
	switch input.Status {
	case "new", "contacted", "estimate", "contract", "building", "done":
	default:
		h.respondWithError(w, "Недопустимый статус заявки", http.StatusBadRequest, fmt.Errorf("invalid lead status %q", input.Status))
		return
	}

	err = h.Database.UpdateStatus(r.Context(), id, input.Status)
	switch {
	case errors.Is(err, database.ErrLeadNotFound):
		h.respondWithError(w, "Заявка не найдена", http.StatusNotFound, err)
		return
	case err != nil:
		h.respondWithError(w, "Не удалось обновить статус заявки", http.StatusInternalServerError, err)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]string{"status": "success"})
}

func (h *Handlers) HandleDeleteLead(w http.ResponseWriter, r *http.Request) {
	idStr := r.URL.Query().Get("id")
	if idStr == "" {
		h.respondWithError(w, "Не передан ID заявки", http.StatusBadRequest, errors.New("empty id query parameter"))
		return
	}

	id, err := strconv.Atoi(idStr)
	if err != nil {
		h.respondWithError(w, "Неверный формат ID", http.StatusBadRequest, err)
		return
	}

	err = h.Database.Delete(r.Context(), id)
	switch {
	case errors.Is(err, database.ErrLeadNotFound):
		h.respondWithError(w, "Заявка не найдена", http.StatusNotFound, err)
		return
	case err != nil:
		h.respondWithError(w, "Не удалось удалить заявку", http.StatusInternalServerError, err)
		return
	}

	h.Logger.Info("Заявка успешно удалена", zap.Int("lead_id", id))

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
}
