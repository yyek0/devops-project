package ai

import (
	"bytes"
	"context"
	"crypto/cipher"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/yyek0/devops-project/backend/internal/database"
	"github.com/yyek0/devops-project/backend/internal/models"
	"go.uber.org/zap"
)

type Service struct {
	storage database.AIStorage
	keys    cipher.AEAD
	client  *http.Client
	logger  *zap.Logger
}

func NewService(storage database.AIStorage, encodedKey string, logger *zap.Logger) *Service {
	return &Service{storage: storage, keys: newKeyCipher(encodedKey), client: newHTTPClient(), logger: logger}
}

type Result struct {
	Text       string `json:"-"`
	DurationMS int64  `json:"duration_ms"`
	Status     string `json:"status"`
	Error      string `json:"error,omitempty"`
}

type message struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type chatResponse struct {
	Choices []struct {
		Message message `json:"message"`
	} `json:"choices"`
	Usage struct {
		PromptTokens     *int64 `json:"prompt_tokens"`
		CompletionTokens *int64 `json:"completion_tokens"`
	} `json:"usage"`
}

func (s *Service) TestProvider(ctx context.Context, provider models.AIProvider) Result {
	result, _ := s.execute(ctx, provider, "provider_test", []message{{Role: "user", Content: "Reply with just OK. Are you online?"}}, time.Now())
	return result
}

// Call uses the default connection and the currently active prompt for a channel task.
func (s *Service) Call(ctx context.Context, taskKey, input string) (Result, error) {
	started := time.Now()
	if !slices.Contains(models.AITaskKeys[:], taskKey) {
		return Result{}, errors.New("Неизвестная задача нейросети")
	}
	provider, err := s.storage.GetDefaultAIProvider(ctx)
	if err != nil {
		if errors.Is(err, database.ErrAIProviderNotFound) {
			err = errors.New("Основное подключение не выбрано")
		} else {
			err = errors.New("Не удалось загрузить основное подключение")
		}
		return s.finish(ctx, models.AILog{TaskKey: taskKey}, "", started, err)
	}
	prompt, err := s.storage.GetActiveAIPrompt(ctx, taskKey)
	if err != nil {
		if errors.Is(err, database.ErrAIPromptNotFound) {
			err = errors.New("Для задачи нет активного промпта")
		} else {
			err = errors.New("Не удалось загрузить промпт")
		}
		return s.finish(ctx, models.AILog{ProviderID: &provider.ID, TaskKey: taskKey, Model: provider.Model}, "", started, err)
	}
	return s.execute(ctx, provider, taskKey, []message{{Role: "system", Content: prompt.Text}, {Role: "user", Content: input}}, started)
}

func (s *Service) execute(ctx context.Context, provider models.AIProvider, taskKey string, messages []message, started time.Time) (Result, error) {
	response, err := s.complete(ctx, provider, messages)
	log := models.AILog{ProviderID: &provider.ID, TaskKey: taskKey, Model: provider.Model}
	log.PromptTokens = response.Usage.PromptTokens
	log.CompletionTokens = response.Usage.CompletionTokens
	var text string
	if len(response.Choices) > 0 {
		text = response.Choices[0].Message.Content
	}
	return s.finish(ctx, log, text, started, err)
}

func (s *Service) finish(ctx context.Context, log models.AILog, text string, started time.Time, err error) (Result, error) {
	log.DurationMS = time.Since(started).Milliseconds()
	log.Status = "success"
	if err != nil {
		log.Status, log.Error = "error", err.Error()
	}
	writeContext, cancel := context.WithTimeout(context.WithoutCancel(ctx), 4*time.Second)
	defer cancel()
	if writeErr := s.storage.CreateAILog(writeContext, log); writeErr != nil {
		s.logger.Error("Не удалось записать AI-вызов в журнал", zap.Error(writeErr))
		if err == nil {
			err = errors.New("Не удалось записать вызов в журнал")
			log.Status, log.Error = "error", err.Error()
		}
	}
	return Result{Text: text, DurationMS: log.DurationMS, Status: log.Status, Error: log.Error}, err
}

func (s *Service) complete(ctx context.Context, provider models.AIProvider, messages []message) (chatResponse, error) {
	var result chatResponse
	base, err := ValidateBaseURL(provider.BaseURL)
	if err != nil {
		return result, err
	}
	key, err := s.decryptKey(provider.EncryptedKey)
	if err != nil {
		return result, err
	}
	endpoint, err := url.JoinPath(base, "chat", "completions")
	if err != nil {
		return result, errors.New("Неверный адрес API")
	}
	body, _ := json.Marshal(struct {
		Model    string    `json:"model"`
		Messages []message `json:"messages"`
	}{provider.Model, messages})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return result, errors.New("Не удалось подготовить запрос к API")
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+key)
	response, err := s.client.Do(req)
	if err != nil {
		return result, requestError(err)
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return result, responseError(response.StatusCode)
	}
	const responseLimit = 2 << 20
	payload, err := io.ReadAll(io.LimitReader(response.Body, responseLimit+1))
	if err != nil {
		return result, requestError(err)
	}
	if len(payload) > responseLimit || json.Unmarshal(payload, &result) != nil ||
		len(result.Choices) == 0 || strings.TrimSpace(result.Choices[0].Message.Content) == "" {
		return chatResponse{}, errors.New("Сервис вернул ответ в неподдерживаемом формате")
	}
	return result, nil
}

func requestError(err error) error {
	var netErr net.Error
	switch {
	case errors.Is(err, context.Canceled):
		return errors.New("Запрос отменён")
	case errors.Is(err, context.DeadlineExceeded) || (errors.As(err, &netErr) && netErr.Timeout()):
		return errors.New("Истекло время ожидания ответа от сервиса")
	case errors.Is(err, errNonPublicTarget):
		return errNonPublicTarget
	default:
		return errors.New("Не удалось подключиться к сервису по HTTPS")
	}
}

func responseError(status int) error {
	switch status {
	case http.StatusUnauthorized:
		return errors.New("Сервис не принял API-ключ (HTTP 401)")
	case http.StatusForbidden:
		return errors.New("Сервис запретил доступ. Проверьте API-ключ и доступность сервиса (HTTP 403)")
	case http.StatusNotFound:
		return errors.New("API или модель не найдены (HTTP 404)")
	case http.StatusTooManyRequests:
		return errors.New("Сервис ограничил частоту запросов (HTTP 429)")
	default:
		return fmt.Errorf("Сервис вернул ошибку HTTP %d", status)
	}
}
