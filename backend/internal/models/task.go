package models

import "time"

type Task struct {
	ID        int        `json:"id"`
	LeadID    int        `json:"lead_id"`
	Text      string     `json:"text"`
	DueAt     *time.Time `json:"due_at"`
	Done      bool       `json:"done"`
	CreatedAt time.Time  `json:"created_at"`
}
