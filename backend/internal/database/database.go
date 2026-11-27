package database

import (
	"context"
	"errors"
	"time"

	_ "github.com/golang-migrate/migrate/v4/database/postgres"
	_ "github.com/golang-migrate/migrate/v4/source/file"

	"github.com/golang-migrate/migrate/v4"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/yyek0/domobeton-website/internal/models"
)

var ErrLeadNotFound = errors.New("not found")

type LeadStorage interface {
	Ping(ctx context.Context) error
	Create(ctx context.Context, lead models.Lead) (int, error)
	GetAll(ctx context.Context) ([]models.Lead, error)
	Get(ctx context.Context, id int) (models.Lead, error)
	UpdateStatus(ctx context.Context, id int, status string) error
	Delete(ctx context.Context, id int) error
}

type Storage interface {
	LeadStorage
	TaskStorage
	UserStorage
}

type PostgresDB struct {
	Pool *pgxpool.Pool
}

func runMigrations(connString string) error {
	// Указываем, где лежат файлы (в папке migrations) и куда подключаться
	m, err := migrate.New(
		"file://migrations",
		connString,
	)
	if err != nil {
		return err
	}

	// Пытаемся накатить все новые миграции (метод Up)
	err = m.Up()

	// Если мы запускаем сервер, а новых миграций нет — это нормальная ситуация,
	// библиотека вернет ErrNoChange. Игнорируем эту "ошибку".
	if err != nil && err != migrate.ErrNoChange {
		return err
	}

	return nil
}

func NewDatabase(ctx context.Context, connString string) (*PostgresDB, error) {
	pool, err := pgxpool.New(ctx, connString)
	if err != nil {
		return nil, err
	}

	return &PostgresDB{
		Pool: pool,
	}, nil
}

func (db *PostgresDB) Ping(ctx context.Context) error {
	if err := db.Pool.Ping(ctx); err != nil {
		return err
	}
	return nil
}

func (db *PostgresDB) Create(ctx context.Context, lead models.Lead) (int, error) {
	sqlQuery := `
		INSERT INTO leads (name, phone, created_at, project, source)
		VALUES ($1, $2, $3, NULLIF($4, ''), $5) RETURNING id
	`

	var id int
	err := db.Pool.QueryRow(ctx, sqlQuery, lead.Name, lead.Phone, lead.CreatedAt, lead.Project, lead.Source).Scan(&id)
	if err != nil {
		return 0, err
	}

	return id, nil
}

func (db *PostgresDB) GetAll(ctx context.Context) ([]models.Lead, error) {
	sqlQuery := `
		SELECT id, name, phone, created_at, COALESCE(project, ''), status, source
		FROM leads
	`
	var leads []models.Lead

	rows, err := db.Pool.Query(ctx, sqlQuery)

	if err != nil {
		return leads, err
	}

	defer rows.Close()
	for rows.Next() {
		var (
			id        int
			name      string
			phone     string
			createdat time.Time
			project   string
			status    string
			source    string
		)

		if err := rows.Scan(
			&id,
			&name,
			&phone,
			&createdat,
			&project,
			&status,
			&source,
		); err != nil {
			// log it
			return leads, err
		}
		leads = append(leads, models.Lead{
			ID:        id,
			Name:      name,
			Phone:     phone,
			CreatedAt: createdat,
			Project:   project,
			Status:    status,
			Source:    source,
		})
	}

	return leads, rows.Err()

}

func (db *PostgresDB) Delete(ctx context.Context, id int) error {
	result, err := db.Pool.Exec(ctx, `DELETE FROM leads WHERE id = $1`, id)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return ErrLeadNotFound
	}
	return nil
}

func (db *PostgresDB) UpdateStatus(ctx context.Context, id int, status string) error {
	result, err := db.Pool.Exec(ctx, `UPDATE leads SET status = $1 WHERE id = $2`, status, id)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return ErrLeadNotFound
	}
	return nil
}

func (db *PostgresDB) Get(ctx context.Context, id int) (models.Lead, error) {
	sqlQuery := `
		SELECT name, phone, created_at, COALESCE(project, ''), status, source
		FROM leads
		WHERE id = $1
	`

	row := db.Pool.QueryRow(ctx, sqlQuery, id)

	var (
		name      string
		phone     string
		createdAt time.Time
		project   string
		status    string
		source    string
	)

	if err := row.Scan(
		&name,
		&phone,
		&createdAt,
		&project,
		&status,
		&source,
	); err != nil {
		return models.Lead{}, err
	}

	return models.Lead{
		ID:        id,
		Name:      name,
		Phone:     phone,
		CreatedAt: createdAt,
		Project:   project,
		Status:    status,
		Source:    source,
	}, nil
}
