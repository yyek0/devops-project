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
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/yyek0/domobeton-website/internal/ai"
	"github.com/yyek0/domobeton-website/internal/database"
	"github.com/yyek0/domobeton-website/internal/models"
	"go.uber.org/zap"
)

type Handlers struct {
	Database    database.Storage
	AI          *ai.Service
	Logger      *zap.Logger
	RelayURL    string
	RelaySecret string
	jwtSecret   []byte
	serviceKey  []byte
}

const maxLeadProjectLength = 100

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
		AI:          ai.NewService(db, os.Getenv("AI_ENCRYPTION_KEY"), lg),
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
		Consent bool            `json:"consent"`
	}
	if err := decodeJSONBody(r, &input); err != nil {
		h.respondWithError(w, "Не удалось сохранить заявку", http.StatusBadRequest, err)
		return
	}
	if !input.Consent {
		h.respondWithError(w, "Подтвердите согласие на обработку персональных данных", http.StatusBadRequest, errors.New("lead consent missing"))
		return
	}
	lead := input.Lead
	lead.Pinned = false

	if err := lead.Validate(); err != nil {
		h.respondWithError(w, "Неверный формат данных", http.StatusBadRequest, err)
		return
	}

	lead.Project = strings.TrimSpace(lead.Project)
	projectRunes := []rune(lead.Project)
	if len(projectRunes) > maxLeadProjectLength {
		lead.Project = strings.TrimSpace(string(projectRunes[:maxLeadProjectLength]))
	}
	for _, field := range []*string{&lead.UTMSource, &lead.UTMMedium, &lead.UTMCampaign, &lead.UTMContent,
		&lead.UTMTerm, &lead.YCLID, &lead.Referrer, &lead.LandingPage} {
		cleaned := strings.TrimSpace(strings.ReplaceAll(*field, "\x00", ""))
		chars := []rune(cleaned)
		if len(chars) > 255 {
			cleaned = string(chars[:255])
		}
		*field = cleaned
	}
	lead.Source = strings.TrimSpace(lead.Source)
	if lead.Source == "" {
		switch {
		case lead.YCLID != "" || strings.EqualFold(lead.UTMSource, "yandex"):
			lead.Source = "yandex_ads"
		case lead.UTMSource != "":
			lead.Source = "ads"
		default:
			lead.Source = "site"
		}
	}
	if utf8.RuneCountInString(lead.Source) > 50 {
		h.respondWithError(w, "Источник заявки должен содержать не более 50 символов", http.StatusBadRequest, errors.New("lead source exceeds 50 characters"))
		return
	}
	lead.CreatedAt = time.Now().UTC()
	lead.ConsentAt = &lead.CreatedAt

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
				h.Logger.Warn("sheets: неожиданный статус", zap.Int("lead_id", lead.ID), zap.Int("status", resp.StatusCode))
			} else {
				h.Logger.Info("sheets: получен успешный ответ", zap.Int("lead_id", lead.ID))
			}
			if err := resp.Body.Close(); err != nil {
				h.Logger.Warn("sheets: не удалось закрыть ответ", zap.Error(err))
			}
		}()
	}

	h.notifyLead(lead, "")
	writeJSON(w, http.StatusCreated, map[string]any{
		"status":  "success",
		"message": "Заявка успешно создана",
		"data":    lead,
	})
}

var relayClient = &http.Client{Timeout: 10 * time.Second}

func (h *Handlers) notifyLead(lead models.Lead, sourceLabel string) {
	var endpoint, secret string
	switch {
	case h.RelayURL != "":
		endpoint = strings.TrimRight(h.RelayURL, "/") + "/notify"
		secret = h.RelaySecret
	case sourceLabel != "":
		// The website sends its own notifications through this same relay route.
		endpoint = "https://domobeton.ru/relay/notify"
	default:
		return
	}
	go func() {
		phone := lead.Phone
		digits := strings.TrimPrefix(phone, "+")
		if len(digits) == 11 && (digits[0] == '7' || strings.HasPrefix(phone, "8")) {
			phone = fmt.Sprintf("+7 %s %s %s %s", digits[1:4], digits[4:7], digits[7:9], digits[9:11])
		}
		createdAt := lead.CreatedAt.In(dashboardTimeZone).Format("15:04 02.01")
		projectLine, sourceLine := "", ""
		if lead.Project != "" {
			projectLine = "\n" + html.EscapeString(lead.Project)
		}
		if sourceLabel != "" {
			sourceLine = "\nИсточник: " + html.EscapeString(sourceLabel)
		}
		message := fmt.Sprintf(
			"<b>Заявка %d</b>\n\n<code>%s</code>%s%s\n<blockquote>%s\n%s</blockquote>",
			lead.ID, html.EscapeString(phone), projectLine, sourceLine, html.EscapeString(lead.Name), createdAt,
		)
		body, _ := json.Marshal(map[string]string{"message": message})
		h.sendLeadNotification(endpoint, secret, lead.ID, body)
	}()
}

func (h *Handlers) sendLeadNotification(endpoint, secret string, leadID int, body []byte) {
	req, err := http.NewRequest(http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		h.Logger.Warn("relay: не удалось создать запрос", zap.Int("lead_id", leadID), zap.Error(err))
		return
	}
	req.Header.Set("Content-Type", "application/json")
	if secret != "" {
		req.Header.Set("X-Relay-Secret", secret)
	}
	resp, err := relayClient.Do(req)
	if err != nil {
		h.Logger.Warn("relay: не удалось отправить запрос", zap.Int("lead_id", leadID), zap.Error(err))
		return
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 8<<10))
	if resp.StatusCode != http.StatusOK {
		h.Logger.Warn("relay: неожиданный статус", zap.Int("lead_id", leadID), zap.Int("status", resp.StatusCode))
		return
	}
	h.Logger.Info("relay: уведомление принято", zap.Int("lead_id", leadID))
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
	if authenticatedIdentity(r).Role == "accountant" && lead.Status != "done" {
		h.respondWithError(w, "Заявка не найдена", http.StatusNotFound, database.ErrLeadNotFound)
		return
	}

	h.Logger.Info("Заявка успешно получена", zap.Int("lead_id", id))

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)

	json.NewEncoder(w).Encode(lead)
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

	writeJSON(w, http.StatusOK, map[string]string{"status": "success"})
}
