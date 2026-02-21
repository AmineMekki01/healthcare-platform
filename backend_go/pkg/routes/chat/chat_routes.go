package chat

import (
	"healthcare_backend/pkg/config"
	chatHandler "healthcare_backend/pkg/handlers/chat"
	"healthcare_backend/pkg/utils"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v4/pgxpool"
)

func SetupChatRoutes(router *gin.RouterGroup, db *pgxpool.Pool, cfg *config.Config, wsManager *utils.WSClientManager) {
	handler := chatHandler.NewChatHandler(db, cfg, wsManager)

	chatRoutes := router.Group("/chats")
	chatRoutes.GET("", handler.GetChatsForUser)
	chatRoutes.GET("/search", handler.SearchUsers)
	chatRoutes.GET("/:chatId/messages", handler.GetMessagesForChat)
	chatRoutes.POST("/find-or-create", handler.FindOrCreateChatWithUser)
	chatRoutes.POST("/send-message", handler.SendMessage)
	chatRoutes.POST("/upload-image", handler.UploadImage)
	chatRoutes.GET("/ws", handler.WebSocketHandler)
}
