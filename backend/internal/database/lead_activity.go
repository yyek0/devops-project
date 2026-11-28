package database

import (
	"context"
	"errors"
	"strconv"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/yyek0/domobeton-website/internal/models"
)

func insertLeadEvent(ctx context.Context, tx pgx.Tx, id int, actor models.LeadActor, action string, oldValue, newValue *string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO lead_events (lead_id, user_id, actor_name, action, old_value, new_value)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, id, actor.UserID, actor.Name, action, oldValue, newValue)
	return err
}

func (db *PostgresDB) CreateManualLead(ctx context.Context, lead models.Lead, actor models.LeadActor) (models.Lead, error) {
	err := pgx.BeginFunc(ctx, db.Pool, func(tx pgx.Tx) error {
		var err error
		lead, err = scanLead(tx.QueryRow(ctx, insertLead+leadColumns,
			lead.Name, lead.Phone, lead.CreatedAt, lead.Project, lead.Source))
		if err != nil {
			return err
		}
		return insertLeadEvent(ctx, tx, lead.ID, actor, "lead_created", nil, &lead.Source)
	})
	return lead, err
}

func (db *PostgresDB) PatchLead(ctx context.Context, id int, patch models.LeadPatch, actor models.LeadActor) (models.Lead, error) {
	var lead models.Lead
	err := pgx.BeginFunc(ctx, db.Pool, func(tx pgx.Tx) error {
		current, err := scanLead(tx.QueryRow(ctx, `SELECT `+leadColumns+` FROM leads WHERE id = $1 FOR NO KEY UPDATE`, id))
		if err != nil {
			return err
		}
		lead = current
		fields := []struct {
			action string
			value  *string
			field  *string
		}{
			{"name_changed", patch.Name, &lead.Name},
			{"phone_changed", patch.Phone, &lead.Phone},
			{"project_changed", patch.Project, &lead.Project},
			{"status_changed", patch.Status, &lead.Status},
		}
		for _, field := range fields {
			if field.value != nil && *field.value != *field.field {
				if err := insertLeadEvent(ctx, tx, id, actor, field.action, field.field, field.value); err != nil {
					return err
				}
				*field.field = *field.value
			}
		}
		if patch.Pinned != nil && *patch.Pinned != lead.Pinned {
			oldValue, newValue := strconv.FormatBool(lead.Pinned), strconv.FormatBool(*patch.Pinned)
			if err := insertLeadEvent(ctx, tx, id, actor, "pinned_changed", &oldValue, &newValue); err != nil {
				return err
			}
			lead.Pinned = *patch.Pinned
		}
		if lead == current {
			return nil
		}
		_, err = tx.Exec(ctx, `
			UPDATE leads SET name = $2, phone = $3,
				project = CASE WHEN $4::text IS NULL THEN project ELSE NULLIF($4, '') END,
				status = $5, pinned = $6
			WHERE id = $1
		`, id, lead.Name, lead.Phone, patch.Project, lead.Status, lead.Pinned)
		return err
	})
	return lead, err
}

func (db *PostgresDB) AddLeadComment(ctx context.Context, id int, text string, actor models.LeadActor) (models.LeadComment, error) {
	comment := models.LeadComment{LeadID: id, UserID: actor.UserID, Author: actor.Name, Text: text}
	err := pgx.BeginFunc(ctx, db.Pool, func(tx pgx.Tx) error {
		err := tx.QueryRow(ctx, `
			INSERT INTO lead_comments (lead_id, user_id, text) VALUES ($1, $2, $3)
			RETURNING id, created_at
		`, id, actor.UserID, text).Scan(&comment.ID, &comment.CreatedAt)
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.ConstraintName == "lead_comments_lead_id_fkey" {
			return ErrLeadNotFound
		}
		if err != nil {
			return err
		}
		return insertLeadEvent(ctx, tx, id, actor, "comment_added", nil, &text)
	})
	return comment, err
}

func (db *PostgresDB) GetLeadComments(ctx context.Context, id int, completedOnly bool) ([]models.LeadComment, error) {
	var comments []models.LeadComment
	err := db.Pool.QueryRow(ctx, `
		SELECT COALESCE((
			SELECT jsonb_agg(to_jsonb(entry) ORDER BY entry.id)
			FROM (
				SELECT c.*, COALESCE(NULLIF(BTRIM(u.name), ''), 'Пользователь #' || c.user_id, 'Telegram-бот') AS author
				FROM lead_comments c LEFT JOIN users u ON u.id = c.user_id
				WHERE c.lead_id = l.id
			) entry
		), '[]'::jsonb)
		FROM leads l WHERE l.id = $1 AND (NOT $2 OR l.status = 'done')
	`, id, completedOnly).Scan(&comments)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrLeadNotFound
	}
	return comments, err
}

func (db *PostgresDB) GetLeadEvents(ctx context.Context, id int, completedOnly bool) ([]models.LeadEvent, error) {
	var events []models.LeadEvent
	err := db.Pool.QueryRow(ctx, `
		SELECT COALESCE((
			SELECT jsonb_agg(to_jsonb(e) ORDER BY e.id DESC) FROM lead_events e WHERE e.lead_id = l.id
		), '[]'::jsonb)
		FROM leads l WHERE l.id = $1 AND (NOT $2 OR l.status = 'done')
	`, id, completedOnly).Scan(&events)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrLeadNotFound
	}
	return events, err
}
