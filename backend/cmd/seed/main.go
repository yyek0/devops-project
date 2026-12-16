package main

import (
	"context"
	"flag"
	"log"
	"os"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/yyek0/devops-project/backend/internal/database"
	"github.com/yyek0/devops-project/backend/internal/models"
	"golang.org/x/crypto/bcrypt"
)

func main() {
	name := flag.String("name", "", "user name")
	phone := flag.String("phone", "", "user phone")
	password := flag.String("password", "", "user password")
	role := flag.String("role", "", "user role")
	flag.Parse()
	user := models.User{Name: strings.TrimSpace(*name), Phone: strings.TrimSpace(*phone), Role: strings.TrimSpace(*role)}
	if user.Name == "" || user.Phone == "" || *password == "" || user.Role == "" {
		log.Fatal("-name, -phone, -password and -role are required")
	}
	if utf8.RuneCountInString(user.Name) > 255 || utf8.RuneCountInString(user.Phone) > 20 || utf8.RuneCountInString(user.Role) > 20 {
		log.Fatal("name, phone or role exceeds the database column length")
	}
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		log.Fatal("DATABASE_URL is required")
	}
	passwordHash, err := bcrypt.GenerateFromPassword([]byte(*password), bcrypt.DefaultCost)
	if err != nil {
		log.Fatalf("cannot hash password: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	db, err := database.NewDatabase(ctx, databaseURL)
	if err != nil {
		log.Fatal("cannot initialize database connection from DATABASE_URL")
	}
	defer db.Pool.Close()
	created, err := db.CreateUser(ctx, user, string(passwordHash))
	if err != nil {
		log.Fatal("cannot create user in the database")
	}
	log.Printf("created user %d with role %s", created.ID, created.Role)
}
