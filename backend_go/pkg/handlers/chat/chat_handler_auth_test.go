package chat

import (
	"bytes"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"testing"

	"healthcare_backend/pkg/models"
	chatService "healthcare_backend/pkg/services/chat"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

type mockChatService struct {
	sendMessageErr  error
	getMessagesErr  error
	findOrCreateErr error
}

func (m *mockChatService) GetChatsForUser(userID string) ([]models.Chat, error) {
	return []models.Chat{}, nil
}

func (m *mockChatService) SendMessage(message chatService.CombinedMessage) error {
	if m.sendMessageErr != nil {
		return m.sendMessageErr
	}
	return nil
}

func (m *mockChatService) UploadImage(file multipart.File, header *multipart.FileHeader) (string, string, error) {
	return "", "", nil
}

func (m *mockChatService) SearchUsers(inputName, currentUserID, currentUserType string) ([]chatService.CombinedUser, error) {
	return []chatService.CombinedUser{}, nil
}

func (m *mockChatService) GetMessagesForChat(chatID, userID string) ([]models.Message, error) {
	if m.getMessagesErr != nil {
		return nil, m.getMessagesErr
	}
	return []models.Message{}, nil
}

func (m *mockChatService) FindOrCreateChatWithUser(currentUserID, selectedUserID, currentUserType string) ([]models.Chat, error) {
	if m.findOrCreateErr != nil {
		return nil, m.findOrCreateErr
	}
	return []models.Chat{}, nil
}

func (m *mockChatService) GetUserImage(userID, userType string) (string, error) {
	return "", nil
}

func addAuthContext(userID, userType string) gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Set("userId", userID)
		c.Set("userType", userType)
		c.Next()
	}
}

func TestSendMessage_ReturnsForbiddenForNonParticipant(t *testing.T) {
	gin.SetMode(gin.TestMode)

	handler := &ChatHandler{
		chatService: &mockChatService{sendMessageErr: chatService.ErrChatAccessDenied},
	}

	router := gin.New()
	router.Use(addAuthContext("sender-1", "doctor"))
	router.POST("/send-message", handler.SendMessage)

	payload := map[string]any{
		"chatId":      "chat-1",
		"recipientId": "recipient-1",
		"content":     "hello",
	}
	body, err := json.Marshal(payload)
	require.NoError(t, err)

	req := httptest.NewRequest(http.MethodPost, "/send-message", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusForbidden, w.Code)

	var response map[string]string
	err = json.Unmarshal(w.Body.Bytes(), &response)
	require.NoError(t, err)
	assert.Equal(t, "Forbidden", response["error"])
}

func TestGetMessagesForChat_ReturnsForbiddenForNonParticipant(t *testing.T) {
	gin.SetMode(gin.TestMode)

	handler := &ChatHandler{
		chatService: &mockChatService{getMessagesErr: chatService.ErrChatAccessDenied},
	}

	router := gin.New()
	router.Use(addAuthContext("viewer-1", "doctor"))
	router.GET("/chats/:chatId/messages", handler.GetMessagesForChat)

	req := httptest.NewRequest(http.MethodGet, "/chats/chat-1/messages", nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusForbidden, w.Code)

	var response map[string]string
	err := json.Unmarshal(w.Body.Bytes(), &response)
	require.NoError(t, err)
	assert.Equal(t, "Forbidden", response["error"])
}

func TestFindOrCreateChatWithUser_ReturnsForbiddenForNonParticipant(t *testing.T) {
	gin.SetMode(gin.TestMode)

	handler := &ChatHandler{
		chatService: &mockChatService{findOrCreateErr: chatService.ErrChatAccessDenied},
	}

	router := gin.New()
	router.Use(addAuthContext("user-1", "patient"))
	router.POST("/find-or-create", handler.FindOrCreateChatWithUser)

	payload := map[string]any{
		"selected_user_id": "doctor-1",
	}
	body, err := json.Marshal(payload)
	require.NoError(t, err)

	req := httptest.NewRequest(http.MethodPost, "/find-or-create", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusForbidden, w.Code)

	var response map[string]string
	err = json.Unmarshal(w.Body.Bytes(), &response)
	require.NoError(t, err)
	assert.Equal(t, "Forbidden", response["error"])
}
