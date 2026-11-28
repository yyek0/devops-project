package models

import "time"

type LeadPatch struct {
	Name    *string `json:"name"`
	Phone   *string `json:"phone"`
	Project *string `json:"project"`
	Status  *string `json:"status"`
	Pinned  *bool   `json:"pinned"`
}

type LeadActor struct {
	UserID *int
	Name   string
}

type LeadComment struct {
	ID        int       `json:"id"`
	LeadID    int       `json:"lead_id"`
	UserID    *int      `json:"user_id"`
	Author    string    `json:"author"`
	Text      string    `json:"text"`
	CreatedAt time.Time `json:"created_at"`
}

type LeadEvent struct {
	ID        int       `json:"id"`
	LeadID    int       `json:"lead_id"`
	UserID    *int      `json:"user_id"`
	ActorName string    `json:"actor_name"`
	Action    string    `json:"action"`
	OldValue  *string   `json:"old_value"`
	NewValue  *string   `json:"new_value"`
	CreatedAt time.Time `json:"created_at"`
}
