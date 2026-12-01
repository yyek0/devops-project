package database

import (
	"context"
	"errors"
	"time"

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
	CreateManualLead(ctx context.Context, lead models.Lead, actor models.LeadActor) (models.Lead, error)
	GetAll(ctx context.Context, query models.LeadQuery) ([]models.Lead, error)
	GetLeadPage(ctx context.Context, query models.LeadQuery) (models.LeadPage, error)
	GetAnalytics(ctx context.Context, firstDay time.Time, days int) (models.Analytics, error)
	GetLeadOverview(ctx context.Context, completedOnly bool, dayStart, dayEnd time.Time) (models.LeadOverview, error)
	FindLeadsByPhone(ctx context.Context, phone string) ([]models.LeadPhoneMatch, error)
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
	AIStorage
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

// Both website submissions and manual creation return the stored lead.
func insertLead(ctx context.Context, conn interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, lead models.Lead) (models.Lead, error) {
	return scanLead(conn.QueryRow(ctx, `
        INSERT INTO leads (name, phone, created_at, project, source, status,
            utm_source, utm_medium, utm_campaign, utm_content, utm_term, yclid, referrer, landing_page, consent_at)
        VALUES ($1, $2, $3, NULLIF($4, ''), $5, 'new', NULLIF($6, ''), NULLIF($7, ''),
            NULLIF($8, ''), NULLIF($9, ''), NULLIF($10, ''), NULLIF($11, ''), NULLIF($12, ''), NULLIF($13, ''), $14)
        RETURNING `+leadColumns, lead.Name, lead.Phone, lead.CreatedAt, lead.Project, lead.Source,
		lead.UTMSource, lead.UTMMedium, lead.UTMCampaign, lead.UTMContent, lead.UTMTerm, lead.YCLID, lead.Referrer, lead.LandingPage, lead.ConsentAt))
}

func (db *PostgresDB) Create(ctx context.Context, lead models.Lead) (int, error) {
	saved, err := insertLead(ctx, db.Pool, lead)
	return saved.ID, err
}

const leadColumns = `id, name, phone, created_at, COALESCE(project, ''), status, source, pinned,
    COALESCE(utm_source, ''), COALESCE(utm_medium, ''), COALESCE(utm_campaign, ''), COALESCE(utm_content, ''),
    COALESCE(utm_term, ''), COALESCE(yclid, ''), COALESCE(referrer, ''), COALESCE(landing_page, '')`

func scanLead(row pgx.Row) (models.Lead, error) {
	var lead models.Lead
	err := row.Scan(&lead.ID, &lead.Name, &lead.Phone, &lead.CreatedAt, &lead.Project, &lead.Status,
		&lead.Source, &lead.Pinned, &lead.UTMSource, &lead.UTMMedium, &lead.UTMCampaign,
		&lead.UTMContent, &lead.UTMTerm, &lead.YCLID, &lead.Referrer, &lead.LandingPage)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.Lead{}, ErrLeadNotFound
	}
	return lead, err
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
