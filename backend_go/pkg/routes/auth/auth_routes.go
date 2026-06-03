package auth

import (
	"healthcare_backend/pkg/config"
	"healthcare_backend/pkg/handlers/auth"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v4/pgxpool"
)

func SetupPublicAuthRoutes(router *gin.RouterGroup, db *pgxpool.Pool, cfg *config.Config) {
	authHandler := auth.NewAuthHandler(db, cfg)

	router.GET("/activate_account", authHandler.ActivateAccount)
	router.POST("/request-reset", authHandler.RequestReset)
	router.POST("/reset-password", authHandler.UpdatePassword)

	router.POST("/auth/register", authHandler.RegisterAccount)
	router.POST("/auth/login", authHandler.Login)
	router.POST("/refresh-token", authHandler.RefreshToken)
}

func SetupProtectedAuthRoutes(router *gin.RouterGroup, db *pgxpool.Pool, cfg *config.Config) {
	authHandler := auth.NewAuthHandler(db, cfg)

	router.GET("/auth/me", authHandler.Me)
	router.POST("/auth/logout", authHandler.Logout)
	router.POST("/auth/switch-role", authHandler.SwitchRole)
}
