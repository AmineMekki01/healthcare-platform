package chat

import (
	"mime/multipart"

	"healthcare_backend/pkg/models"
)

// Service defines the interface for chat operations.
type Service interface {
	GetChatsForUser(userID string) ([]models.Chat, error)
	SendMessage(message CombinedMessage) error
	UploadImage(file multipart.File, header *multipart.FileHeader) (string, string, error)
	SearchUsers(inputName, currentUserID, currentUserType string) ([]CombinedUser, error)
	GetMessagesForChat(chatID string) ([]models.Message, error)
	FindOrCreateChatWithUser(currentUserID, selectedUserID, currentUserType, selectedUserType string) ([]models.Chat, error)
	GetUserImage(userID, userType string) (string, error)
}
