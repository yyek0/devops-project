package main

import (
	"context"
	"crypto/rand"
	"errors"
	"log"
	"os"
	"strings"

	"github.com/golang-migrate/migrate/v4"
	_ "github.com/golang-migrate/migrate/v4/database/postgres"
	_ "github.com/golang-migrate/migrate/v4/source/file"
	"github.com/joho/godotenv"
	"github.com/yyek0/devops-project/backend/internal/database"
	"github.com/yyek0/devops-project/backend/internal/handler"
	"github.com/yyek0/devops-project/backend/internal/server"
	"go.uber.org/zap"
)

func run() error {
	_ = godotenv.Load()
	logger, err := zap.NewProduction()
	if err != nil {
		return err
	}
	defer logger.Sync()
	conn := os.Getenv("DB_CONN")
	if file := os.Getenv("DB_CONN_FILE"); file != "" {
		data, err := os.ReadFile(file)
		if err != nil {
			return err
		}
		conn = strings.TrimSpace(string(data))
	}
	if conn == "" {
		return errors.New("DB_CONN is required")
	}
	m, err := migrate.New("file://migrations", conn)
	if err != nil {
		return errors.New("cannot initialize migrations")
	}
	err = m.Up()
	m.Close()
	if err != nil && !errors.Is(err, migrate.ErrNoChange) {
		return err
	}
	db, err := database.NewDatabase(context.Background(), conn)
	if err != nil {
		return errors.New("cannot initialize database")
	}
	defer db.Pool.Close()
	key := os.Getenv("JWT_SECRET")
	if key == "" {
		key = rand.Text() + rand.Text()
	}
	h := handler.NewHandler(db, logger, key)
	return server.NewServer(h).StartServer()
}

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}
