package search

import (
	"healthcare_backend/pkg/config"
	searchFeatureAPI "healthcare_backend/pkg/features/search/api"
	searchFeatureService "healthcare_backend/pkg/features/search/service"
	searchHandler "healthcare_backend/pkg/handlers/search"
	doctorService "healthcare_backend/pkg/services/doctor"
	searchService "healthcare_backend/pkg/services/search"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v4/pgxpool"
)

func SetupSearchRoutes(router *gin.RouterGroup, db *pgxpool.Pool, cfg *config.Config) {
	service := searchService.NewSearchService(db, cfg)
	handler := searchHandler.NewSearchHandler(service)

	searchGroup := router.Group("/search")
	{
		searchGroup.GET("/doctors-referral", handler.SearchDoctorsForReferral)
		searchGroup.GET("/users/:username/:userId", handler.SearchUsers)
	}
}

func SetupPublicSearchRoutes(router *gin.RouterGroup, db *pgxpool.Pool, cfg *config.Config) {
	service := searchService.NewSearchService(db, cfg)
	handler := searchHandler.NewSearchHandler(service)
	doctorSvc := doctorService.NewDoctorService(db, cfg)
	symptomSvc := searchFeatureService.NewSymptomAnalysisService(cfg, doctorSvc)
	symptomHandler := searchFeatureAPI.NewSymptomAnalysisHandler(symptomSvc)

	searchGroup := router.Group("/search")
	{
		searchGroup.GET("/doctors", handler.SearchDoctors)
		searchGroup.POST("/analyze-symptoms", symptomHandler.AnalyzeSymptoms)
	}
}
