package database

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/yyek0/devops-project/backend/internal/models"
)

var (
	ErrAIProviderNotFound = errors.New("AI provider not found")
	ErrAIPromptNotFound   = errors.New("AI prompt not found")
	ErrInactiveAIDefault  = errors.New("AI default provider must be active")
)

type AIStorage interface {
	ListAIProviders(ctx context.Context) ([]models.AIProvider, error)
	GetAIProvider(ctx context.Context, id int) (models.AIProvider, error)
	GetDefaultAIProvider(ctx context.Context) (models.AIProvider, error)
	CreateAIProvider(ctx context.Context, provider models.AIProvider) (models.AIProvider, error)
	PatchAIProvider(ctx context.Context, id int, patch models.AIProviderPatch) (models.AIProvider, error)
	DeleteAIProvider(ctx context.Context, id int) error
	ListAIPrompts(ctx context.Context, taskKey string) ([]models.AIPrompt, error)
	GetActiveAIPrompt(ctx context.Context, taskKey string) (models.AIPrompt, error)
	CreateAIPrompt(ctx context.Context, taskKey, text string, createdBy int) (models.AIPrompt, error)
	ActivateAIPrompt(ctx context.Context, id int) (models.AIPrompt, error)
	CreateAILog(ctx context.Context, log models.AILog) error
	ListAILogs(ctx context.Context, limit, offset int) ([]models.AILog, error)
}

const aiProviderColumns = `id, name, base_url, api_key_encrypted, model, is_default, is_active, created_at`

func scanAIProvider(row pgx.Row) (models.AIProvider, error) {
	var p models.AIProvider
	err := row.Scan(&p.ID, &p.Name, &p.BaseURL, &p.EncryptedKey, &p.Model, &p.IsDefault, &p.IsActive, &p.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.AIProvider{}, ErrAIProviderNotFound
	}
	return p, err
}

func (db *PostgresDB) ListAIProviders(ctx context.Context) ([]models.AIProvider, error) {
	rows, err := db.Pool.Query(ctx, `SELECT `+aiProviderColumns+` FROM ai_providers ORDER BY is_default DESC, id`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.AIProvider, error) { return scanAIProvider(row) })
}

func (db *PostgresDB) GetAIProvider(ctx context.Context, id int) (models.AIProvider, error) {
	return scanAIProvider(db.Pool.QueryRow(ctx, `SELECT `+aiProviderColumns+` FROM ai_providers WHERE id = $1`, id))
}

func (db *PostgresDB) GetDefaultAIProvider(ctx context.Context) (models.AIProvider, error) {
	return scanAIProvider(db.Pool.QueryRow(ctx, `SELECT `+aiProviderColumns+` FROM ai_providers WHERE is_default AND is_active`))
}

func (db *PostgresDB) CreateAIProvider(ctx context.Context, provider models.AIProvider) (models.AIProvider, error) {
	if provider.IsDefault && !provider.IsActive {
		return models.AIProvider{}, ErrInactiveAIDefault
	}
	var saved models.AIProvider
	err := pgx.BeginFunc(ctx, db.Pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `LOCK TABLE ai_providers IN SHARE ROW EXCLUSIVE MODE`); err != nil {
			return err
		}
		if provider.IsDefault {
			if _, err := tx.Exec(ctx, `UPDATE ai_providers SET is_default = false WHERE is_default`); err != nil {
				return err
			}
		}
		var err error
		saved, err = scanAIProvider(tx.QueryRow(ctx, `
			INSERT INTO ai_providers (name, base_url, api_key_encrypted, model, is_default, is_active)
			VALUES ($1, $2, $3, $4, $5, $6) RETURNING `+aiProviderColumns,
			provider.Name, provider.BaseURL, provider.EncryptedKey, provider.Model, provider.IsDefault, provider.IsActive))
		return err
	})
	return saved, err
}

func (db *PostgresDB) PatchAIProvider(ctx context.Context, id int, patch models.AIProviderPatch) (models.AIProvider, error) {
	var saved models.AIProvider
	err := pgx.BeginFunc(ctx, db.Pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `LOCK TABLE ai_providers IN SHARE ROW EXCLUSIVE MODE`); err != nil {
			return err
		}
		provider, err := scanAIProvider(tx.QueryRow(ctx, `SELECT `+aiProviderColumns+` FROM ai_providers WHERE id = $1`, id))
		if err != nil {
			return err
		}
		active, primary := provider.IsActive, provider.IsDefault
		if patch.IsActive != nil {
			active = *patch.IsActive
		}
		if patch.IsDefault != nil {
			primary = *patch.IsDefault
			if primary && !active {
				return ErrInactiveAIDefault
			}
		}
		if !active {
			primary = false
		}
		if primary {
			if _, err := tx.Exec(ctx, `UPDATE ai_providers SET is_default = false WHERE is_default AND id <> $1`, id); err != nil {
				return err
			}
		}
		saved, err = scanAIProvider(tx.QueryRow(ctx, `
			UPDATE ai_providers SET name = COALESCE($2, name), base_url = COALESCE($3, base_url),
				api_key_encrypted = COALESCE($4, api_key_encrypted), model = COALESCE($5, model), is_default = $6, is_active = $7
			WHERE id = $1 RETURNING `+aiProviderColumns, id, patch.Name, patch.BaseURL, patch.EncryptedKey, patch.Model, primary, active))
		return err
	})
	return saved, err
}

