package main

import (
	"context"
	"log"
	"os"

	"github.com/joho/godotenv"
	"go.uber.org/zap"

	// Подключаем библиотеку для миграций
	"github.com/golang-migrate/migrate/v4"
	_ "github.com/golang-migrate/migrate/v4/database/postgres"
	_ "github.com/golang-migrate/migrate/v4/source/file"

	"github.com/yyek0/domobeton-website/internal/database"
	"github.com/yyek0/domobeton-website/internal/handler"
	"github.com/yyek0/domobeton-website/internal/logger"
	"github.com/yyek0/domobeton-website/internal/server"
)

func main() {
	if err := godotenv.Load(); err != nil {
		log.Println("Файл .env не найден")
	}

	appLogger := logger.InitLogger()
	defer appLogger.Sync()

	// ЧИТАЕМ ПРАВИЛЬНУЮ ПЕРЕМЕННУЮ (которая есть в твоём .env)
	connString := os.Getenv("DB_CONN") // <-- Было DATABASE_URL, стало DB_CONN
	if connString == "" {
		appLogger.Fatal("DB_CONN пустой!") // <-- Тоже поправь для логов
	}

	db, err := database.NewDatabase(context.Background(), connString)
	if err != nil {
		appLogger.Fatal("Не удалось подключиться к БД", zap.Error(err))
	}

	// --- МАГИЯ МИГРАЦИЙ НАЧИНАЕТСЯ ЗДЕСЬ ---
	appLogger.Info("Запускаем миграции БД...")
	m, err := migrate.New(
		"file://migrations", // Путь к папке с твоим файлом 000001_init_schema.up.sql
		connString,
	)
	if err != nil {
		appLogger.Fatal("Ошибка инициализации миграций", zap.Error(err))
	}

	// Накатываем таблицы
	if err := m.Up(); err != nil && err != migrate.ErrNoChange {
		appLogger.Fatal("Не удалось накатить миграции", zap.Error(err))
	}
	appLogger.Info("Таблицы успешно созданы (или уже существуют)!")
	// --- МАГИЯ МИГРАЦИЙ ЗАКОНЧИЛАСЬ ---

	myHandlers := handler.NewHandler(db, appLogger, os.Getenv("RELAY_URL"), os.Getenv("RELAY_SECRET"), os.Getenv("JWT_SECRET"))
	myServer := server.NewServer(myHandlers)

	appLogger.Info("Сервер успешно запущен")
	if err := myServer.StartServer(); err != nil {
		appLogger.Fatal("Сервер упал", zap.Error(err))
	}
}
