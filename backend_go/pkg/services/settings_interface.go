package services

import (
	"mime/multipart"

	"healthcare_backend/pkg/models"
)

// SettingsServiceInterface defines the interface for user settings operations.
type SettingsServiceInterface interface {
	GetUserByID(userID, userType string) (*models.StandardUserProfile, error)
	UpdateUserInfo(userID, userType string, updateData UserUpdateData, file multipart.File, handler *multipart.FileHeader) (*models.StandardUserProfile, error)
	GetDoctorAdditionalInfo(doctorID string) (map[string]interface{}, error)
	UpdateDoctorAdditionalInfo(doctorID string, data DoctorAdditionalInfoData) error
	ListInsuranceProviders() ([]models.InsuranceProvider, error)
	CreateInsuranceProvider(input InsuranceProviderInput) (*models.InsuranceProvider, error)
	ListActiveInsuranceProviders() ([]models.InsuranceProvider, error)
}
