package tools

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/Ingenimax/agent-sdk-go/pkg/interfaces"
	"github.com/jackc/pgx/v4"
	"github.com/jackc/pgx/v4/pgxpool"
)

type PatientInfoTool struct {
	db *pgxpool.Pool
}

func NewPatientInfoTool(db *pgxpool.Pool) *PatientInfoTool {
	return &PatientInfoTool{db: db}
}

func (t *PatientInfoTool) Name() string {
	return "get_patient_basic_info"
}

func (t *PatientInfoTool) Description() string {
	return "Retrieves basic patient information including demographics, allergies, blood type, and emergency contacts given a patient ID."
}

func (t *PatientInfoTool) Parameters() map[string]interfaces.ParameterSpec {
	return map[string]interfaces.ParameterSpec{
		"patient_id": {
			Type:        "string",
			Description: "The ID of the patient",
			Required:    true,
		},
		"doctor_id": {
			Type:        "string",
			Description: "The authenticated doctor ID requesting this patient context",
			Required:    true,
		},
	}
}

func (t *PatientInfoTool) Run(ctx context.Context, input string) (string, error) {
	return t.Execute(ctx, input)
}

func (t *PatientInfoTool) Execute(ctx context.Context, argsStr string) (string, error) {
	var args struct {
		PatientID string `json:"patient_id"`
		DoctorID  string `json:"doctor_id"`
	}
	if err := json.Unmarshal([]byte(argsStr), &args); err != nil {
		return "", fmt.Errorf("failed to parse arguments: %w", err)
	}

	if args.PatientID == "" {
		return "", fmt.Errorf("patient_id is required")
	}
	if args.DoctorID == "" {
		return "", fmt.Errorf("doctor_id is required")
	}

	return t.executeInternal(ctx, args.PatientID, args.DoctorID)
}

func (t *PatientInfoTool) executeInternal(ctx context.Context, patientID, doctorID string) (string, error) {
	query := `
		SELECT p.patient_id, p.username, p.first_name, p.last_name, p.age, p.sex,
			email, phone_number, birth_date, street_address, city_name,
			state_name, zip_code, country_name, bio, location,
			created_at, updated_at
		FROM patient_info p
		WHERE p.patient_id = $1
		  AND p.is_verified = true
		  AND EXISTS (
			SELECT 1
			FROM appointments a
			WHERE a.patient_id = p.patient_id
			  AND a.doctor_id = $2
			  AND COALESCE(a.is_doctor_patient, false) = false
		)
	`

	var (
		id, username, firstName, lastName, sex, email, phoneNumber string
		age                                                        int
		birthDate, createdAt, updatedAt                            interface{}
		streetAddress, cityName, stateName, zipCode                string
		countryName, location                                      string
		bio                                                        interface{}
	)

	err := t.db.QueryRow(ctx, query, patientID, doctorID).Scan(
		&id,
		&username,
		&firstName,
		&lastName,
		&age,
		&sex,
		&email,
		&phoneNumber,
		&birthDate,
		&streetAddress,
		&cityName,
		&stateName,
		&zipCode,
		&countryName,
		&bio,
		&location,
		&createdAt,
		&updatedAt,
	)
	if err != nil {
		if err == pgx.ErrNoRows {
			b, _ := json.Marshal(map[string]interface{}{"error": "Patient not found or not verified"})
			return string(b), nil
		}
		b, _ := json.Marshal(map[string]interface{}{"error": fmt.Sprintf("Database error: %v", err)})
		return string(b), nil
	}

	toStringOrNil := func(v interface{}) interface{} {
		if v == nil {
			return nil
		}
		return fmt.Sprint(v)
	}

	result := map[string]interface{}{
		"patient_id":   id,
		"username":     username,
		"first_name":   firstName,
		"last_name":    lastName,
		"full_name":    fmt.Sprintf("%s %s", firstName, lastName),
		"age":          age,
		"sex":          sex,
		"email":        email,
		"phone_number": phoneNumber,
		"birth_date":   toStringOrNil(birthDate),
		"address": map[string]interface{}{
			"street":       streetAddress,
			"city":         cityName,
			"state":        stateName,
			"zip_code":     zipCode,
			"country":      countryName,
			"full_address": location,
		},
		"bio":        toStringOrNil(bio),
		"created_at": toStringOrNil(createdAt),
		"updated_at": toStringOrNil(updatedAt),
	}

	b, _ := json.Marshal(result)
	return string(b), nil
}
