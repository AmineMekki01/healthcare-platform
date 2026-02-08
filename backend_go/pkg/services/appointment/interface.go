package appointment

import (
	"time"

	"healthcare_backend/pkg/models"

	"github.com/google/uuid"
)

// Service defines the interface for appointment operations.
type Service interface {
	GetAssignedDoctorIDForReceptionist(receptionistID string) (string, error)
	GetAvailabilities(doctorId, day, currentTime string) ([]models.Availability, error)
	SetDoctorAvailability(userId, startStr, endStr string, availabilities []models.Availability) error
	ClearDoctorAvailabilities(doctorID string) error
	GetWeeklySchedule(doctorId string, rangeStart, rangeEnd time.Time) (map[string]interface{}, error)
	GetDoctorWeeklySchedule(doctorId string, rangeStart, rangeEnd time.Time) ([]models.Reservation, error)
	CreateReservation(reservation models.Reservation) error
	GetAppointmentStatistics(userID string, userType string) (map[string]int, error)
	GetReservations(userID, userType, timezone string) ([]models.Reservation, error)
	GetReservationsWithViewAs(userID, userType, timezone, viewAs string) ([]models.Reservation, error)
	CancelAppointment(appointmentID uuid.UUID, canceledBy, cancellationReason string) error
	GetAppointmentByID(appointmentID string) (*models.Reservation, error)
	CreateReport(report models.MedicalReport) (*models.MedicalReport, error)
	GetReports(userID, year, month, day, patientName, diagnosisName, referralDoctor string) ([]models.MedicalReport, error)
	GetReport(reportID string) (*models.MedicalReport, error)
	GetPatientMedications(patientID string) ([]models.Medications, error)
	SearchDoctorsForReferral(searchQuery, specialty string, limit int) ([]models.Doctor, error)
	GetReservationsCount(userID, userType, appointmentType string) (map[string]int, error)
	UpdateReport(reportID string, updateData models.MedicalReport) error
	DeleteReport(reportID string) error
}
