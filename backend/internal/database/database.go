package database

import (
	"context"
	"errors"

	_ "github.com/golang-migrate/migrate/v4/database/postgres"
	_ "github.com/golang-migrate/migrate/v4/source/file"

	"github.com/golang-migrate/migrate/v4"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/yyek0/domobeton-website/internal/models"
)

var ErrLeadNotFound = errors.New("not found")

type LeadStorage interface {
	Ping(ctx context.Context) error
	Create(ctx context.Context, lead models.Lead) (int, error)
	GetAll(ctx context.Context) ([]models.Lead, error)
	Get(ctx context.Context, id int) (models.Lead, error)
	PatchLead(ctx context.Context, id int, patch models.LeadPatch, actor models.LeadActor) (models.Lead, error)
	Delete(ctx context.Context, id int) error
	GetLeadComments(ctx context.Context, id int, completedOnly bool) ([]models.LeadComment, error)
	AddLeadComment(ctx context.Context, id int, text string, actor models.LeadActor) (models.LeadComment, error)
	GetLeadEvents(ctx context.Context, id int, completedOnly bool) ([]models.LeadEvent, error)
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

const leadColumns = `id, name, phone, created_at, COALESCE(project, ''), status, source, pinned`

func scanLead(row pgx.Row) (models.Lead, error) {
	var lead models.Lead
	err := row.Scan(&lead.ID, &lead.Name, &lead.Phone, &lead.CreatedAt, &lead.Project, &lead.Status, &lead.Source, &lead.Pinned)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.Lead{}, ErrLeadNotFound
	}
	return lead, err
}

func (db *PostgresDB) GetAll(ctx context.Context) ([]models.Lead, error) {
	rows, err := db.Pool.Query(ctx, `SELECT `+leadColumns+` FROM leads ORDER BY pinned DESC, created_at DESC, id DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var leads []models.Lead
	for rows.Next() {
		lead, err := scanLead(rows)
		if err != nil {
			return nil, err
		}
		leads = append(leads, lead)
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

func (db *PostgresDB) Get(ctx context.Context, id int) (models.Lead, error) {
	return scanLead(db.Pool.QueryRow(ctx, `SELECT `+leadColumns+` FROM leads WHERE id = $1`, id))
}
