package repo

import (
	"time"
)

type Chat struct {
	ID        string    `json:"id" db:"id"`
	UserID    string    `json:"user_id" db:"user_id"`
	Title     string    `json:"title" db:"title"`
	CreatedAt time.Time `json:"created_at" db:"created_at"`
	UpdatedAt time.Time `json:"updated_at" db:"updated_at"`
}

type Message struct {
	ID        string    `json:"id" db:"id"`
	ChatID    string    `json:"chat_id" db:"chat_id"`
	UserID    string    `json:"user_id" db:"user_id"`
	PatientID *string   `json:"patient_id,omitempty" db:"patient_id"`
	Model     string    `json:"model" db:"model"`
	Role      string    `json:"role" db:"role"`
	Content   string    `json:"content" db:"content"`
	CreatedAt time.Time `json:"created_at" db:"created_at"`
}

type Document struct {
	ID            string    `json:"id" db:"id"`
	ChatID        string    `json:"chat_id" db:"chat_id"`
	UserID        string    `json:"user_id" db:"user_id"`
	Filename      string    `json:"filename" db:"filename"`
	FileSize      int64     `json:"file_size" db:"file_size"`
	MimeType      string    `json:"mime_type" db:"mime_type"`
	TokenCount    int       `json:"token_count" db:"token_count"`
	StorageType   string    `json:"storage_type" db:"storage_type"`
	TTLDays       *int      `json:"ttl_days" db:"ttl_days"`
	ExtractedText string    `json:"-" db:"extracted_text"`
	CreatedAt     time.Time `json:"created_at" db:"created_at"`
	UpdatedAt     time.Time `json:"updated_at" db:"updated_at"`
}

type DocumentContext struct {
	ID            string    `db:"id"`
	Filename      string    `db:"filename"`
	MimeType      string    `db:"mime_type"`
	TokenCount    int       `db:"token_count"`
	ExtractedText string    `db:"extracted_text"`
	CreatedAt     time.Time `db:"created_at"`
}

type ChatSummary struct {
	Chat
	MessageCount int     `json:"message_count" db:"message_count"`
	LastMessage  *string `json:"last_message" db:"last_message"`
}
