package handler

import (
	"errors"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/yyek0/devops-project/backend/internal/ai"
	"github.com/yyek0/devops-project/backend/internal/database"
	"github.com/yyek0/devops-project/backend/internal/models"
)

type aiProviderInput struct {
	Name      *string `json:"name"`
	BaseURL   *string `json:"base_url"`
	APIKey    *string `json:"api_key"`
	Model     *string `json:"model"`
	IsDefault *bool   `json:"is_default"`
	IsActive  *bool   `json:"is_active"`
}

func (h *Handlers) readAIProvider(w http.ResponseWriter, r *http.Request, creating bool) (models.AIProviderPatch, bool) {
	var input aiProviderInput
	var patch models.AIProviderPatch
	r.Body = http.MaxBytesReader(w, r.Body, 32<<10)
	if err := decodeJSONBody(r, &input); err != nil {
		h.respondWithError(w, "Неверный формат подключения", http.StatusBadRequest, err)
		return patch, false
	}
	if creating && (input.Name == nil || input.BaseURL == nil || input.Model == nil || input.APIKey == nil || strings.TrimSpace(*input.APIKey) == "") {
		h.respondWithError(w, "Укажите название, адрес API, модель и ключ", http.StatusBadRequest, errors.New("required AI provider fields missing"))
		return patch, false
	}
	if input.Name != nil {
		*input.Name = strings.TrimSpace(*input.Name)
		if *input.Name == "" || utf8.RuneCountInString(*input.Name) > 120 || strings.ContainsRune(*input.Name, 0) {
			h.respondWithError(w, "Укажите название до 120 символов", http.StatusBadRequest, errors.New("invalid AI provider name"))
			return patch, false
		}
	}
	if input.Model != nil {
		*input.Model = strings.TrimSpace(*input.Model)
		if *input.Model == "" || utf8.RuneCountInString(*input.Model) > 200 || strings.ContainsRune(*input.Model, 0) {
			h.respondWithError(w, "Укажите модель до 200 символов", http.StatusBadRequest, errors.New("invalid AI model"))
			return patch, false
		}
	}
	if input.BaseURL != nil {
		address, err := ai.ValidateBaseURL(*input.BaseURL)
		if err != nil {
			h.respondWithError(w, err.Error(), http.StatusBadRequest, err)
			return patch, false
		}
		if len(address) > 2048 {
			h.respondWithError(w, "Адрес API слишком длинный", http.StatusBadRequest, errors.New("oversized AI provider URL"))
			return patch, false
		}
		input.BaseURL = &address
	}
	patch = models.AIProviderPatch{Name: input.Name, BaseURL: input.BaseURL, Model: input.Model, IsDefault: input.IsDefault, IsActive: input.IsActive}
	if input.APIKey != nil && strings.TrimSpace(*input.APIKey) != "" {
		key := strings.TrimSpace(*input.APIKey)
		if len(key) < 5 || len(key) > 4096 || strings.IndexFunc(key, func(char rune) bool { return char < '!' || char > '~' }) >= 0 {
			h.respondWithError(w, "API-ключ должен содержать от 5 до 4096 печатных символов без пробелов", http.StatusBadRequest, errors.New("invalid AI API key format"))
			return patch, false
		}
		encrypted, err := h.AI.EncryptKey(key)
		if err != nil {
			h.respondAIError(w, err)
			return patch, false
		}
		patch.EncryptedKey = &encrypted
	}
	return patch, true
}

func (h *Handlers) respondAIError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, database.ErrAIProviderNotFound):
		h.respondWithError(w, "Подключение не найдено", http.StatusNotFound, err)
	case errors.Is(err, database.ErrAIPromptNotFound):
		h.respondWithError(w, "Версия промпта не найдена", http.StatusNotFound, err)
	case errors.Is(err, database.ErrInactiveAIDefault):
		h.respondWithError(w, "Основное подключение должно быть активным", http.StatusBadRequest, err)
	case errors.Is(err, ai.ErrKeyUnavailable):
		h.respondWithError(w, err.Error(), http.StatusServiceUnavailable, err)
	default:
		h.respondWithError(w, "Не удалось выполнить операцию с нейросетями", http.StatusInternalServerError, err)
	}
}

func (h *Handlers) writeAIProvider(w http.ResponseWriter, provider models.AIProvider, status int) {
	tail, err := h.AI.KeyTail(provider.EncryptedKey)
	if err != nil {
		h.respondAIError(w, err)
		return
	}
	provider.KeyTail = tail
	writeJSON(w, status, provider)
}

func (h *Handlers) HandleGetAIProviders(w http.ResponseWriter, r *http.Request) {
	if r.URL.Query().Has("id") {
		id, ok := h.readAIID(w, r)
		if !ok {
			return
		}
		provider, err := h.Database.GetAIProvider(r.Context(), id)
		if err != nil {
			h.respondAIError(w, err)
			return
		}
		h.writeAIProvider(w, provider, http.StatusOK)
		return
	}
	providers, err := h.Database.ListAIProviders(r.Context())
	if err != nil {
		h.respondAIError(w, err)
		return
	}
	for i := range providers {
		providers[i].KeyTail, err = h.AI.KeyTail(providers[i].EncryptedKey)
		if err != nil {
			h.respondAIError(w, err)
			return
		}
	}
	writeJSON(w, http.StatusOK, providers)
}

