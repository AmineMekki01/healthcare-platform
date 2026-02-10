package calendar

import (
	"time"

	"healthcare_backend/pkg/models"

	"github.com/google/uuid"
)

// CalendarServiceInterface defines the interface for calendar operations.
type CalendarServiceInterface interface {
	MigrateLegacyDoctorExceptionsToCalendarEvents() error
	CreateCalendarEvent(doctorID uuid.UUID, req models.CreateCalendarEventRequest) (*models.CalendarEvent, error)
	GetCalendarEvents(doctorID uuid.UUID, startDate, endDate time.Time) ([]models.CalendarEvent, error)
	UpdateCalendarEvent(eventID uuid.UUID, req models.UpdateCalendarEventRequest) error
	DeleteCalendarEvent(eventID uuid.UUID, deleteAll bool) error
	CheckAvailability(doctorID uuid.UUID, startTime time.Time, duration int) (*models.AvailabilityCheckResult, error)
	FindAvailableSlots(doctorID uuid.UUID, startDate, endDate time.Time, duration, limit int) ([]models.AvailableSlot, error)
}

// HolidayServiceInterface defines the interface for holiday operations.
type HolidayServiceInterface interface {
	GetHolidays(countryCode *string, year int, institutionID *uuid.UUID) ([]models.PublicHoliday, error)
	CreateHoliday(req models.CreateHolidayRequest, createdBy uuid.UUID) (*models.PublicHoliday, error)
	UpdateHoliday(holidayID uuid.UUID, req models.CreateHolidayRequest) error
	DeleteHoliday(holidayID uuid.UUID) error
}
