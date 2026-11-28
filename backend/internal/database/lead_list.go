package database

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/yyek0/domobeton-website/internal/models"
)

const storedPhoneDigits = `regexp_replace(phone, '[^0-9]', '', 'g')`

func (db *PostgresDB) GetAll(ctx context.Context, query models.LeadQuery) ([]models.Lead, error) {
	rows, err := db.Pool.Query(ctx, `
		SELECT `+leadColumns+` FROM leads
		WHERE (NOT $4 OR status = 'done') AND ($3 = '' OR status = $3)
		  AND ($1 = '' OR strpos(lower(name), lower($1)) > 0
		       OR ($2 <> '' AND strpos(`+storedPhoneDigits+`, $2) > 0))
		ORDER BY pinned DESC, created_at DESC, id DESC
		LIMIT $5 OFFSET $6
	`, query.Search, query.PhoneDigits, query.Status, query.CompletedOnly, query.Limit, query.Offset)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.Lead, error) { return scanLead(row) })
}

func (db *PostgresDB) FindLeadsByPhone(ctx context.Context, phone string) ([]models.LeadPhoneMatch, error) {
	rows, err := db.Pool.Query(ctx, `
		SELECT id, name FROM (SELECT id, name, phone, `+storedPhoneDigits+` AS digits FROM leads) numbers
		WHERE (CASE
			WHEN left(ltrim(phone), 1) <> '+' AND digits ~ '^8[0-9]{10}$' THEN '7' || right(digits, 10)
			WHEN left(ltrim(phone), 1) <> '+' AND digits ~ '^9[0-9]{9}$' THEN '7' || digits
			ELSE digits
		END) = $1
		ORDER BY id DESC
	`, phone)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.LeadPhoneMatch, error) {
		var match models.LeadPhoneMatch
		err := row.Scan(&match.ID, &match.Name)
		return match, err
	})
}

func (db *PostgresDB) GetLeadOverview(ctx context.Context, completedOnly bool, dayStart, dayEnd time.Time) (models.LeadOverview, error) {
	overview := models.LeadOverview{Statuses: make(map[string]int), Upcoming: []models.UpcomingLeadTask{}}
	rows, err := db.Pool.Query(ctx, `
		SELECT status, count(*), count(*) FILTER (WHERE created_at >= $2 AND created_at < $3)
		FROM leads WHERE NOT $1 OR status = 'done' GROUP BY status
	`, completedOnly, dayStart, dayEnd)
	if err != nil {
		return overview, err
	}
	var status string
	var total, today int
	_, err = pgx.ForEachRow(rows, []any{&status, &total, &today}, func() error {
		overview.Statuses[status] = total
		overview.Total += total
		overview.Today += today
		return nil
	})
	if err != nil || completedOnly {
		return overview, err
	}

	rows, err = db.Pool.Query(ctx, `
		SELECT t.id, l.id, l.name, t.text, t.due_at FROM tasks t JOIN leads l ON l.id = t.lead_id
		WHERE NOT t.done AND t.due_at IS NOT NULL ORDER BY t.due_at, t.id
	`)
	if err != nil {
		return overview, err
	}
	overview.Upcoming, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.UpcomingLeadTask, error) {
		var task models.UpcomingLeadTask
		err := row.Scan(&task.ID, &task.LeadID, &task.LeadName, &task.Text, &task.DueAt)
		return task, err
	})
	return overview, err
}
