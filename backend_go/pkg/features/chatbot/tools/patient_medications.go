package tools

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/Ingenimax/agent-sdk-go/pkg/interfaces"
	"github.com/jackc/pgx/v4/pgxpool"
)

type PatientMedicationsTool struct {
	db *pgxpool.Pool
}

func NewPatientMedicationsTool(db *pgxpool.Pool) *PatientMedicationsTool {
	return &PatientMedicationsTool{db: db}
}

func (t *PatientMedicationsTool) Name() string {
	return "get_patient_medications"
}

func (t *PatientMedicationsTool) Description() string {
	return "Retrieves the current and past medications for a patient, including dosage, frequency, and prescribing doctor."
}

func (t *PatientMedicationsTool) Parameters() map[string]interfaces.ParameterSpec {
	return map[string]interfaces.ParameterSpec{
		"patient_id": {
			Type:        "string",
			Description: "The ID of the patient",
			Required:    true,
		},
		"doctor_id": {
			Type:        "string",
			Description: "The authenticated doctor ID requesting this patient's medications",
			Required:    true,
		},
	}
}

func (t *PatientMedicationsTool) Run(ctx context.Context, input string) (string, error) {
	return t.Execute(ctx, input)
}

func (t *PatientMedicationsTool) Execute(ctx context.Context, argsStr string) (string, error) {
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

func (t *PatientMedicationsTool) executeInternal(ctx context.Context, patientID, doctorID string) (string, error) {
	query := `
		SELECT m.medication_id, m.medication_name, m.dosage, m.frequency, m.duration,
			instructions, prescribing_doctor_name, prescribing_doctor_id,
			report_id, created_at, updated_at
		FROM medications m
		WHERE m.patient_id = $1
		  AND EXISTS (
			SELECT 1
			FROM appointments a
			WHERE a.patient_id = m.patient_id
			  AND a.doctor_id = $2
			  AND COALESCE(a.is_doctor_patient, false) = false
		)
		ORDER BY created_at DESC
	`

	rows, err := t.db.Query(ctx, query, patientID, doctorID)
	if err != nil {
		b, _ := json.Marshal(map[string]interface{}{"error": fmt.Sprintf("Database error: %v", err)})
		return string(b), nil
	}
	defer rows.Close()

	toStringOrNil := func(v interface{}) interface{} {
		if v == nil {
			return nil
		}
		return fmt.Sprint(v)
	}

	var medications []map[string]interface{}
	for rows.Next() {
		var medicationID, name, dosage, frequency, duration, instructions, doctorName, doctorID, reportID interface{}
		var createdAt, updatedAt interface{}
		if err := rows.Scan(
			&medicationID,
			&name,
			&dosage,
			&frequency,
			&duration,
			&instructions,
			&doctorName,
			&doctorID,
			&reportID,
			&createdAt,
			&updatedAt,
		); err != nil {
			continue
		}
		medications = append(medications, map[string]interface{}{
			"medication_id":   toStringOrNil(medicationID),
			"medication_name": toStringOrNil(name),
			"dosage":          toStringOrNil(dosage),
			"frequency":       toStringOrNil(frequency),
			"duration":        toStringOrNil(duration),
			"instructions":    toStringOrNil(instructions),
			"prescribing_doctor": map[string]interface{}{
				"id":   toStringOrNil(doctorID),
				"name": toStringOrNil(doctorName),
			},
			"report_id":       toStringOrNil(reportID),
			"prescribed_date": toStringOrNil(createdAt),
			"last_updated":    toStringOrNil(updatedAt),
		})
	}

	result := map[string]interface{}{
		"total_medications": len(medications),
		"medications":       medications,
	}

	b, _ := json.Marshal(result)
	return string(b), nil
}
