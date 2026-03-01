package service

import (
	"context"
	"fmt"
	"mime/multipart"
	"time"

	"healthcare_backend/pkg/features/chatbot/document"
	"healthcare_backend/pkg/features/chatbot/repo"

	"github.com/google/uuid"
)

func (s *ChatbotService) InitDocumentPipeline(processor *document.DocumentProcessor) {
	s.docProcessor = processor
}

func (s *ChatbotService) UploadDocument(ctx context.Context, chatID, userID string, file multipart.File, header *multipart.FileHeader) (map[string]interface{}, error) {
	if s.docProcessor == nil {
		return nil, fmt.Errorf("document processor not initialized")
	}

	if err := s.repo.EnsureChatOwnership(ctx, chatID, userID); err != nil {
		return nil, err
	}

	meta, err := s.docProcessor.ProcessUpload(ctx, file, header)
	if err != nil {
		return nil, fmt.Errorf("failed to process document: %w", err)
	}

	decisionEngine := document.NewDecisionEngine(16000)
	decision := decisionEngine.Decide(meta.TokenCount)

	now := time.Now()
	var ttlDays *int
	if decision.TTLDays > 0 {
		ttl := decision.TTLDays
		ttlDays = &ttl
	}

	docRecord := &repo.Document{
		ID:            uuid.New().String(),
		ChatID:        chatID,
		UserID:        userID,
		Filename:      meta.Filename,
		FileSize:      meta.FileSize,
		MimeType:      meta.MimeType,
		TokenCount:    meta.TokenCount,
		StorageType:   decision.Route,
		TTLDays:       ttlDays,
		ExtractedText: meta.ExtractedText,
		CreatedAt:     now,
		UpdatedAt:     now,
	}

	if err := s.repo.CreateDocument(ctx, docRecord); err != nil {
		return nil, fmt.Errorf("failed to persist document record: %w", err)
	}

	recommendation := recommendationFromDecision(decision.Route, meta.TokenCount, decision.TTLDays)

	return map[string]interface{}{
		"success":           true,
		"document_id":       docRecord.ID,
		"filename":          meta.Filename,
		"file_size":         formatFileSize(meta.FileSize),
		"token_count":       meta.TokenCount,
		"storage_type":      decision.Route,
		"ttl_days":          ttlDays,
		"processing_status": "completed",
		"recommendation":    recommendation,
	}, nil

}

func recommendationFromDecision(route string, tokenCount int, ttlDays int) string {
	switch route {
	case "context":
		return fmt.Sprintf("Document will be included directly in chat context (%d tokens)", tokenCount)
	case "temporary":
		return fmt.Sprintf("Document will be stored temporarily for %d days (%d tokens)", ttlDays, tokenCount)
	default:
		return fmt.Sprintf("Document was uploaded successfully (%d tokens)", tokenCount)
	}
}

func formatFileSize(bytes int64) string {
	if bytes <= 0 {
		return "0 B"
	}

	units := []string{"B", "KB", "MB", "GB", "TB"}
	size := float64(bytes)
	unit := 0
	for size >= 1024 && unit < len(units)-1 {
		size /= 1024
		unit++
	}

	return fmt.Sprintf("%.1f %s", size, units[unit])
}
