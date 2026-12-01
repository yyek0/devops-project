package models

import "time"

type LeadQuery struct {
	Search        string
	PhoneDigits   string
	Number        int
	Status        string
	Source        string
	From          *time.Time
	Before        *time.Time
	Sort          string
	CompletedOnly bool
	Limit         *int
	Offset        int
}

type LeadPage struct {
	Items   []Lead   `json:"items"`
	Total   int      `json:"total"`
	Sources []string `json:"sources"`
}

type LeadPhoneMatch struct {
	ID   int    `json:"id"`
	Name string `json:"name"`
}

type UpcomingLeadTask struct {
	ID       int       `json:"id"`
	LeadID   int       `json:"lead_id"`
	LeadName string    `json:"lead_name"`
	Text     string    `json:"text"`
	DueAt    time.Time `json:"due_at"`
}

type LeadOverview struct {
	Total    int                `json:"total"`
	Today    int                `json:"today"`
	Statuses map[string]int     `json:"statuses"`
	Upcoming []UpcomingLeadTask `json:"upcoming"`
}
