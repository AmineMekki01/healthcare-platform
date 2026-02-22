package main

import (
	"fmt"
	"log"
	"net/http"
	"net/url"
	"time"
	_ "time/tzdata"

	"healthcare_backend/pkg/auth"
	"healthcare_backend/pkg/config"
	"healthcare_backend/pkg/database"
	"healthcare_backend/pkg/routes"

	"github.com/gin-gonic/gin"
)

func redactQuery(rawURL string) string {
	u, err := url.Parse(rawURL)
	if err != nil || u.RawQuery == "" {
		return rawURL
	}
	q := u.Query()
	changed := false
	for key := range q {
		if key == "token" || key == "access_token" || key == "refresh_token" {
			q.Set(key, "[REDACTED]")
			changed = true
		}
	}
	if !changed {
		return rawURL
	}
	u.RawQuery = q.Encode()
	return u.String()
}

func main() {
	cfg := config.Load()
	if err := cfg.ValidatePerimeterConfig(); err != nil {
		log.Fatal("Invalid perimeter configuration: ", err)
	}
	if err := cfg.ValidateStorageConfig(); err != nil {
		log.Fatal("Invalid storage configuration: ", err)
	}
	if err := auth.ValidateSigningSecrets(); err != nil {
		log.Fatal("Invalid JWT signing configuration: ", err)
	}

	db, err := database.Initialize(cfg)
	if err != nil {
		log.Fatal("Failed to connect to database:", err)
	}
	defer db.Close()

	router := gin.New()
	router.Use(gin.Recovery())
	router.Use(gin.LoggerWithFormatter(func(param gin.LogFormatterParams) string {
		path := redactQuery(param.Request.URL.RequestURI())
		return fmt.Sprintf("[GIN] %s | %d | %13v | %15s | %-7s %s\n",
			param.TimeStamp.Format(time.RFC3339),
			param.StatusCode,
			param.Latency,
			param.ClientIP,
			param.Method,
			path,
		)
	}))

	routes.SetupRoutes(router, db, cfg)

	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "healthy"})
	})

	if err := router.Run(":" + cfg.ServerPort); err != nil {
		log.Fatal("Failed to start server:", err)
	}
}
