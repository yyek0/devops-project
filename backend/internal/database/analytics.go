package database

import (
	"context"
	_ "embed"
	"time"

	"github.com/yyek0/devops-project/backend/internal/models"
)

//go:embed analytics_query.sql
var analyticsQuery string

func (db *PostgresDB) GetAnalytics(ctx context.Context, firstDay time.Time, days int) (models.Analytics, error) {
	var result models.Analytics
	err := db.Pool.QueryRow(ctx, analyticsQuery, firstDay.Format(time.DateOnly), days).
		Scan(&result.Daily, &result.Sources, &result.Campaigns, &result.Funnel)
	return result, err
}
