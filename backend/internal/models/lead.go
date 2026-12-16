package models

import (
	"regexp"
	"time"
	"unicode/utf8"
)

type LeadAttribution struct {
	UTMSource   string `json:"utm_source,omitempty"`
	UTMMedium   string `json:"utm_medium,omitempty"`
	UTMCampaign string `json:"utm_campaign,omitempty"`
	UTMContent  string `json:"utm_content,omitempty"`
	UTMTerm     string `json:"utm_term,omitempty"`
	YCLID       string `json:"yclid,omitempty"`
	Referrer    string `json:"referrer,omitempty"`
	LandingPage string `json:"landing_page,omitempty"`
}

type Lead struct {
	LeadAttribution
	ID        int        `json:"id"`
	Name      string     `json:"name"`
	Phone     string     `json:"phone"`
	Project   string     `json:"project,omitempty"`
	Status    string     `json:"status"`
	Source    string     `json:"source"`
	Pinned    bool       `json:"pinned"`
	CreatedAt time.Time  `json:"time"`
	ConsentAt *time.Time `json:"-"`
}

var (
	nameRegex  = regexp.MustCompile(`^[a-zA-Zа-яА-ЯёЁ\s\-]+$`)
	phoneRegex = regexp.MustCompile(`^\+?[1-9][0-9]{6,14}$`)
)

func CreateLead(name string, phone string) Lead {
	return Lead{
		Name:      name,
		Phone:     phone,
		CreatedAt: time.Now(),
	}
}

func (l *Lead) Validate() error {
	if l.Name == "" || l.Phone == "" {
		return ErrEmptyField
	}
	if err := ValidateLeadName(l.Name); err != nil {
		return err
	}
	return ValidateLeadPhone(l.Phone)
}

func ValidateLeadName(name string) error {
	nameLength := utf8.RuneCountInString(name)
	if nameLength < 2 {
		return ErrTooShortUserName
	}

	if nameLength > 20 {
		return ErrTooLongUserName
	}

	if !nameRegex.MatchString(name) {
		return ErrInvalidName
	}
	return nil
}

func ValidateLeadPhone(phone string) error {
	if !phoneRegex.MatchString(phone) {
		return ErrInvalidPhone
	}

	return nil
}
