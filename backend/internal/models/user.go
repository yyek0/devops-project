package models

import "time"

type User struct {
	ID    int    `json:"id"`
	Name  string `json:"name"`
	Phone string `json:"phone"`
	Role  string `json:"role"`
}

type ManagedUser struct {
	User
	IsActive       bool      `json:"is_active"`
	CreatedAt      time.Time `json:"created_at"`
	DashboardTheme string    `json:"-"`
}

type UserPatch struct {
	Role     *string `json:"role"`
	IsActive *bool   `json:"is_active"`
}

type Invite struct {
	ID        int       `json:"id"`
	Code      string    `json:"code"`
	Role      string    `json:"role"`
	ExpiresAt time.Time `json:"expires_at"`
}
