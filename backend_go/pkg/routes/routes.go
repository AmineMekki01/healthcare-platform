package routes

import (
	"log"
	"time"

	"healthcare_backend/pkg/config"
	"healthcare_backend/pkg/features/chatbot/agent"
	chatbotRoutes "healthcare_backend/pkg/features/chatbot/routes"
	"healthcare_backend/pkg/middleware"
	"healthcare_backend/pkg/routes/appointment"
	authRoutes "healthcare_backend/pkg/routes/auth"
	"healthcare_backend/pkg/routes/calendar"
	"healthcare_backend/pkg/routes/chat"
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
	"github.com/jackc/pgx/v4/pgxpool"
)

func SetupRoutes(router *gin.Engine, db *pgxpool.Pool, cfg *config.Config) {
	wsManager := utils.NewWSClientManager(cfg.WSAllowedOrigins)

	corsConfig := cors.Config{
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Content-Length", "Authorization", "X-CSRF-Token"},
		ExposeHeaders:    []string{"Content-Length", "Content-Disposition", "Content-Type"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	}
	corsConfig.AllowOrigins = cfg.CORSAllowedOrigins
	router.Use(cors.New(corsConfig))

	api := router.Group("/api/v1")

	authRoutes.SetupPublicAuthRoutes(api, db, cfg)

	doctor.SetupPublicDoctorRoutes(api, db, cfg)

	search.SetupPublicSearchRoutes(api, db, cfg)

	community.SetupCommunityRoutes(api, db, cfg)

	protected := api.Group("/")
	protected.Use(middleware.AuthMiddleware())
	protected.Use(middleware.CSRFMiddleware())
	{
		authRoutes.SetupProtectedAuthRoutes(protected, db, cfg)

		var agentMgr *agent.AgentManager
		var err error
		agentMgr, err = agent.NewAgentManager(cfg, db)
		if err != nil {
			log.Printf("Warning: Failed to initialize Chatbot AgentManager: %v", err)
		}

		chatbotRoutes.SetupChatbotRoutes(protected, db, cfg, agentMgr)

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
