package database

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/yyek0/devops-project/backend/internal/models"
)

func (db *PostgresDB) ListUsers(ctx context.Context) ([]models.ManagedUser, error) {
	rows, err := db.Pool.Query(ctx, `SELECT `+managedUserColumns+` FROM users ORDER BY id`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.ManagedUser, error) { return scanManagedUser(row) })
}

func (db *PostgresDB) PatchUser(ctx context.Context, actorID, id int, patch models.UserPatch) (models.ManagedUser, error) {
	if actorID == id && patch.IsActive != nil && !*patch.IsActive {
		return models.ManagedUser{}, ErrSelfBlock
	}
	var updated models.ManagedUser
	err := pgx.BeginFunc(ctx, db.Pool, func(tx pgx.Tx) error {
		// Serialize changes to administrator membership before checking the last admin.
		if _, err := tx.Exec(ctx, `LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE`); err != nil {
			return err
		}
		var allowed bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT FROM users WHERE id = $1 AND role = 'admin' AND is_active)`, actorID).Scan(&allowed); err != nil {
			return err
		}
		if !allowed {
			return ErrAdminRequired
		}
		user, err := scanManagedUser(tx.QueryRow(ctx, `SELECT `+managedUserColumns+` FROM users WHERE id = $1`, id))
		if err != nil {
			return err
		}
		losingAdmin := patch.Role != nil && *patch.Role != "admin" || patch.IsActive != nil && !*patch.IsActive
		if user.Role == "admin" && user.IsActive && losingAdmin {
			var otherActiveAdmin bool
			err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT FROM users WHERE id <> $1 AND role = 'admin' AND is_active)`, id).Scan(&otherActiveAdmin)
			if err != nil {
				return err
			}
			if !otherActiveAdmin {
				return ErrLastAdmin
			}
		}
		updated, err = scanManagedUser(tx.QueryRow(ctx, `
			UPDATE users SET role = COALESCE($2, role), is_active = COALESCE($3, is_active)
			WHERE id = $1 RETURNING `+managedUserColumns, id, patch.Role, patch.IsActive))
		return err
	})
	return updated, err
}

func (db *PostgresDB) SetUserPassword(ctx context.Context, id int, passwordHash string) error {
	result, err := db.Pool.Exec(ctx, `UPDATE users SET password_hash = $2 WHERE id = $1`, id, passwordHash)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

const inviteColumns = `id, code, role, expires_at`

func scanInvite(row pgx.Row) (models.Invite, error) {
	var invite models.Invite
	err := row.Scan(&invite.ID, &invite.Code, &invite.Role, &invite.ExpiresAt)
	return invite, err
}

func (db *PostgresDB) CreateInvite(ctx context.Context, code, role string, createdBy int) (models.Invite, error) {
	return scanInvite(db.Pool.QueryRow(ctx, `
		INSERT INTO invite_codes (code, role, created_by, expires_at)
		VALUES ($1, $2, $3, (now() AT TIME ZONE 'UTC') + INTERVAL '7 days')
		RETURNING `+inviteColumns, code, role, createdBy))
}

func (db *PostgresDB) ListInvites(ctx context.Context) ([]models.Invite, error) {
	rows, err := db.Pool.Query(ctx, `SELECT `+inviteColumns+` FROM invite_codes WHERE `+activeInvite+` ORDER BY id DESC`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.Invite, error) { return scanInvite(row) })
}

func (db *PostgresDB) RevokeInvite(ctx context.Context, id int) error {
	result, err := db.Pool.Exec(ctx, `DELETE FROM invite_codes WHERE id = $1 AND `+activeInvite, id)
	if err == nil && result.RowsAffected() == 0 {
		return ErrInviteUnavailable
	}
	return err
}
