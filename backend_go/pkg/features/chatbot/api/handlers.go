package api

import (
	"log"
	"net/http"
	"strings"

	"healthcare_backend/pkg/features/chatbot/service"
	"healthcare_backend/pkg/utils"

	"github.com/gin-gonic/gin"
)

type ChatbotHandler struct {
	svc *service.ChatbotService
}

func NewChatbotHandler(svc *service.ChatbotService) *ChatbotHandler {
	return &ChatbotHandler{svc: svc}
}

func (h *ChatbotHandler) GetUserChats(c *gin.Context) {
	userID := c.Request.Header.Get("X-Authenticated-User-Id")
	chats, err := h.svc.GetUserChats(c.Request.Context(), userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to retrieve chats"})
		return
	}
	c.JSON(http.StatusOK, chats)
}

func (h *ChatbotHandler) CreateChat(c *gin.Context) {
	userID := c.Request.Header.Get("X-Authenticated-User-Id")

	var req struct {
		Title string `json:"title"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request payload"})
		return
	}

	chat, err := h.svc.CreateChat(c.Request.Context(), userID, req.Title)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create chat"})
		return
	}
	c.JSON(http.StatusCreated, chat)
}

func (h *ChatbotHandler) GetChat(c *gin.Context) {
	userID := c.Request.Header.Get("X-Authenticated-User-Id")
	chatID := c.Param("chat_id")

	messages, err := h.svc.GetChatMessages(c.Request.Context(), chatID, userID)
	if err != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"id":       chatID,
		"messages": messages,
	})
}

func (h *ChatbotHandler) DeleteChat(c *gin.Context) {
	userID := c.Request.Header.Get("X-Authenticated-User-Id")
	chatID := c.Param("chat_id")

	if err := h.svc.DeleteChat(c.Request.Context(), chatID, userID); err != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "deleted"})
}

func (h *ChatbotHandler) DeleteMessage(c *gin.Context) {
	userID := c.Request.Header.Get("X-Authenticated-User-Id")
	messageID := c.Param("message_id")

	if err := h.svc.DeleteMessage(c.Request.Context(), messageID, userID); err != nil {
		errText := strings.ToLower(err.Error())
		statusCode := http.StatusInternalServerError
		switch {
		case strings.Contains(errText, "message not found"):
			statusCode = http.StatusNotFound
		case strings.Contains(errText, "access denied"):
			statusCode = http.StatusForbidden
		}

		c.JSON(statusCode, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "deleted"})
}

func (h *ChatbotHandler) GetChatDocuments(c *gin.Context) {
	userID := c.Request.Header.Get("X-Authenticated-User-Id")
	chatID := c.Param("chat_id")

	docs, err := h.svc.GetChatDocuments(c.Request.Context(), chatID, userID)
	if err != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"documents": docs})
}

func (h *ChatbotHandler) DeleteDocument(c *gin.Context) {
	userID := c.Request.Header.Get("X-Authenticated-User-Id")
	chatID := c.Param("chat_id")
	documentID := c.Param("document_id")

	if err := h.svc.DeleteDocument(c.Request.Context(), chatID, documentID, userID); err != nil {
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "deleted"})
}

func (h *ChatbotHandler) AgentResponse(c *gin.Context) {
	userID := c.Request.Header.Get("X-Authenticated-User-Id")
	if strings.TrimSpace(userID) == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	var req struct {
		Content        string `json:"content"`
		ChatID         string `json:"chatId"`
		ChatIDSnake    string `json:"chat_id"`
		PatientID      string `json:"patientId"`
		PatientIDSnake string `json:"patient_id"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request payload"})
		return
	}

	if req.ChatID == "" {
		req.ChatID = req.ChatIDSnake
	}
	if req.PatientID == "" {
		req.PatientID = req.PatientIDSnake
	}

	if strings.TrimSpace(req.ChatID) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "chat_id is required"})
		return
	}

	if strings.TrimSpace(req.Content) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "content is required"})
		return
	}

	response, err := h.svc.AgentResponse(c.Request.Context(), req.Content, req.ChatID, req.PatientID, userID)
	if err != nil {
		errText := strings.ToLower(err.Error())
		statusCode := http.StatusInternalServerError
		switch {
		case strings.Contains(errText, "chat not found"):
			statusCode = http.StatusNotFound
		case strings.Contains(errText, "access denied"):
			statusCode = http.StatusForbidden
		case strings.Contains(errText, "required"):
			statusCode = http.StatusBadRequest
		}

		c.JSON(statusCode, gin.H{"error": "Agent execution failed", "details": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"id":         response.ID,
		"chat_id":    response.ChatID,
		"user_id":    response.UserID,
		"model":      response.Model,
		"role":       response.Role,
		"content":    response.Content,
		"created_at": response.CreatedAt,
	})
}

func (h *ChatbotHandler) SearchPatients(c *gin.Context) {
	doctorID := c.Request.Header.Get("X-Authenticated-User-Id")
	query := c.Query("search")

	limit := 5

	patientsResponse, err := h.svc.SearchPatients(c.Request.Context(), doctorID, query, limit)
	if err != nil {
		log.Printf("Failed to search patients %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to search patients", "details": err.Error()})
		return
	}

	if len(patientsResponse) > 0 {
		c.JSON(http.StatusOK, patientsResponse[0])
	} else {
		c.JSON(http.StatusOK, gin.H{
			"total_patients": 0,
			"patients":       []interface{}{},
		})
	}
}

func (h *ChatbotHandler) UploadDocuments(c *gin.Context) {
	userID := c.Request.Header.Get("X-Authenticated-User-Id")
	if strings.TrimSpace(userID) == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	chatID := strings.TrimSpace(c.Param("chat_id"))
	if chatID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "chat_id is required"})
		return
	}

	if err := c.Request.ParseMultipartForm(utils.MedicalUploadMaxBytes()); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Could not parse multipart form"})
		return
	}

	file, header, err := c.Request.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "file is required"})
		return
	}
	defer file.Close()

	result, err := h.svc.UploadDocument(c.Request.Context(), chatID, userID, file, header)
	if err != nil {
		errText := strings.ToLower(err.Error())
		statusCode := http.StatusInternalServerError

		switch {
		case strings.Contains(errText, "chat not found"):
			statusCode = http.StatusNotFound
		case strings.Contains(errText, "access denied"):
			statusCode = http.StatusForbidden
		case strings.Contains(errText, "not initialized"):
			statusCode = http.StatusServiceUnavailable
		case strings.Contains(errText, "file") ||
			strings.Contains(errText, "invalid") ||
			strings.Contains(errText, "unsupported") ||
			strings.Contains(errText, "extract") ||
			strings.Contains(errText, "required"):
			statusCode = http.StatusBadRequest
		}

		c.JSON(statusCode, gin.H{"error": "Document upload failed", "details": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, result)
}
