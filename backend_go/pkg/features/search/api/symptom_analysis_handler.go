package api

import (
	"context"
	"errors"
	"net/http"

	searchmodels "healthcare_backend/pkg/features/search/models"
	searchservice "healthcare_backend/pkg/features/search/service"

	"github.com/gin-gonic/gin"
)

type SymptomAnalyzer interface {
	AnalyzeSymptoms(ctx context.Context, userQuery string, latitude, longitude *float64) (*searchmodels.SymptomAnalysisResponse, error)
}

type SymptomAnalysisHandler struct {
	svc SymptomAnalyzer
}

func NewSymptomAnalysisHandler(svc SymptomAnalyzer) *SymptomAnalysisHandler {
	return &SymptomAnalysisHandler{svc: svc}
}

func (h *SymptomAnalysisHandler) AnalyzeSymptoms(c *gin.Context) {
	var req searchmodels.SymptomAnalysisRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request payload"})
		return
	}

	response, err := h.svc.AnalyzeSymptoms(c.Request.Context(), req.UserQuery, req.Latitude, req.Longitude)
	if err != nil {
		switch {
		case errors.Is(err, searchservice.ErrSymptomQueryRequired):
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		case errors.Is(err, searchservice.ErrOpenAIKeyMissing):
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Symptom analysis service is not configured"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to analyze symptoms"})
		}
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"analysis":              response.Analysis,
		"recommended_specialty": response.RecommendedSpecialty,
		"recommendedSpecialty":  response.RecommendedSpecialty,
		"urgency":               response.Urgency,
		"symptoms":              response.Symptoms,
		"doctors":               response.Doctors,
		"suggestions":           response.Suggestions,
	})
}
