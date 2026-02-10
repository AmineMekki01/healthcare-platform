package user

import (
	"healthcare_backend/pkg/models"

	"github.com/google/uuid"
)

// HealthProfileServiceInterface defines the interface for health profile operations.
type HealthProfileServiceInterface interface {
	GetHealthProfile(userID uuid.UUID, userType string) (*models.UserHealthProfile, error)
	UpdateHealthProfile(userID uuid.UUID, userType string, req models.UpdateHealthProfileRequest) (*models.UserHealthProfile, error)
	GetVaccinations(userID uuid.UUID, userType string) ([]models.UserVaccination, error)
	CreateVaccination(userID uuid.UUID, userType string, req models.CreateVaccinationRequest) (*models.UserVaccination, error)
	UpdateVaccination(vaccinationID uuid.UUID, userID uuid.UUID, userType string, req models.UpdateVaccinationRequest) (*models.UserVaccination, error)
	DeleteVaccination(vaccinationID uuid.UUID, userID uuid.UUID, userType string) error
}
