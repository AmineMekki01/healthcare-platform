package medicalrecords

import (
	"database/sql"
	"testing"

	"healthcare_backend/pkg/models"

	"github.com/stretchr/testify/assert"
)

func TestEvaluateBaseItemAccess_OwnerAndClinicalRules(t *testing.T) {
	testCases := []struct {
		name               string
		ownerID            string
		folderType         sql.NullString
		patientID          sql.NullString
		callerID           string
		callerUserType     string
		expectedAllowed    bool
		expectDoctorChecks bool
	}{
		{
			name:            "owner always allowed",
			ownerID:         "user-1",
			folderType:      sql.NullString{Valid: true, String: string(models.FolderTypePersonal)},
			patientID:       sql.NullString{},
			callerID:        "user-1",
			callerUserType:  "patient",
			expectedAllowed: true,
		},
		{
			name:            "patient can access own clinical record",
			ownerID:         "doctor-1",
			folderType:      sql.NullString{Valid: true, String: string(models.FolderTypeClinical)},
			patientID:       sql.NullString{Valid: true, String: "patient-1"},
			callerID:        "patient-1",
			callerUserType:  "patient",
			expectedAllowed: true,
		},
		{
			name:               "doctor clinical access needs relationship and consent checks",
			ownerID:            "patient-1",
			folderType:         sql.NullString{Valid: true, String: string(models.FolderTypeClinical)},
			patientID:          sql.NullString{Valid: true, String: "patient-1"},
			callerID:           "doctor-1",
			callerUserType:     "doctor",
			expectedAllowed:    false,
			expectDoctorChecks: true,
		},
		{
			name:            "non owner patient denied for non clinical item",
			ownerID:         "patient-1",
			folderType:      sql.NullString{Valid: true, String: string(models.FolderTypePersonal)},
			patientID:       sql.NullString{},
			callerID:        "patient-2",
			callerUserType:  "patient",
			expectedAllowed: false,
		},
		{
			name:            "unknown folder type defaults to denied",
			ownerID:         "patient-1",
			folderType:      sql.NullString{},
			patientID:       sql.NullString{},
			callerID:        "doctor-1",
			callerUserType:  "doctor",
			expectedAllowed: false,
		},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			allowed, requiresDoctorChecks := evaluateBaseItemAccess(
				tc.ownerID,
				tc.folderType,
				tc.patientID,
				tc.callerID,
				tc.callerUserType,
			)

			assert.Equal(t, tc.expectedAllowed, allowed)
			assert.Equal(t, tc.expectDoctorChecks, requiresDoctorChecks)
		})
	}
}

func TestEvaluateDoctorClinicalAccess(t *testing.T) {
	testCases := []struct {
		name            string
		hasRelationship bool
		hasConsent      bool
		expectedAllowed bool
		consentRequired bool
	}{
		{
			name:            "no relationship denied without consent-required flag",
			hasRelationship: false,
			hasConsent:      false,
			expectedAllowed: false,
			consentRequired: false,
		},
		{
			name:            "relationship without consent denied with consent-required flag",
			hasRelationship: true,
			hasConsent:      false,
			expectedAllowed: false,
			consentRequired: true,
		},
		{
			name:            "relationship and consent allowed",
			hasRelationship: true,
			hasConsent:      true,
			expectedAllowed: true,
			consentRequired: false,
		},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			allowed, consentRequired := evaluateDoctorClinicalAccess(tc.hasRelationship, tc.hasConsent)
			assert.Equal(t, tc.expectedAllowed, allowed)
			assert.Equal(t, tc.consentRequired, consentRequired)
		})
	}
}
