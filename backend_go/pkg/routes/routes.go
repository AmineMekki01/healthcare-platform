package routes

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"

	"healthcare_backend/pkg/auth"
	"healthcare_backend/pkg/config"
	"healthcare_backend/pkg/middleware"
	"healthcare_backend/pkg/routes/appointment"
	authRoutes "healthcare_backend/pkg/routes/auth"
	"healthcare_backend/pkg/routes/calendar"
	"healthcare_backend/pkg/routes/chat"
	chatbotRoutes "healthcare_backend/pkg/routes/chatbot"
	"healthcare_backend/pkg/routes/community"
	"healthcare_backend/pkg/routes/doctor"
	"healthcare_backend/pkg/routes/feed"
	"healthcare_backend/pkg/routes/follow"
	medicalrecords "healthcare_backend/pkg/routes/medical-records"
	"healthcare_backend/pkg/routes/patient"
	"healthcare_backend/pkg/routes/receptionist"
	"healthcare_backend/pkg/routes/search"
	"healthcare_backend/pkg/routes/user"
	"healthcare_backend/pkg/utils"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/gorilla/websocket"
	"github.com/jackc/pgx/v4/pgxpool"
)

func SetupRoutes(router *gin.Engine, db *pgxpool.Pool, cfg *config.Config) {
	var wsOrigins []string
	if strings.EqualFold(cfg.AppEnv, "production") {
		wsOrigins = []string{"http://localhost:3000", "http://10.188.27.252:3000", "http://192.168.1.239:3000", "http://localhost:8081", "http://127.0.0.1:8081", "http://localhost:19006", "http://127.0.0.1:19006"}
	}
	wsManager := utils.NewWSClientManager(wsOrigins)

	corsConfig := cors.Config{
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Content-Length", "Authorization", "X-CSRF-Token"},
		ExposeHeaders:    []string{"Content-Length", "Content-Disposition", "Content-Type"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	}
	if strings.EqualFold(cfg.AppEnv, "production") {
		corsConfig.AllowOrigins = wsOrigins
	} else {
		corsConfig.AllowOriginFunc = func(origin string) bool { return true }
	}
	router.Use(cors.New(corsConfig))

	api := router.Group("/api/v1")

	authRoutes.SetupPublicAuthRoutes(api, db, cfg)

	doctor.SetupPublicDoctorRoutes(api, db, cfg)

	search.SetupPublicSearchRoutes(api, db, cfg)

	community.SetupCommunityRoutes(api, db, cfg)

	router.GET("/ws", func(c *gin.Context) {
		userID, err := authenticateWSRequest(c)
		if err != nil {
			log.Printf("WS auth failed: %v", err)
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
			return
		}

		if !wsManager.AllowConnection(c.ClientIP()) {
			c.JSON(http.StatusTooManyRequests, gin.H{"error": "Too many connection attempts"})
			return
		}

		conn, err := wsManager.Upgrade(c.Writer, c.Request, nil)
		if err != nil {
			log.Printf("WS upgrade failed: %v", err)
			return
		}

		client := &utils.WSClient{
			UserID: userID,
			Conn:   conn,
			Send:   make(chan []byte, 256),
		}

		if !wsManager.Add(client) {
			log.Printf("WS connection limit reached")
			_ = conn.WriteMessage(websocket.CloseMessage,
				websocket.FormatCloseMessage(websocket.ClosePolicyViolation, "too many connections"))
			conn.Close()
			return
		}

		go handleWebSocketConnection(client, wsManager)
	})

	protected := api.Group("/")
	protected.Use(middleware.AuthMiddleware())
	protected.Use(middleware.CSRFMiddleware())
	{
		authRoutes.SetupProtectedAuthRoutes(protected, db, cfg)

		chatbotRoutes.SetupChatbotRoutes(protected, cfg)

		search.SetupSearchRoutes(protected, db, cfg)

		appointment.SetupAppointmentRoutes(protected, db, cfg)

		calendar.SetupCalendarRoutes(protected, db, cfg)

		chat.SetupChatRoutes(protected, db, cfg, wsManager)

		medicalrecords.SetupMedicalRecordsRoutes(protected, db, cfg)

		feed.SetupFeedRoutes(protected, db, cfg)

		follow.SetupFollowRoutes(protected, db, cfg)

		patient.SetupPatientRoutes(protected, db, cfg)

		user.SetupUserRoutes(protected, db)

		protected.GET("/users/image/:userId/:userType", func(c *gin.Context) {
			utils.GetUserImageRoute(c, db)
		})

		SetupSettingsRoutes(protected, db, cfg)

		doctorOnly := protected.Group("/")
		doctorOnly.Use(middleware.DoctorOnly())
		doctor.SetupDoctorOnlyRoutes(doctorOnly, db, cfg)

		receptionist.SetupReceptionistRoutes(router, db, cfg)
	}
}

func authenticateWSRequest(c *gin.Context) (string, error) {
	var tokenString string

	if authHeader := c.GetHeader("Authorization"); authHeader != "" {
		if strings.HasPrefix(authHeader, "Bearer ") {
			tokenString = strings.TrimPrefix(authHeader, "Bearer ")
		} else {
			tokenString = authHeader
		}
	}

	if tokenString == "" {
		if cookie, err := c.Cookie("access_token"); err == nil {
			tokenString = cookie
		}
	}

	if tokenString == "" {
		if t := c.Query("token"); t != "" {
			tokenString = t
		}
	}

	if tokenString == "" {
		return "", fmt.Errorf("no token provided")
	}

	token, err := jwt.Parse(tokenString, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", token.Header["alg"])
		}
		return auth.JWTSecret, nil
	})
	if err != nil || !token.Valid {
		return "", fmt.Errorf("invalid or expired token")
	}

	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok {
		return "", fmt.Errorf("invalid token claims")
	}

	userID, ok := claims["userId"].(string)
	if !ok || userID == "" {
		return "", fmt.Errorf("userId not found in token")
	}

	return userID, nil
}

func handleWebSocketConnection(client *utils.WSClient, manager *utils.WSClientManager) {
	defer func() {
		manager.Remove(client)
		log.Printf("WS client disconnected. Total clients: %d", manager.ClientCount())
	}()

	go func() {
		defer client.Conn.Close()
		for {
			message, ok := <-client.Send
			if !ok {
				_ = client.Conn.WriteMessage(websocket.CloseMessage, []byte{})
				break
			}
			_ = client.Conn.WriteMessage(websocket.TextMessage, message)
		}
	}()

	for {
		_, message, err := client.Conn.ReadMessage()
		if err != nil {
			log.Printf("WebSocket read error: %v", err)
			break
		}

		var payload map[string]interface{}
		if err := json.Unmarshal(message, &payload); err != nil {
			log.Printf("Error parsing WebSocket message: %v", err)
			continue
		}

		if messageType, ok := payload["type"].(string); ok {
			if messageType == "ping" {
				pong, _ := json.Marshal(map[string]string{"type": "pong"})
				select {
				case client.Send <- pong:
				default:
				}
				continue
			}
			if messageType == "pong" {
				continue
			}
		}

		recipientID, _ := payload["recipient_id"].(string)
		if recipientID == "" {
			recipientID, _ = payload["recipientId"].(string)
		}
		if recipientID == "" {
			continue
		}

		manager.Send(recipientID, message)
	}
}
