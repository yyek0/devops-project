package database

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/yyek0/devops-project/backend/internal/models"
)

var ErrTaskNotFound = errors.New("task not found")

type TaskStorage interface {
	CreateTask(ctx context.Context, task models.Task) (models.Task, error)
	GetTasks(ctx context.Context, leadID int) ([]models.Task, error)
	UpdateTaskDone(ctx context.Context, id int, done bool) error
	DeleteTask(ctx context.Context, id int, actor models.LeadActor) error
}

func scanTask(row pgx.Row) (models.Task, error) {
	var task models.Task
	err := row.Scan(&task.ID, &task.LeadID, &task.Text, &task.DueAt, &task.Done, &task.CreatedAt)
	return task, err
}

func (db *PostgresDB) CreateTask(ctx context.Context, task models.Task) (models.Task, error) {
	created, err := scanTask(db.Pool.QueryRow(ctx, `
		INSERT INTO tasks (lead_id, text, due_at)
		VALUES ($1, $2, $3)
		RETURNING id, lead_id, text, due_at, done, created_at
	`, task.LeadID, task.Text, task.DueAt))
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23503" {
		return models.Task{}, ErrLeadNotFound
	}
	return created, err
}

func (db *PostgresDB) GetTasks(ctx context.Context, leadID int) ([]models.Task, error) {
	rows, err := db.Pool.Query(ctx, `
		SELECT id, lead_id, text, due_at, done, created_at
		FROM tasks WHERE lead_id = $1
		ORDER BY due_at ASC NULLS LAST, id ASC
	`, leadID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	tasks := make([]models.Task, 0)
	for rows.Next() {
		task, err := scanTask(rows)
		if err != nil {
			return nil, err
		}
		tasks = append(tasks, task)
	}
	return tasks, rows.Err()
}

func (db *PostgresDB) UpdateTaskDone(ctx context.Context, id int, done bool) error {
	result, err := db.Pool.Exec(ctx, `UPDATE tasks SET done = $1 WHERE id = $2`, done, id)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return ErrTaskNotFound
	}
	return nil
}

func (db *PostgresDB) DeleteTask(ctx context.Context, id int, actor models.LeadActor) error {
	return pgx.BeginFunc(ctx, db.Pool, func(tx pgx.Tx) error {
		// Lock the lead first, in the same order as a cascading lead deletion.
		var parentID int
		err := tx.QueryRow(ctx, `
			SELECT l.id FROM leads l JOIN tasks t ON t.lead_id = l.id
			WHERE t.id = $1 FOR KEY SHARE OF l
		`, id).Scan(&parentID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		var leadID *int
		var text string
		err = tx.QueryRow(ctx, `DELETE FROM tasks WHERE id = $1 RETURNING lead_id, text`, id).Scan(&leadID, &text)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrTaskNotFound
		}
		if err != nil || leadID == nil {
			return err
		}
		return insertLeadEvent(ctx, tx, *leadID, actor, "task_deleted", &text, nil)
	})
}
