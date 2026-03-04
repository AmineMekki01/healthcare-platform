package repo

import (
	"context"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v4"
	"github.com/jackc/pgx/v4/pgxpool"
)

type ChatbotRepo struct {
	db *pgxpool.Pool
}

func NewChatbotRepo(db *pgxpool.Pool) *ChatbotRepo {
	return &ChatbotRepo{db: db}
}

func (r *ChatbotRepo) EnsureChatOwnership(ctx context.Context, chatID, userID string) error {
	var ownerID string
	err := r.db.QueryRow(ctx, "SELECT user_id FROM chatbot_chats WHERE id = $1", chatID).Scan(&ownerID)
	if err != nil {
		if err == pgx.ErrNoRows {
			return fmt.Errorf("chat not found")
		}
		return err
	}
	if ownerID != userID {
		return fmt.Errorf("access denied: you do not own this chat")
	}
	return nil
}

func (r *ChatbotRepo) EnsureMessageOwnership(ctx context.Context, messageID, userID string) error {
	var ownerID string
	err := r.db.QueryRow(ctx, `
		SELECT c.user_id
		FROM chatbot_messages m
		JOIN chatbot_chats c ON c.id = m.chat_id
		WHERE m.id = $1
	`, messageID).Scan(&ownerID)
	if err != nil {
		if err == pgx.ErrNoRows {
			return fmt.Errorf("message not found")
		}
		return err
	}

	if ownerID != userID {
		return fmt.Errorf("access denied: you do not own this message")
	}

	return nil
}

