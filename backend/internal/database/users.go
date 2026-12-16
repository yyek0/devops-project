package database

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/yyek0/devops-project/backend/internal/models"
)

var (
	ErrInviteUnavailable = errors.New("invite code is unavailable")
	ErrPhoneTaken        = errors.New("phone already registered")
	ErrUserNotFound      = errors.New("user not found")
	ErrSelfBlock         = errors.New("cannot block current user")
	ErrLastAdmin         = errors.New("at least one active admin is required")
	ErrAdminRequired     = errors.New("active administrator required")
)

type UserStorage interface {
	RegisterUser(ctx context.Context, name, phone, passwordHash, code string) (models.User, error)
	GetUserByPhone(ctx context.Context, phone string) (models.ManagedUser, string, error)
	GetUserByID(ctx context.Context, id int) (models.ManagedUser, error)
	SetDashboardTheme(ctx context.Context, id int, theme string) error
	ListUsers(ctx context.Context) ([]models.ManagedUser, error)
	PatchUser(ctx context.Context, actorID, id int, patch models.UserPatch) (models.ManagedUser, error)
	SetUserPassword(ctx context.Context, id int, passwordHash string) error
	CreateInvite(ctx context.Context, code, role string, createdBy int) (models.Invite, error)
	ListInvites(ctx context.Context) ([]models.Invite, error)
	RevokeInvite(ctx context.Context, id int) error
}

const activeInvite = `used_by IS NULL AND used_at IS NULL AND expires_at > (clock_timestamp() AT TIME ZONE 'UTC')`

const insertUserSQL = `
	INSERT INTO users (name, phone, password_hash, role)
	VALUES ($1, $2, $3, $4)
	RETURNING id, name, phone, role
`

func scanUser(row pgx.Row) (models.User, error) {
	var user models.User
	err := row.Scan(&user.ID, &user.Name, &user.Phone, &user.Role)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.User{}, ErrUserNotFound
	}
	return user, err
}

func (db *PostgresDB) CreateUser(ctx context.Context, user models.User, passwordHash string) (models.User, error) {
	return scanUser(db.Pool.QueryRow(ctx, insertUserSQL, user.Name, user.Phone, passwordHash, user.Role))
}

func (db *PostgresDB) RegisterUser(ctx context.Context, name, phone, passwordHash, code string) (models.User, error) {
	tx, err := db.Pool.Begin(ctx)
	if err != nil {
		return models.User{}, err
	}
	defer tx.Rollback(ctx)

	var inviteID int
	var role string
	err = tx.QueryRow(ctx, `SELECT id, role FROM invite_codes WHERE code = $1 AND `+activeInvite+` FOR UPDATE`, code).Scan(&inviteID, &role)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.User{}, ErrInviteUnavailable
	}
	if err != nil {
		return models.User{}, err
	}

	user, err := scanUser(tx.QueryRow(ctx, insertUserSQL, name, phone, passwordHash, role))
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.ConstraintName == "users_phone_key" {
		return models.User{}, ErrPhoneTaken
	}
	if err != nil {
		return models.User{}, err
	}
	if _, err := tx.Exec(ctx, `UPDATE invite_codes SET used_by = $1, used_at = now() WHERE id = $2`, user.ID, inviteID); err != nil {
		return models.User{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return models.User{}, err
	}
	return user, nil
}

const managedUserColumns = `id, name, phone, role, is_active, created_at, dashboard_theme`

func scanManagedUser(row pgx.Row) (models.ManagedUser, error) {
	var user models.ManagedUser
	err := row.Scan(&user.ID, &user.Name, &user.Phone, &user.Role, &user.IsActive, &user.CreatedAt, &user.DashboardTheme)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.ManagedUser{}, ErrUserNotFound
	}
	return user, err
}

func (db *PostgresDB) GetUserByPhone(ctx context.Context, phone string) (models.ManagedUser, string, error) {
	var user models.ManagedUser
	var passwordHash string
	err := db.Pool.QueryRow(ctx, `SELECT `+managedUserColumns+`, password_hash FROM users WHERE phone = $1`, phone).
		Scan(&user.ID, &user.Name, &user.Phone, &user.Role, &user.IsActive, &user.CreatedAt, &user.DashboardTheme, &passwordHash)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.ManagedUser{}, "", ErrUserNotFound
	}
	return user, passwordHash, err
}

func (db *PostgresDB) GetUserByID(ctx context.Context, id int) (models.ManagedUser, error) {
	return scanManagedUser(db.Pool.QueryRow(ctx, `SELECT `+managedUserColumns+` FROM users WHERE id = $1`, id))
}

func (db *PostgresDB) SetDashboardTheme(ctx context.Context, id int, theme string) error {
	result, err := db.Pool.Exec(ctx, `UPDATE users SET dashboard_theme = $2 WHERE id = $1 AND is_active`, id, theme)
	if err == nil && result.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return err
}
