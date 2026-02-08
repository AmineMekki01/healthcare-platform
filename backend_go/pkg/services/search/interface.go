package search

import "healthcare_backend/pkg/models"

// Service defines the interface for search operations.
type Service interface {
	SearchDoctors(query, specialty, location string, userLatitude, userLongitude float64) ([]models.Doctor, error)
	SearchDoctorsForReferral(searchQuery, specialty string, limit int) ([]map[string]interface{}, error)
	SearchUsers(inputName, currentUserId, currentUserType string) ([]models.CombinedUser, error)
}
