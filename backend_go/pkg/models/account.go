package models

import (
	"time"

	"github.com/google/uuid"
)

type Account struct {
	AccountID      uuid.UUID `json:"accountId"`
	CIN            string    `json:"cin"`
	Email          string    `json:"email"`
	FirstName      string    `json:"firstName,omitempty"`
	FirstNameAr    string    `json:"firstNameAr,omitempty"`
	LastName       string    `json:"lastName,omitempty"`
	LastNameAr     string    `json:"lastNameAr,omitempty"`
	PhoneNumber    string    `json:"phoneNumber"`
	HashedPassword string    `json:"-"`
	Salt           string    `json:"-"`
	EmailVerified  bool      `json:"emailVerified"`
	IsActive       bool      `json:"isActive"`
	CreatedAt      time.Time `json:"createdAt"`
	UpdatedAt      time.Time `json:"updatedAt"`
}

type AccountProfileIDs struct {
	DoctorID       string `json:"doctorId,omitempty"`
	PatientID      string `json:"patientId,omitempty"`
	ReceptionistID string `json:"receptionistId,omitempty"`
}

type AccountAuthContext struct {
	AccountID        string            `json:"accountId"`
	CIN              string            `json:"cin,omitempty"`
	Email            string            `json:"email"`
	FirstName        string            `json:"firstName,omitempty"`
	FirstNameAr      string            `json:"firstNameAr,omitempty"`
	LastName         string            `json:"lastName,omitempty"`
	LastNameAr       string            `json:"lastNameAr,omitempty"`
	PhoneNumber      string            `json:"phoneNumber,omitempty"`
	Roles            []string          `json:"roles"`
	ActiveRole       string            `json:"activeRole"`
	UserID           string            `json:"userId"`
	AssignedDoctorID *uuid.UUID        `json:"assignedDoctorId,omitempty"`
	ProfileIDsByRole AccountProfileIDs `json:"profileIdsByRole"`
}
