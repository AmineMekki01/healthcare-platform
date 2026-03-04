package service

import (
	"context"
	"fmt"
	"strings"
	"time"

	"healthcare_backend/pkg/features/chatbot/agent"
	"healthcare_backend/pkg/features/chatbot/repo"

	"github.com/google/uuid"
)

func (s *ChatbotService) InitAgent(am *agent.AgentManager) {
	s.agent = am
}

func (s *ChatbotService) AgentResponse(ctx context.Context, input string, sessionID string, patientID string, userID string) (*repo.Message, error) {
	if s.agent == nil {
		return nil, fmt.Errorf("agent manager not initialized")
	}

	normalizedPatientID := strings.TrimSpace(patientID)
	var patientIDPtr *string
	if normalizedPatientID != "" {
		patientIDPtr = &normalizedPatientID
	}

	if strings.TrimSpace(sessionID) == "" {
		return nil, fmt.Errorf("chat_id is required")
	}

	if strings.TrimSpace(input) == "" {
		return nil, fmt.Errorf("content is required")
	}

	if err := s.repo.EnsureChatOwnership(ctx, sessionID, userID); err != nil {
		return nil, err
	}

	if normalizedPatientID != "" {
		if err := s.repo.EnsureDoctorPatientAccess(ctx, userID, normalizedPatientID); err != nil {
			return nil, err
		}
	}

	rawInput := input
	agentInput := s.buildAgentInput(ctx, sessionID, normalizedPatientID, rawInput)

	response, err := s.agent.ProcessQuery(ctx, agentInput, sessionID, normalizedPatientID, userID)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	userMessage := &repo.Message{
		ID:        uuid.New().String(),
		ChatID:    sessionID,
		UserID:    userID,
		PatientID: patientIDPtr,
		Model:     "tbibi-healthcare-assistant",
		Role:      "user",
		Content:   rawInput,
		CreatedAt: now,
	}

	assistantMessage := &repo.Message{
		ID:        uuid.New().String(),
		ChatID:    sessionID,
		UserID:    userID,
		PatientID: patientIDPtr,
		Model:     "tbibi-healthcare-assistant",
		Role:      "assistant",
		Content:   response,
		CreatedAt: now.Add(time.Millisecond),
	}

	if err := s.repo.CreateMessagePair(ctx, userMessage, assistantMessage); err != nil {
		return nil, fmt.Errorf("failed to persist chat turn: %w", err)
	}

	return assistantMessage, nil
}

func (s *ChatbotService) buildGroundingContextFromUploadedDocs(ctx context.Context, chatID string, maxDocs int, maxCharsPerDoc int) (string, int, error) {
	docs, err := s.repo.GetChatDocumentContexts(ctx, chatID, maxDocs)
	if err != nil {
		return "", 0, err
	}
	if len(docs) == 0 {
		return "", 0, nil
	}

	if maxCharsPerDoc <= 0 {
		maxCharsPerDoc = 3000
	}

	var b strings.Builder
	b.WriteString("UPLOADED CHAT DOCUMENTS (grounding context):\n")
	b.WriteString("Use these excerpts when answering questions about uploaded files.\n")

	count := 0
	for _, doc := range docs {
		text := strings.TrimSpace(doc.ExtractedText)
		if text == "" {
			continue
		}

		if runeCount(text) > maxCharsPerDoc {
			text = truncateToRunes(text, maxCharsPerDoc)
		}

		count++
		b.WriteString(fmt.Sprintf("\n[Document %d] %s | mime=%s | tokens=%d | uploaded=%s\n", count, doc.Filename, doc.MimeType, doc.TokenCount, doc.CreatedAt.Format(time.RFC3339)))
		b.WriteString(text)
		b.WriteString("\n")
	}

	if count == 0 {
		return "", 0, nil
	}

	return b.String(), count, nil
}