func (h *Handlers) HandleCreateAIProvider(w http.ResponseWriter, r *http.Request) {
	patch, ok := h.readAIProvider(w, r, true)
	if !ok {
		return
	}
	provider, err := h.Database.CreateAIProvider(r.Context(), models.AIProvider{
		Name: *patch.Name, BaseURL: *patch.BaseURL, Model: *patch.Model, EncryptedKey: *patch.EncryptedKey,
		IsDefault: patch.IsDefault != nil && *patch.IsDefault, IsActive: patch.IsActive == nil || *patch.IsActive,
	})
	if err != nil {
		h.respondAIError(w, err)
		return
	}
	h.writeAIProvider(w, provider, http.StatusCreated)
}

func (h *Handlers) HandlePatchAIProvider(w http.ResponseWriter, r *http.Request) {
	id, ok := h.readAIID(w, r)
	if !ok {
		return
	}
	patch, ok := h.readAIProvider(w, r, false)
	if !ok {
		return
	}
	provider, err := h.Database.PatchAIProvider(r.Context(), id, patch)
	if err != nil {
		h.respondAIError(w, err)
		return
	}
	h.writeAIProvider(w, provider, http.StatusOK)
}

func (h *Handlers) readAIID(w http.ResponseWriter, r *http.Request) (int, bool) {
	id, err := positiveQueryID(r, "id")
	if err != nil {
		h.respondWithError(w, "Неверный ID", http.StatusBadRequest, err)
		return 0, false
	}
	return id, true
}

func (h *Handlers) HandleDeleteAIProvider(w http.ResponseWriter, r *http.Request) {
	id, ok := h.readAIID(w, r)
	if !ok {
		return
	}
	if err := h.Database.DeleteAIProvider(r.Context(), id); err != nil {
		h.respondAIError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "success"})
}

func (h *Handlers) HandleTestAIProvider(w http.ResponseWriter, r *http.Request) {
	id, ok := h.readAIID(w, r)
	if !ok {
		return
	}
	provider, err := h.Database.GetAIProvider(r.Context(), id)
	if err != nil {
		h.respondAIError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, h.AI.TestProvider(r.Context(), provider))
}

type aiTaskPrompt struct {
	TaskKey       string           `json:"task_key"`
	ActiveVersion *models.AIPrompt `json:"active_version"`
}

func (h *Handlers) HandleGetAIPrompts(w http.ResponseWriter, r *http.Request) {
	taskKey := r.URL.Query().Get("task_key")
	if taskKey != "" && !slices.Contains(models.AITaskKeys[:], taskKey) {
		h.respondWithError(w, "Неизвестная задача нейросети", http.StatusBadRequest, errors.New("invalid AI task"))
		return
	}
	prompts, err := h.Database.ListAIPrompts(r.Context(), taskKey)
	if err != nil {
		h.respondAIError(w, err)
		return
	}
	if taskKey != "" {
		writeJSON(w, http.StatusOK, prompts)
		return
	}
	active := make(map[string]*models.AIPrompt, len(prompts))
	for i := range prompts {
		active[prompts[i].TaskKey] = &prompts[i]
	}
	tasks := make([]aiTaskPrompt, 0, len(models.AITaskKeys))
	for _, key := range models.AITaskKeys {
		tasks = append(tasks, aiTaskPrompt{TaskKey: key, ActiveVersion: active[key]})
	}
	writeJSON(w, http.StatusOK, tasks)
}

func (h *Handlers) HandleCreateAIPrompt(w http.ResponseWriter, r *http.Request) {
	var input struct {
		TaskKey string `json:"task_key"`
		Text    string `json:"text"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 128<<10)
	if err := decodeJSONBody(r, &input); err != nil {
		h.respondWithError(w, "Неверный формат промпта", http.StatusBadRequest, err)
		return
	}
	prompt := strings.TrimSpace(input.Text)
	if !slices.Contains(models.AITaskKeys[:], input.TaskKey) || prompt == "" || utf8.RuneCountInString(prompt) > 20000 || strings.ContainsRune(prompt, 0) {
		h.respondWithError(w, "Выберите задачу и введите промпт до 20 000 символов", http.StatusBadRequest, errors.New("invalid AI prompt"))
		return
	}
	version, err := h.Database.CreateAIPrompt(r.Context(), input.TaskKey, prompt, authenticatedIdentity(r).ID)
	if err != nil {
		h.respondAIError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, version)
}

func (h *Handlers) HandleActivateAIPrompt(w http.ResponseWriter, r *http.Request) {
	id, ok := h.readAIID(w, r)
	if !ok {
		return
	}
	version, err := h.Database.ActivateAIPrompt(r.Context(), id)
	if err != nil {
		h.respondAIError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, version)
}

func (h *Handlers) HandleGetAILogs(w http.ResponseWriter, r *http.Request) {
	params := r.URL.Query()
	limit, offset := 20, 0
	if params.Has("limit") {
		limit, _ = strconv.Atoi(params.Get("limit"))
	}
	if params.Has("offset") {
		value, err := strconv.ParseInt(params.Get("offset"), 10, 32)
		if err != nil {
			offset = -1
		} else {
			offset = int(value)
		}
	}
	if limit < 1 || limit > 100 || offset < 0 {
		h.respondWithError(w, "Проверьте параметры страницы журнала", http.StatusBadRequest, errors.New("invalid AI log pagination"))
		return
	}
	logs, err := h.Database.ListAILogs(r.Context(), limit, offset)
	if err != nil {
		h.respondAIError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, logs)
}
