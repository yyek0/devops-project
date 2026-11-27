package database

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/yyek0/domobeton-website/internal/models"
)

var ErrTaskNotFound = errors.New("task not found")

type TaskStorage interface {
	CreateTask(ctx context.Context, task models.Task) (models.Task, error)
	GetTasks(ctx context.Context, leadID int) ([]models.Task, error)
	UpdateTaskDone(ctx context.Context, id int, done bool) error
	DeleteTask(ctx context.Context, id int) error
}

type Storage interface {
	LeadStorage
	TaskStorage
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

func (db *PostgresDB) DeleteTask(ctx context.Context, id int) error {
	result, err := db.Pool.Exec(ctx, `DELETE FROM tasks WHERE id = $1`, id)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return ErrTaskNotFound
	}
	return nil
}
