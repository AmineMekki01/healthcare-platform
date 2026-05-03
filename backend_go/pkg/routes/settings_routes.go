package routes

import (
	"healthcare_backend/pkg/config"
	"healthcare_backend/pkg/handlers"
	"healthcare_backend/pkg/services"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v4/pgxpool"
)

func SetupSettingsRoutes(router *gin.RouterGroup, db *pgxpool.Pool, cfg *config.Config) {
	settingsService := services.NewSettingsService(db, cfg)
	settingsHandler := handlers.NewSettingsHandler(settingsService)

	router.GET("/insurance-providers", settingsHandler.ListInsuranceProviders)
	router.POST("/insurance-providers", settingsHandler.CreateInsuranceProvider)

	router.GET("/user/:userId", settingsHandler.GetUserByID)
	router.PUT("/user/:userId", settingsHandler.UpdateUserInfo)

	router.GET("/doctor/additional-info/:doctorId", settingsHandler.GetDoctorAdditionalInfo)
	router.PUT("/doctor/additional-info/:doctorId", settingsHandler.UpdateDoctorAdditionalInfo)
}
