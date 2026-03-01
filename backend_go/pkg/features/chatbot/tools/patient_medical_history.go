package tools

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/Ingenimax/agent-sdk-go/pkg/interfaces"
	"github.com/jackc/pgx/v4/pgxpool"
)

type PatientMedicalHistoryTool struct {
	db *pgxpool.Pool
}

func NewPatientMedicalHistoryTool(db *pgxpool.Pool) *PatientMedicalHistoryTool {
	return &PatientMedicalHistoryTool{db: db}
}

func (t *PatientMedicalHistoryTool) Name() string {
	return "get_patient_medical_history"
}

func (t *PatientMedicalHistoryTool) Description() string {
	return "Retrieves the medical history records for a patient including conditions, diagnoses, and surgeries."
}

func (t *PatientMedicalHistoryTool) Parameters() map[string]interfaces.ParameterSpec {
	return map[string]interfaces.ParameterSpec{
		"patient_id": {
			Type:        "string",
			Description: "The ID of the patient",
			Required:    true,
		},
		"doctor_id": {
			Type:        "string",
			Description: "The authenticated doctor ID requesting this patient's history",
			Required:    true,
		},
	}
}

func (t *PatientMedicalHistoryTool) Run(ctx context.Context, input string) (string, error) {
	return t.Execute(ctx, input)
}

func (t *PatientMedicalHistoryTool) Execute(ctx context.Context, argsStr string) (string, error) {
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

func (t *PatientMedicalHistoryTool) executeInternal(ctx context.Context, patientID, doctorID string) (string, error) {
	query := `
		SELECT mdh.diag_history_id, mdh.diagnosis_name, mdh.diagnosis_details,
			diagnosis_doctor_name, diagnosis_doctor_id, created_at, updated_at
		FROM medical_diagnosis_history mdh
		WHERE mdh.diagnosis_patient_id = $1
		  AND EXISTS (
			SELECT 1
			FROM appointments a
			WHERE a.patient_id = mdh.diagnosis_patient_id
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

	var history []map[string]interface{}
	for rows.Next() {
		var diagnosisID, diagnosisName, diagnosisDetails, doctorName, doctorID interface{}
		var createdAt, updatedAt interface{}
		if err := rows.Scan(&diagnosisID, &diagnosisName, &diagnosisDetails, &doctorName, &doctorID, &createdAt, &updatedAt); err != nil {
			continue
		}
		history = append(history, map[string]interface{}{
			"diagnosis_id":      toStringOrNil(diagnosisID),
			"diagnosis_name":    toStringOrNil(diagnosisName),
			"diagnosis_details": toStringOrNil(diagnosisDetails),
			"diagnosing_doctor": map[string]interface{}{
				"id":   toStringOrNil(doctorID),
				"name": toStringOrNil(doctorName),
			},
			"diagnosed_date": toStringOrNil(createdAt),
			"last_updated":   toStringOrNil(updatedAt),
		})
	}

	result := map[string]interface{}{
		"total_diagnoses": len(history),
		"medical_history": history,
	}

	b, _ := json.Marshal(result)
	return string(b), nil
}
