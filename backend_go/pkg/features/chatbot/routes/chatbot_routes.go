package routes

import (
	"net/http"
	"strings"

	"healthcare_backend/pkg/config"
	"healthcare_backend/pkg/features/chatbot/agent"
	"healthcare_backend/pkg/features/chatbot/api"
	"healthcare_backend/pkg/features/chatbot/document"
	"healthcare_backend/pkg/features/chatbot/repo"
	"healthcare_backend/pkg/features/chatbot/service"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v4/pgxpool"
)

func SetupChatbotRoutes(router *gin.RouterGroup, db *pgxpool.Pool, cfg *config.Config, agentMgr *agent.AgentManager) {
	chatbotGroup := router.Group("/chatbot")
	chatbotGroup.Use(func(c *gin.Context) {
		userID := c.GetString("userId")
		if userID == "" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
			c.Abort()
			return
		}

		userType := strings.TrimSpace(strings.ToLower(c.GetString("userType")))
		if userType != "doctor" {
			c.JSON(http.StatusForbidden, gin.H{"error": "Access forbidden: Doctors only"})
			c.Abort()
			return
		}

		c.Request.Header.Set("X-Authenticated-User-Id", userID)
		c.Request.Header.Set("X-Authenticated-User-Type", userType)

		if q := strings.TrimSpace(c.Query("user_id")); q != "" && q != userID {
			c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
			c.Abort()
			return
		}

		c.Next()
	})

	chatbotRepo := repo.NewChatbotRepo(db)
	chatbotSvc := service.NewChatbotService(chatbotRepo)

	if agentMgr != nil {
		chatbotSvc.InitAgent(agentMgr)
	}

	docProcessor := document.NewDocumentProcessor()
	chatbotSvc.InitDocumentPipeline(docProcessor)

	chatbotHandler := api.NewChatbotHandler(chatbotSvc)

	chatbotGroup.GET("/chats", chatbotHandler.GetUserChats)
	chatbotGroup.POST("/chats", chatbotHandler.CreateChat)
	chatbotGroup.GET("/chats/:chat_id", chatbotHandler.GetChat)
	chatbotGroup.DELETE("/chats/:chat_id", chatbotHandler.DeleteChat)
	chatbotGroup.DELETE("/message/:message_id", chatbotHandler.DeleteMessage)
	chatbotGroup.GET("/chats/:chat_id/documents", chatbotHandler.GetChatDocuments)
	chatbotGroup.POST("/chats/:chat_id/documents", chatbotHandler.UploadDocuments)
	chatbotGroup.DELETE("/chats/:chat_id/documents/:document_id", chatbotHandler.DeleteDocument)
	chatbotGroup.POST("/agent-response", chatbotHandler.AgentResponse)
	chatbotGroup.GET("/patients/search", chatbotHandler.SearchPatients)

}
