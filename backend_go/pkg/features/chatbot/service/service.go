package service

import (
	"context"
	"fmt"
	"time"

	"healthcare_backend/pkg/features/chatbot/agent"
	"healthcare_backend/pkg/features/chatbot/document"
	"healthcare_backend/pkg/features/chatbot/repo"

	"github.com/google/uuid"
)

type ChatbotService struct {
	repo         *repo.ChatbotRepo
	agent        *agent.AgentManager
	docProcessor *document.DocumentProcessor
}

func NewChatbotService(repo *repo.ChatbotRepo) *ChatbotService {
	return &ChatbotService{repo: repo}
}

func (s *ChatbotService) GetUserChats(ctx context.Context, userID string) ([]repo.ChatSummary, error) {
	return s.repo.GetUserChats(ctx, userID)
}

func (s *ChatbotService) CreateChat(ctx context.Context, userID, title string) (*repo.Chat, error) {
	if title == "" {
		title = "New Chat"
	}
	chat := &repo.Chat{
		ID:        uuid.New().String(),
		UserID:    userID,
		Title:     title,
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
	if err := s.repo.CreateChat(ctx, chat); err != nil {
		return nil, fmt.Errorf("failed to create chat: %w", err)
	}
	return chat, nil
}

func (s *ChatbotService) GetChatMessages(ctx context.Context, chatID, userID string) ([]repo.Message, error) {
	if err := s.repo.EnsureChatOwnership(ctx, chatID, userID); err != nil {
		return nil, err
	}
	return s.repo.GetChatMessages(ctx, chatID)
}

func (s *ChatbotService) DeleteChat(ctx context.Context, chatID, userID string) error {
	if err := s.repo.EnsureChatOwnership(ctx, chatID, userID); err != nil {
		return err
	}
	return s.repo.DeleteChat(ctx, chatID)
}

func (s *ChatbotService) DeleteMessage(ctx context.Context, messageID, userID string) error {
	if err := s.repo.EnsureMessageOwnership(ctx, messageID, userID); err != nil {
		return err
	}

	return s.repo.DeleteMessage(ctx, messageID)
}

func (s *ChatbotService) GetChatDocuments(ctx context.Context, chatID, userID string) ([]repo.Document, error) {
	if err := s.repo.EnsureChatOwnership(ctx, chatID, userID); err != nil {
		return nil, err
	}
	return s.repo.GetChatDocuments(ctx, chatID)
}

func (s *ChatbotService) DeleteDocument(ctx context.Context, chatID, documentID, userID string) error {
	if err := s.repo.EnsureChatOwnership(ctx, chatID, userID); err != nil {
		return err
	}
	doc, err := s.repo.GetDocument(ctx, documentID)
	if err != nil {
		return err
	}
	if doc.ChatID != chatID {
		return fmt.Errorf("document does not belong to specified chat")
	}

	return s.repo.DeleteDocument(ctx, documentID)
}
