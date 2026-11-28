package models

import "time"

var AITaskKeys = [...]string{"avito_message", "call_summary", "vk_reply", "lead_analysis"}

type AIProvider struct {
	ID           int       `json:"id"`
	Name         string    `json:"name"`
	BaseURL      string    `json:"base_url"`
	EncryptedKey string    `json:"-"`
	KeyTail      string    `json:"key_tail"`
	Model        string    `json:"model"`
	IsDefault    bool      `json:"is_default"`
	IsActive     bool      `json:"is_active"`
	CreatedAt    time.Time `json:"created_at"`
}

type AIProviderPatch struct {
	Name         *string
	BaseURL      *string
	EncryptedKey *string
	Model        *string
	IsDefault    *bool
	IsActive     *bool
}

type AIPrompt struct {
	ID        int       `json:"id"`
	TaskKey   string    `json:"task_key"`
	Version   int       `json:"version"`
	Text      string    `json:"text"`
	IsActive  bool      `json:"is_active"`
	CreatedBy *int      `json:"created_by"`
	CreatedAt time.Time `json:"created_at"`
}

type AILog struct {
	ID               int       `json:"id"`
	ProviderID       *int      `json:"provider_id"`
	TaskKey          string    `json:"task_key"`
	Model            string    `json:"model"`
	PromptTokens     *int64    `json:"prompt_tokens"`
	CompletionTokens *int64    `json:"completion_tokens"`
	DurationMS       int64     `json:"duration_ms"`
	Status           string    `json:"status"`
	Error            string    `json:"error,omitempty"`
	CreatedAt        time.Time `json:"created_at"`
}
