package doctor

import (
	"healthcare_backend/pkg/models"

	"github.com/jackc/pgx/v4/pgxpool"
)

// Service defines the interface for doctor operations.
type Service interface {
	GetDBPool() *pgxpool.Pool
	EmailExists(email string) (bool, error)
	UsernameExists(username string) (bool, error)
	RegisterDoctor(doctor models.Doctor) (*models.Doctor, error)
	LoginDoctor(email, password string) (*models.Doctor, string, string, error)
	GetDoctorByID(doctorID string) (*models.Doctor, error)
	SearchDoctors(query, specialty, location string, userLatitude, userLongitude float64) ([]models.Doctor, error)
	SearchDoctorsWithSort(query, specialty, location string, userLatitude, userLongitude float64, sortBy string) ([]models.Doctor, error)
	SearchDoctorsWithSortAndFilters(query, specialty, location string, userLatitude, userLongitude float64, sortBy string, minFee, maxFee *int, insuranceCodes []string) ([]models.Doctor, error)
	MarkAccountAsVerified(email string) error
	GetDoctorPatients(doctorID string) ([]map[string]interface{}, error)
	GetDoctorStaff(doctorID string) ([]models.Receptionist, error)
	SearchStaff(doctorID, query string, filters map[string]string) ([]models.Receptionist, error)
	GetDoctorStaffEmploymentHistory(doctorID string) ([]map[string]interface{}, error)
	GetTalentPool() ([]models.Receptionist, error)
	HireReceptionist(doctorID, receptionistID string, message *string) (*models.ReceptionistHiringProposal, error)
	ListHiringProposalsForDoctor(doctorID string) ([]map[string]interface{}, error)
	WithdrawHiringProposal(doctorID, proposalID string) (map[string]interface{}, error)
	GetReceptionistByID(receptionistID string) (*models.Receptionist, error)
	DismissReceptionist(doctorID, receptionistID, reason string) error
}
