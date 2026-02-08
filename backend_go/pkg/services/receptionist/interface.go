package receptionist

import (
	"mime/multipart"

	"healthcare_backend/pkg/models"
)

// Service defines the interface for receptionist operations.
type Service interface {
	RegisterReceptionist(req models.ReceptionistRegisterRequest) (*models.Receptionist, error)
	LoginReceptionist(email, password string) (*models.Receptionist, string, string, error)
	GetReceptionistProfile(receptionistID string) (*models.Receptionist, error)
	GetReceptionistAssignmentStatus(receptionistID string) (*models.ReceptionistAssignmentStatus, error)
	ListReceptionistExperiences(receptionistID string) ([]models.ReceptionistExperience, error)
	CreateReceptionistExperience(receptionistID string, req models.ReceptionistExperienceCreateRequest) (*models.ReceptionistExperience, error)
	DeleteReceptionistExperience(receptionistID, experienceID string) error
	ListHiringProposals(receptionistID string) ([]models.ReceptionistHiringProposal, error)
	RespondToHiringProposal(receptionistID, proposalID, action string, message *string) (*models.ReceptionistHiringProposal, error)
	ListHiringProposalMessages(receptionistID, proposalID string) ([]models.ReceptionistHiringMessage, error)
	CreateHiringProposalMessage(receptionistID, proposalID string, message string) (*models.ReceptionistHiringMessage, error)
	UpdateReceptionistProfile(receptionistID string, req models.ReceptionistProfileUpdateRequest) error
	IsReceptionistAssignedToDoctor(receptionistID string, doctorID string) (bool, error)
	UpdateReceptionistProfilePhoto(receptionistID string, file multipart.File, handler *multipart.FileHeader) (string, error)
}

// ReceptionistPatientServiceInterface defines the interface for receptionist patient management.
type ReceptionistPatientServiceInterface interface {
	SearchPatients(receptionistID string, req models.PatientSearchRequest) ([]models.PatientSearchResult, int, error)
	GetPatientDetailedInfo(receptionistID, patientID, doctorID string) (*models.PatientDetailedInfo, []models.PatientAppointmentDetail, error)
	CreatePatient(receptionistID string, req models.CreatePatientRequest) (*models.PatientDetailedInfo, error)
	CreateAppointment(receptionistID string, req models.CreateAppointmentRequest) (*models.PatientAppointmentDetail, error)
	GetAppointmentStats(receptionistID, doctorID string) (*models.AppointmentStats, error)
	GetPatientStats(receptionistID, doctorID string) (*models.PatientStats, error)
	CheckAppointmentConflict(receptionistID, doctorID, startTime, endTime string) ([]map[string]interface{}, error)
}

// PatientServiceInterface defines the interface for the receptionist's patient service.
type PatientServiceInterface interface {
	SearchPatientsForReceptionist(receptionistID, searchTerm string, page, limit int) (map[string]interface{}, error)
	CreatePatient(patientData map[string]interface{}) (map[string]interface{}, error)
	GetPatientsForDoctor(doctorID string, page, limit int, sortBy, sortOrder string) (map[string]interface{}, error)
	GetPatientDetailsForReceptionist(patientID string) (map[string]interface{}, error)
	GetPatientMedicalHistoryForReceptionist(patientID, receptionistID string) (map[string]interface{}, error)
	GetPatientDocumentsForReceptionist(patientID, receptionistID string) (map[string]interface{}, error)
	GetPatientWithAppointmentHistory(patientID, receptionistID string) (map[string]interface{}, error)
	AddPatientNoteForReceptionist(patientID, receptionistID, note string) error
	GetPatientsListForReceptionist(doctorID string) ([]map[string]interface{}, error)
	GetPatientAppointmentHistoryForReceptionist(receptionistID string, filters models.PatientAppointmentHistoryFilters, page, limit int) (map[string]interface{}, error)
}
