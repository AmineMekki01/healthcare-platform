package appointment

import (
	"errors"
	"time"

	"healthcare_backend/pkg/models"

	"github.com/google/uuid"
)

// MockAppointmentService implements appointment.Service interface
type MockAppointmentService struct {
	// Test data storage
	availabilities []models.Availability
	reservations   []models.Reservation
	reports        []models.MedicalReport
	doctors        []models.Doctor

	// Error injection
	GetAvailabilitiesError error
	CreateReservationError error
	GetReportError         error
}

func NewMockAppointmentService() *MockAppointmentService {
	return &MockAppointmentService{
		availabilities: []models.Availability{},
		reservations:   []models.Reservation{},
		reports:        []models.MedicalReport{},
		doctors:        []models.Doctor{},
	}
}

// Implement appointment.Service interface methods needed for tests
func (m *MockAppointmentService) GetAvailabilities(doctorId, day, currentTime string) ([]models.Availability, error) {
	if m.GetAvailabilitiesError != nil {
		return nil, m.GetAvailabilitiesError
	}
	return m.availabilities, nil
}

func (m *MockAppointmentService) CreateReservation(reservation models.Reservation) error {
	if m.CreateReservationError != nil {
		return m.CreateReservationError
	}
	reservation.AppointmentID = uuid.New()
	m.reservations = append(m.reservations, reservation)
	return nil
}

func (m *MockAppointmentService) GetReservations(userID, userType, timezone string) ([]models.Reservation, error) {
	return m.reservations, nil
}

func (m *MockAppointmentService) GetReservationsWithViewAs(userID, userType, timezone, viewAs string) ([]models.Reservation, error) {
	return m.reservations, nil
}

func (m *MockAppointmentService) GetReservationsCount(userID, userType, appointmentType string) (map[string]int, error) {
	return map[string]int{
		"count": len(m.reservations),
	}, nil
}

func (m *MockAppointmentService) CancelAppointment(appointmentID uuid.UUID, canceledBy, cancellationReason string) error {
	for i, res := range m.reservations {
		if res.AppointmentID == appointmentID {
			m.reservations[i].Canceled = true
			m.reservations[i].CanceledBy = &canceledBy
			m.reservations[i].CancellationReason = &cancellationReason
			return nil
		}
	}
	return errors.New("appointment not found")
}

func (m *MockAppointmentService) GetAppointmentByID(appointmentID string) (*models.Reservation, error) {
	for _, res := range m.reservations {
		if res.AppointmentID.String() == appointmentID {
			return &res, nil
		}
	}
	return nil, errors.New("appointment not found")
}

func (m *MockAppointmentService) GetAppointmentStatistics(userID, userType string) (map[string]int, error) {
	return map[string]int{
		"total": len(m.reservations),
	}, nil
}

func (m *MockAppointmentService) SearchDoctorsForReferral(searchQuery, specialty string, limit int) ([]models.Doctor, error) {
	return m.doctors, nil
}

func (m *MockAppointmentService) CreateReport(report models.MedicalReport) (*models.MedicalReport, error) {
	report.ReportID = uuid.New()
	m.reports = append(m.reports, report)
	return &report, nil
}

func (m *MockAppointmentService) GetReports(userID, year, month, day, patientName, diagnosisName, referralDoctor string) ([]models.MedicalReport, error) {
	return m.reports, nil
}

func (m *MockAppointmentService) GetReport(reportID string) (*models.MedicalReport, error) {
	if m.GetReportError != nil {
		return nil, m.GetReportError
	}
	for _, report := range m.reports {
		if report.ReportID.String() == reportID {
			return &report, nil
		}
	}
	return nil, errors.New("no rows in result set")
}

func (m *MockAppointmentService) UpdateReport(reportID string, updateData models.MedicalReport) error {
	for i, report := range m.reports {
		if report.ReportID.String() == reportID {
			m.reports[i] = updateData
			return nil
		}
	}
	return errors.New("report not found")
}

func (m *MockAppointmentService) DeleteReport(reportID string) error {
	for i, report := range m.reports {
		if report.ReportID.String() == reportID {
			m.reports = append(m.reports[:i], m.reports[i+1:]...)
			return nil
		}
	}
	return errors.New("report not found")
}

func (m *MockAppointmentService) GetWeeklySchedule(doctorID string, rangeStart, rangeEnd time.Time) (map[string]interface{}, error) {
	return map[string]interface{}{
		"schedule": []models.WeeklyScheduleEntry{},
	}, nil
}

func (m *MockAppointmentService) GetDoctorWeeklySchedule(doctorID string, rangeStart, rangeEnd time.Time) ([]models.Reservation, error) {
	return m.reservations, nil
}

func (m *MockAppointmentService) SetDoctorAvailability(userId, startStr, endStr string, availabilities []models.Availability) error {
	m.availabilities = append(m.availabilities, availabilities...)
	return nil
}

func (m *MockAppointmentService) ClearDoctorAvailabilities(userId string) error {
	m.availabilities = []models.Availability{}
	return nil
}

func (m *MockAppointmentService) GetAssignedDoctorIDForReceptionist(receptionistID string) (string, error) {
	return uuid.New().String(), nil
}

func (m *MockAppointmentService) GetPatientMedications(patientID string) ([]models.Medications, error) {
	return []models.Medications{}, nil
}

// Helper methods for test setup
func (m *MockAppointmentService) AddAvailability(availability models.Availability) {
	m.availabilities = append(m.availabilities, availability)
}

func (m *MockAppointmentService) AddReport(report models.MedicalReport) {
	if report.ReportID == uuid.Nil {
		report.ReportID = uuid.New()
	}
	m.reports = append(m.reports, report)
}

func (m *MockAppointmentService) AddDoctor(doctor models.Doctor) {
	m.doctors = append(m.doctors, doctor)
}
