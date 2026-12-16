package ai

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/netip"
	"strings"
	"testing"

	"github.com/yyek0/devops-project/backend/internal/database"
	"github.com/yyek0/devops-project/backend/internal/models"
	"go.uber.org/zap"
)

type recordedStorage struct {
	database.AIStorage
	provider models.AIProvider
	prompt   models.AIPrompt
	logs     []models.AILog
}

func (s *recordedStorage) GetDefaultAIProvider(context.Context) (models.AIProvider, error) {
	return s.provider, nil
}

func (s *recordedStorage) GetActiveAIPrompt(context.Context, string) (models.AIPrompt, error) {
	return s.prompt, nil
}

func (s *recordedStorage) CreateAILog(_ context.Context, log models.AILog) error {
	s.logs = append(s.logs, log)
	return nil
}

type testTransport func(*http.Request) (*http.Response, error)

func (f testTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func testingService(storage database.AIStorage) *Service {
	key := base64.StdEncoding.EncodeToString([]byte(strings.Repeat("x", 32)))
	return NewService(storage, key, zap.NewNop())
}

func TestProviderKeyUsesFreshNonceAndAuthenticatesCiphertext(t *testing.T) {
	service := testingService(nil)
	const key = "dummy-provider-key-A413"
	first, err := service.EncryptKey(key)
	if err != nil {
		t.Fatal(err)
	}
	second, err := service.EncryptKey(key)
	if err != nil || first == second {
		t.Fatal("expected a distinct ciphertext for the same key")
	}
	if tail, err := service.KeyTail(first); err != nil || tail != "A413" {
		t.Fatal("expected only the last four characters from the encrypted key")
	}
	tampered, err := base64.RawStdEncoding.DecodeString(first)
	if err != nil {
		t.Fatal(err)
	}
	tampered[len(tampered)-1] ^= 1
	if _, err := service.KeyTail(base64.RawStdEncoding.EncodeToString(tampered)); err == nil {
		t.Fatal("tampered ciphertext was accepted")
	}
}

func TestCallUsesDefaultConnectionAndActivePrompt(t *testing.T) {
	storage := &recordedStorage{prompt: models.AIPrompt{Text: "Use the current prompt"}}
	service := testingService(storage)
	const key = "dummy-provider-key-A413"
	ciphertext, err := service.EncryptKey(key)
	if err != nil {
		t.Fatal(err)
	}
	storage.provider = models.AIProvider{ID: 3, BaseURL: "https://provider.example/v1", EncryptedKey: ciphertext, Model: "stub-model"}
	service.client.Transport = testTransport(func(r *http.Request) (*http.Response, error) {
		if r.Method != "POST" || r.URL.Path != "/v1/chat/completions" || r.Header.Get("Authorization") != "Bearer "+key {
			t.Fatal("unexpected provider request")
		}
		var request struct {
			Model    string    `json:"model"`
			Messages []message `json:"messages"`
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil || request.Model != "stub-model" || len(request.Messages) != 2 ||
			request.Messages[0] != (message{Role: "system", Content: "Use the current prompt"}) ||
			request.Messages[1] != (message{Role: "user", Content: "example input"}) {
			t.Fatal("active prompt or task input not used")
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(`
			{"choices":[{"message":{"content":"OK"}}],"usage":{"prompt_tokens":4,"completion_tokens":1}}`))}, nil
	})
	result, err := service.Call(context.Background(), "lead_analysis", "example input")
	if err != nil || result.Status != "success" || result.Text != "OK" || len(storage.logs) != 1 {
		t.Fatalf("unexpected AI result or log: %+v, %v", result, err)
	}
	log := storage.logs[0]
	if log.TaskKey != "lead_analysis" || log.ProviderID == nil || *log.ProviderID != 3 ||
		log.PromptTokens == nil || *log.PromptTokens != 4 || log.CompletionTokens == nil || *log.CompletionTokens != 1 {
		t.Fatalf("unexpected logged usage: %+v", log)
	}
	service.client.Transport = testTransport(func(*http.Request) (*http.Response, error) {
		return &http.Response{StatusCode: 401, Body: io.NopCloser(strings.NewReader(key))}, nil
	})
	result = service.TestProvider(context.Background(), storage.provider)
	if result.Status != "error" || !strings.Contains(result.Error, "401") || strings.Contains(result.Error, key) || len(storage.logs) != 2 ||
		storage.logs[1].TaskKey != "provider_test" || storage.logs[1].Error != result.Error {
		t.Fatal("provider rejection was not logged and reported safely")
	}
}

func TestProviderAddressesRejectNonPublicDestinations(t *testing.T) {
	for _, address := range []string{"127.0.0.1", "169.254.169.254", "10.1.2.3", "100.64.0.1", "::ffff:127.0.0.1", "fd00::1", "64:ff9b::a00:1"} {
		if publicIP(netip.MustParseAddr(address)) {
			t.Errorf("accepted non-public address %s", address)
		}
	}
	for _, address := range []string{"http://example.com/v1", "https://127.0.0.1/v1", "https://key@example.com/v1", "https://example.com/v1?token=key"} {
		if _, err := ValidateBaseURL(address); err == nil {
			t.Errorf("accepted invalid API URL %s", address)
		}
	}
	if value, err := ValidateBaseURL("https://provider.example/v1/"); err != nil || value != "https://provider.example/v1" {
		t.Fatal("valid API base path was not preserved")
	}
}