func (db *PostgresDB) DeleteAIProvider(ctx context.Context, id int) error {
	result, err := db.Pool.Exec(ctx, `DELETE FROM ai_providers WHERE id = $1`, id)
	if err == nil && result.RowsAffected() == 0 {
		return ErrAIProviderNotFound
	}
	return err
}

const aiPromptColumns = `id, task_key, version, text, is_active, created_by, created_at`

func scanAIPrompt(row pgx.Row) (models.AIPrompt, error) {
	var p models.AIPrompt
	err := row.Scan(&p.ID, &p.TaskKey, &p.Version, &p.Text, &p.IsActive, &p.CreatedBy, &p.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.AIPrompt{}, ErrAIPromptNotFound
	}
	return p, err
}

func (db *PostgresDB) ListAIPrompts(ctx context.Context, taskKey string) ([]models.AIPrompt, error) {
	rows, err := db.Pool.Query(ctx, `SELECT `+aiPromptColumns+` FROM ai_prompts
		WHERE ($1 = '' AND is_active) OR task_key = $1 ORDER BY version DESC`, taskKey)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.AIPrompt, error) { return scanAIPrompt(row) })
}

func (db *PostgresDB) GetActiveAIPrompt(ctx context.Context, taskKey string) (models.AIPrompt, error) {
	return scanAIPrompt(db.Pool.QueryRow(ctx, `SELECT `+aiPromptColumns+` FROM ai_prompts WHERE task_key = $1 AND is_active`, taskKey))
}

func (db *PostgresDB) CreateAIPrompt(ctx context.Context, taskKey, text string, createdBy int) (models.AIPrompt, error) {
	var prompt models.AIPrompt
	err := pgx.BeginFunc(ctx, db.Pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `LOCK TABLE ai_prompts IN SHARE ROW EXCLUSIVE MODE`); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `UPDATE ai_prompts SET is_active = false WHERE task_key = $1 AND is_active`, taskKey); err != nil {
			return err
		}
		var err error
		prompt, err = scanAIPrompt(tx.QueryRow(ctx, `
			INSERT INTO ai_prompts (task_key, version, text, is_active, created_by)
			VALUES ($1::text, (SELECT COALESCE(max(version), 0) + 1 FROM ai_prompts WHERE task_key = $1::text), $2, true, $3)
			RETURNING `+aiPromptColumns, taskKey, text, createdBy))
		return err
	})
	return prompt, err
}

func (db *PostgresDB) ActivateAIPrompt(ctx context.Context, id int) (models.AIPrompt, error) {
	var prompt models.AIPrompt
	err := pgx.BeginFunc(ctx, db.Pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `LOCK TABLE ai_prompts IN SHARE ROW EXCLUSIVE MODE`); err != nil {
			return err
		}
		current, err := scanAIPrompt(tx.QueryRow(ctx, `SELECT `+aiPromptColumns+` FROM ai_prompts WHERE id = $1`, id))
		if err != nil {
			return err
		}
		if current.IsActive {
			prompt = current
			return nil
		}
		if _, err := tx.Exec(ctx, `UPDATE ai_prompts SET is_active = false WHERE task_key = $1 AND is_active`, current.TaskKey); err != nil {
			return err
		}
		prompt, err = scanAIPrompt(tx.QueryRow(ctx, `UPDATE ai_prompts SET is_active = true WHERE id = $1 RETURNING `+aiPromptColumns, id))
		return err
	})
	return prompt, err
}

func (db *PostgresDB) CreateAILog(ctx context.Context, log models.AILog) error {
	_, err := db.Pool.Exec(ctx, `
		INSERT INTO ai_logs (provider_id, task_key, model, prompt_tokens, completion_tokens, duration_ms, status, error)
		VALUES ((SELECT id FROM ai_providers WHERE id = $1 FOR KEY SHARE), $2, $3, $4, $5, $6, $7, $8)
	`, log.ProviderID, log.TaskKey, log.Model, log.PromptTokens, log.CompletionTokens, log.DurationMS, log.Status, log.Error)
	return err
}

func (db *PostgresDB) ListAILogs(ctx context.Context, limit, offset int) ([]models.AILog, error) {
	rows, err := db.Pool.Query(ctx, `
		SELECT id, provider_id, task_key, model, prompt_tokens, completion_tokens, duration_ms, status, error, created_at
		FROM ai_logs ORDER BY id DESC LIMIT $1 OFFSET $2
	`, limit, offset)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.AILog, error) {
		var log models.AILog
		err := row.Scan(&log.ID, &log.ProviderID, &log.TaskKey, &log.Model, &log.PromptTokens, &log.CompletionTokens,
			&log.DurationMS, &log.Status, &log.Error, &log.CreatedAt)
		return log, err
	})
}
