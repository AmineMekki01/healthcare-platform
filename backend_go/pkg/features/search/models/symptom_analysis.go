package models

import coremodels "healthcare_backend/pkg/models"

type SymptomAnalysisRequest struct {
	UserQuery string   `json:"userQuery"`
	Latitude  *float64 `json:"latitude,omitempty"`
	Longitude *float64 `json:"longitude,omitempty"`
}

type SymptomAnalysisResponse struct {
	Analysis             string              `json:"analysis"`
	RecommendedSpecialty string              `json:"recommended_specialty"`
	Urgency              string              `json:"urgency"`
	Symptoms             []string            `json:"symptoms"`
	Doctors              []coremodels.Doctor `json:"doctors"`
	Suggestions          []string            `json:"suggestions"`
}
