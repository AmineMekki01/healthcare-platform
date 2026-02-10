package patient

import (
	"healthcare_backend/pkg/models"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v4/pgxpool"
)

// Service defines the interface for patient operations.
type Service interface {
	GetDBPool() *pgxpool.Pool
	EmailExists(email string) (bool, error)
	UsernameExists(username string) (bool, error)
	RegisterPatient(patient models.Patient) error
	LoginPatient(email, password string) (*models.Patient, string, string, error)
	GetPatientProfile(patientID string) (*models.Patient, error)
	UpdatePatientProfile(patientID string, updateData map[string]interface{}) (string, error)
	SearchPatients(name, location string, limit, offset int) ([]models.Patient, error)
	VerifyPatient(token string) error
	GetPatientAppointments(patientID string, limit, offset int) ([]models.Reservation, error)
	GetPatientMedicalHistory(patientID string) ([]models.MedicalHistory, error)
	GetPatientMedications(patientID string) ([]models.Medications, error)
	GetDiagnosisDetails(diagnosisID string) (*models.MedicalHistory, error)
	GetDoctorPatients(doctorID uuid.UUID) ([]map[string]interface{}, error)
}
