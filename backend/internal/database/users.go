package database

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/yyek0/domobeton-website/internal/models"
)

var (
	ErrInviteUnavailable = errors.New("invite code does not exist or was already used")
	ErrPhoneTaken        = errors.New("phone already registered")
	ErrUserNotFound      = errors.New("user not found")
)

type UserStorage interface {
	RegisterUser(ctx context.Context, name, phone, passwordHash, code string) (models.User, error)
	GetUserByPhone(ctx context.Context, phone string) (models.User, string, error)
	GetUserByID(ctx context.Context, id int) (models.User, error)
}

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
	err = tx.QueryRow(ctx, `
		SELECT id, role FROM invite_codes
		WHERE code = $1 AND used_by IS NULL AND used_at IS NULL
		FOR UPDATE
	`, code).Scan(&inviteID, &role)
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

func (db *PostgresDB) GetUserByPhone(ctx context.Context, phone string) (models.User, string, error) {
	var user models.User
	var passwordHash string
	err := db.Pool.QueryRow(ctx, `
		SELECT id, name, phone, role, password_hash FROM users WHERE phone = $1
	`, phone).Scan(&user.ID, &user.Name, &user.Phone, &user.Role, &passwordHash)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.User{}, "", ErrUserNotFound
	}
	return user, passwordHash, err
}

func (db *PostgresDB) GetUserByID(ctx context.Context, id int) (models.User, error) {
	return scanUser(db.Pool.QueryRow(ctx, `SELECT id, name, phone, role FROM users WHERE id = $1`, id))
}