func (r *ChatbotRepo) EnsureDoctorPatientAccess(ctx context.Context, doctorID, patientID string) error {
	var allowed bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1
			FROM appointments a
			WHERE a.doctor_id = $1
			  AND a.patient_id = $2
			  AND COALESCE(a.is_doctor_patient, false) = false
		)
	`, doctorID, patientID).Scan(&allowed)
	if err != nil {
		return err
	}

	if !allowed {
		return fmt.Errorf("access denied: patient is not linked to this doctor")
	}

	return nil
}

func (r *ChatbotRepo) GetUserChats(ctx context.Context, userID string) ([]ChatSummary, error) {
	query := `
		SELECT 
			c.id, c.user_id, c.title, c.created_at, c.updated_at,
			(SELECT COUNT(*) FROM chatbot_messages m WHERE m.chat_id = c.id) as message_count,
			(SELECT content FROM chatbot_messages m WHERE m.chat_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message
		FROM chatbot_chats c
		WHERE c.user_id = $1
		ORDER BY c.updated_at DESC
	`
	rows, err := r.db.Query(ctx, query, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var chats []ChatSummary
	for rows.Next() {
		var c ChatSummary
		if err := rows.Scan(
			&c.ID, &c.UserID, &c.Title, &c.CreatedAt, &c.UpdatedAt,
			&c.MessageCount, &c.LastMessage,
		); err != nil {
			return nil, err
		}
		chats = append(chats, c)
	}
	return chats, nil
}

func (r *ChatbotRepo) CreateChat(ctx context.Context, chat *Chat) error {
	query := `
		INSERT INTO chatbot_chats (id, user_id, title, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id
	`
	return r.db.QueryRow(ctx, query, chat.ID, chat.UserID, chat.Title, chat.CreatedAt, chat.UpdatedAt).Scan(&chat.ID)
}

func (r *ChatbotRepo) GetChatMessages(ctx context.Context, chatID string) ([]Message, error) {
	query := `
		SELECT id, chat_id, user_id, patient_id, model, role, content, created_at
		FROM chatbot_messages
		WHERE chat_id = $1
		ORDER BY created_at ASC
	`
	rows, err := r.db.Query(ctx, query, chatID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var messages []Message
	for rows.Next() {
		var m Message
		if err := rows.Scan(
			&m.ID, &m.ChatID, &m.UserID, &m.PatientID, &m.Model, &m.Role, &m.Content, &m.CreatedAt,
		); err != nil {
			return nil, err
		}
		messages = append(messages, m)
	}
	return messages, nil
}

func (r *ChatbotRepo) GetChatRecentMessages(ctx context.Context, chatID string, patientID string, limit int) ([]Message, error) {
	if limit <= 0 {
		limit = 8
	}

	normalizedPatientID := strings.TrimSpace(patientID)

	var (
		rows pgx.Rows
		err  error
	)

	if normalizedPatientID != "" {
		query := `
			SELECT id, chat_id, user_id, patient_id, model, role, content, created_at
			FROM chatbot_messages
			WHERE chat_id = $1
			AND patient_id = $2
			ORDER BY created_at DESC
			LIMIT $3
		`
		rows, err = r.db.Query(ctx, query, chatID, normalizedPatientID, limit)
	} else {
		query := `
			SELECT id, chat_id, user_id, patient_id, model, role, content, created_at
			FROM chatbot_messages
			WHERE chat_id = $1
			AND patient_id IS NULL
			ORDER BY created_at DESC
			LIMIT $2
		`
		rows, err = r.db.Query(ctx, query, chatID, limit)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	messages := make([]Message, 0, limit)
	for rows.Next() {
		var m Message
		if err := rows.Scan(
			&m.ID, &m.ChatID, &m.UserID, &m.PatientID, &m.Model, &m.Role, &m.Content, &m.CreatedAt,
		); err != nil {
			return nil, err
		}
		messages = append(messages, m)
	}

	if err := rows.Err(); err != nil {
		return nil, err
	}

	for i, j := 0, len(messages)-1; i < j; i, j = i+1, j-1 {
		messages[i], messages[j] = messages[j], messages[i]
	}

	return messages, nil
}

func (r *ChatbotRepo) CreateMessage(ctx context.Context, msg *Message) error {
	query := `
		INSERT INTO chatbot_messages (id, chat_id, user_id, patient_id, model, role, content, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id
	`
	err := r.db.QueryRow(ctx, query, msg.ID, msg.ChatID, msg.UserID, msg.PatientID, msg.Model, msg.Role, msg.Content, msg.CreatedAt).Scan(&msg.ID)
	if err != nil {
		return err
	}

	_, err = r.db.Exec(ctx, "UPDATE chatbot_chats SET updated_at = NOW() WHERE id = $1", msg.ChatID)
	return err
}

func (r *ChatbotRepo) CreateMessagePair(ctx context.Context, userMsg, assistantMsg *Message) error {
	tx, err := r.db.Begin(ctx)
	if err != nil {
		return err
	}

	insertQuery := `
		INSERT INTO chatbot_messages (id, chat_id, user_id, patient_id, model, role, content, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id
	`

	if err := tx.QueryRow(ctx, insertQuery, userMsg.ID, userMsg.ChatID, userMsg.UserID, userMsg.PatientID, userMsg.Model, userMsg.Role, userMsg.Content, userMsg.CreatedAt).Scan(&userMsg.ID); err != nil {
		_ = tx.Rollback(ctx)
		return err
	}

	if err := tx.QueryRow(ctx, insertQuery, assistantMsg.ID, assistantMsg.ChatID, assistantMsg.UserID, assistantMsg.PatientID, assistantMsg.Model, assistantMsg.Role, assistantMsg.Content, assistantMsg.CreatedAt).Scan(&assistantMsg.ID); err != nil {
		_ = tx.Rollback(ctx)
		return err
	}

	if _, err := tx.Exec(ctx, "UPDATE chatbot_chats SET updated_at = NOW() WHERE id = $1", userMsg.ChatID); err != nil {
		_ = tx.Rollback(ctx)
		return err
	}

	return tx.Commit(ctx)
}

func (r *ChatbotRepo) DeleteChat(ctx context.Context, chatID string) error {
	_, err := r.db.Exec(ctx, "DELETE FROM chatbot_chats WHERE id = $1", chatID)
	return err
}

func (r *ChatbotRepo) DeleteMessage(ctx context.Context, messageID string) error {
	_, err := r.db.Exec(ctx, "DELETE FROM chatbot_messages WHERE id = $1", messageID)
	return err
}

func (r *ChatbotRepo) GetChatDocuments(ctx context.Context, chatID string) ([]Document, error) {
	query := `
		SELECT id, chat_id, user_id, filename, file_size, mime_type, token_count, storage_type, ttl_days, created_at, updated_at
		FROM chatbot_documents
		WHERE chat_id = $1
		ORDER BY created_at DESC
	`
	rows, err := r.db.Query(ctx, query, chatID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var docs []Document
	for rows.Next() {
		var d Document
		if err := rows.Scan(
			&d.ID, &d.ChatID, &d.UserID, &d.Filename, &d.FileSize, &d.MimeType,
			&d.TokenCount, &d.StorageType, &d.TTLDays, &d.CreatedAt, &d.UpdatedAt,
		); err != nil {
			return nil, err
		}
		docs = append(docs, d)
	}
	return docs, nil
}

func (r *ChatbotRepo) CreateDocument(ctx context.Context, doc *Document) error {
	query := `
		INSERT INTO chatbot_documents (id, chat_id, user_id, filename, file_size, mime_type, token_count, storage_type, ttl_days, extracted_text, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
		RETURNING id
	`
	return r.db.QueryRow(ctx, query, doc.ID, doc.ChatID, doc.UserID, doc.Filename, doc.FileSize, doc.MimeType, doc.TokenCount, doc.StorageType, doc.TTLDays, doc.ExtractedText, doc.CreatedAt, doc.UpdatedAt).Scan(&doc.ID)
}

func (r *ChatbotRepo) DeleteDocument(ctx context.Context, documentID string) error {
	_, err := r.db.Exec(ctx, "DELETE FROM chatbot_documents WHERE id = $1", documentID)
	return err
}

func (r *ChatbotRepo) GetDocument(ctx context.Context, documentID string) (*Document, error) {
	query := `
		SELECT id, chat_id, user_id, filename, file_size, mime_type, token_count, storage_type, ttl_days, extracted_text, created_at, updated_at
		FROM chatbot_documents
		WHERE id = $1
	`
	var d Document
	err := r.db.QueryRow(ctx, query, documentID).Scan(
		&d.ID, &d.ChatID, &d.UserID, &d.Filename, &d.FileSize, &d.MimeType,
		&d.TokenCount, &d.StorageType, &d.TTLDays, &d.ExtractedText, &d.CreatedAt, &d.UpdatedAt,
	)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, fmt.Errorf("document not found")
		}
		return nil, err
	}
	return &d, nil
}

func (r *ChatbotRepo) GetChatDocumentContexts(ctx context.Context, chatID string, limit int) ([]DocumentContext, error) {
	if limit <= 0 {
		limit = 3
	}

	query := `
		SELECT id, filename, mime_type, token_count, extracted_text, created_at
		FROM chatbot_documents
		WHERE chat_id = $1
		  AND extracted_text IS NOT NULL
		  AND LENGTH(TRIM(extracted_text)) > 0
		ORDER BY created_at DESC
		LIMIT $2
	`

	rows, err := r.db.Query(ctx, query, chatID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	contexts := make([]DocumentContext, 0, limit)
	for rows.Next() {
		var d DocumentContext
		if err := rows.Scan(&d.ID, &d.Filename, &d.MimeType, &d.TokenCount, &d.ExtractedText, &d.CreatedAt); err != nil {
			return nil, err
		}
		contexts = append(contexts, d)
	}

	return contexts, nil
}
