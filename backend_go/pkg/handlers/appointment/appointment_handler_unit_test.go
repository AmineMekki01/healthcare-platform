package appointment

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
	"time"

	"healthcare_backend/pkg/models"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// TestGetAvailabilities_Unit tests the handler with a mock service
func TestGetAvailabilities_Unit(t *testing.T) {
	// Arrange
	mockService := NewMockAppointmentService()
	handler := &AppointmentHandler{
		appointmentService: mockService,
	}

	// Add test data
	availability := models.Availability{
		AvailabilityID: uuid.New().String(),
		DoctorID:       uuid.New().String(),
		Weekday:        "Monday",
		SlotDuration:   30,
	}
	mockService.AddAvailability(availability)

	gin.SetMode(gin.TestMode)
	router := gin.New()
	router.GET("/availabilities", handler.GetAvailabilities)

	// Act
	day := time.Now().Add(24 * time.Hour).Format("2006-01-02")
	currentTime := time.Now().Format(time.RFC3339)
	requestURL := fmt.Sprintf("/availabilities?doctorId=%s&day=%s&currentTime=%s",
		availability.DoctorID, day, url.QueryEscape(currentTime))

	req, _ := http.NewRequest("GET", requestURL, nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	// Assert
	assert.Equal(t, http.StatusOK, w.Code)

	var response map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &response)
	require.NoError(t, err)

	availabilities, ok := response["availabilities"].([]interface{})
	assert.True(t, ok)
	assert.Len(t, availabilities, 1)
}

// TestGetAvailabilities_MissingParams_Unit tests parameter validation
func TestGetAvailabilities_MissingParams_Unit(t *testing.T) {
	// Arrange
	mockService := NewMockAppointmentService()
	handler := &AppointmentHandler{
		appointmentService: mockService,
	}

	gin.SetMode(gin.TestMode)
	router := gin.New()
	router.GET("/availabilities", handler.GetAvailabilities)

	// Act - Missing doctorId
	req, _ := http.NewRequest("GET", "/availabilities?day=2024-01-01&currentTime=2024-01-01T10:00:00Z", nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	// Assert
	assert.Equal(t, http.StatusBadRequest, w.Code)

	var response map[string]string
	err := json.Unmarshal(w.Body.Bytes(), &response)
	require.NoError(t, err)
	assert.Contains(t, response["error"], "doctorId, day, and currentTime are required")
}

// TestGetAvailabilities_ServiceError_Unit tests error handling
func TestGetAvailabilities_ServiceError_Unit(t *testing.T) {
	// Arrange
	mockService := NewMockAppointmentService()
	mockService.GetAvailabilitiesError = assert.AnError
	handler := &AppointmentHandler{
		appointmentService: mockService,
	}

	gin.SetMode(gin.TestMode)
	router := gin.New()
	router.GET("/availabilities", handler.GetAvailabilities)

	// Act
	day := time.Now().Add(24 * time.Hour).Format("2006-01-02")
	currentTime := time.Now().Format(time.RFC3339)
	requestURL := fmt.Sprintf("/availabilities?doctorId=%s&day=%s&currentTime=%s",
		uuid.New().String(), day, url.QueryEscape(currentTime))

	req, _ := http.NewRequest("GET", requestURL, nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	// Assert
	assert.Equal(t, http.StatusInternalServerError, w.Code)

	var response map[string]string
	err := json.Unmarshal(w.Body.Bytes(), &response)
	require.NoError(t, err)
	assert.Equal(t, response["error"], assert.AnError.Error())
}

// TestCreateReservation_Unit tests reservation creation with mock
func TestCreateReservation_Unit(t *testing.T) {
	// Arrange
	mockService := NewMockAppointmentService()
	handler := &AppointmentHandler{
		appointmentService: mockService,
	}

	gin.SetMode(gin.TestMode)
	router := gin.New()
	router.POST("/reservations", handler.CreateReservation)

	// Act
	reservation := models.Reservation{
		DoctorID:         uuid.New().String(),
		PatientID:        uuid.New().String(),
		AppointmentStart: time.Now().Add(24 * time.Hour),
		AppointmentEnd:   time.Now().Add(24 * time.Hour).Add(30 * time.Minute),
		Title:            "Test Appointment",
		IsDoctorPatient:  false,
	}

	body, _ := json.Marshal(reservation)
	req, _ := http.NewRequest("POST", "/reservations", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	// Assert
	assert.Equal(t, http.StatusCreated, w.Code)

	// Verify the mock received the reservation
	assert.Len(t, mockService.reservations, 1)
	assert.Equal(t, reservation.DoctorID, mockService.reservations[0].DoctorID)
	assert.Equal(t, reservation.PatientID, mockService.reservations[0].PatientID)
	assert.Equal(t, reservation.Title, mockService.reservations[0].Title)
}

// TestGetReport_Unit tests report retrieval with mock
func TestGetReport_Unit(t *testing.T) {
	// Arrange
	mockService := NewMockAppointmentService()
	handler := &AppointmentHandler{
		appointmentService: mockService,
	}

	// Add test report
	report := models.MedicalReport{
		ReportID:         uuid.New(),
		PatientID:        uuid.New().String(),
		DoctorID:         uuid.New(),
		PatientFirstName: "John",
		PatientLastName:  "Doe",
		DiagnosisName:    stringPtr("Test Diagnosis"),
		DiagnosisMade:    true,
	}
	mockService.AddReport(report)

	gin.SetMode(gin.TestMode)
	router := gin.New()

	// Add auth middleware
	router.Use(func(c *gin.Context) {
		c.Set("userId", report.DoctorID.String())
		c.Set("userType", "doctor")
		c.Next()
	})

	router.GET("/reports/:reportId", handler.GetReport)

	// Act
	req, _ := http.NewRequest("GET", "/reports/"+report.ReportID.String(), nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	// Assert
	assert.Equal(t, http.StatusOK, w.Code)

	var response models.MedicalReport
	err := json.Unmarshal(w.Body.Bytes(), &response)
	require.NoError(t, err)
	assert.Equal(t, report.ReportID, response.ReportID)
	assert.Equal(t, report.PatientFirstName, response.PatientFirstName)
	assert.Equal(t, *report.DiagnosisName, *response.DiagnosisName)
}

// TestGetReport_NotFound_Unit tests 404 handling with mock
func TestGetReport_NotFound_Unit(t *testing.T) {
	// Arrange
	mockService := NewMockAppointmentService()
	mockService.GetReportError = assert.AnError
	handler := &AppointmentHandler{
		appointmentService: mockService,
	}

	gin.SetMode(gin.TestMode)
	router := gin.New()

	// Add auth middleware
	router.Use(func(c *gin.Context) {
		c.Set("userId", uuid.New().String())
		c.Set("userType", "doctor")
		c.Next()
	})

	router.GET("/reports/:reportId", handler.GetReport)

	// Act
	req, _ := http.NewRequest("GET", "/reports/"+uuid.New().String(), nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	// Assert
	assert.Equal(t, http.StatusInternalServerError, w.Code)

	var response map[string]string
	err := json.Unmarshal(w.Body.Bytes(), &response)
	require.NoError(t, err)
	assert.Equal(t, response["error"], "Failed to retrieve report")
}

// Helper function
func stringPtr(s string) *string {
	return &s
}
