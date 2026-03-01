package tools

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/Ingenimax/agent-sdk-go/pkg/interfaces"
	"github.com/jackc/pgx/v4/pgxpool"
)

type AppointmentReportTool struct {
	db *pgxpool.Pool
}

func NewAppointmentReportTool(db *pgxpool.Pool) *AppointmentReportTool {
	return &AppointmentReportTool{db: db}
}

func (t *AppointmentReportTool) Name() string {
	return "get_appointments_report_content"
}

func (t *AppointmentReportTool) Description() string {
	return "Retrieves the detailed clinical report content for a specific appointment."
}

func (t *AppointmentReportTool) Parameters() map[string]interfaces.ParameterSpec {
	return map[string]interfaces.ParameterSpec{
		"appointment_id": {
			Type:        "string",
			Description: "The ID of the appointment",
			Required:    true,
		},
		"doctor_id": {
			Type:        "string",
			Description: "The authenticated doctor ID requesting this appointment report",
			Required:    true,
		},
	}
}

func (t *AppointmentReportTool) Run(ctx context.Context, input string) (string, error) {
	return t.Execute(ctx, input)
}

func (t *AppointmentReportTool) Execute(ctx context.Context, argsStr string) (string, error) {
	var args struct {
		AppointmentID string `json:"appointment_id"`
		DoctorID      string `json:"doctor_id"`
	}
	if err := json.Unmarshal([]byte(argsStr), &args); err != nil {
		return "", fmt.Errorf("failed to parse arguments: %w", err)
	}

	if args.AppointmentID == "" {
		return "", fmt.Errorf("appointment_id is required")
	}
	if args.DoctorID == "" {
		return "", fmt.Errorf("doctor_id is required")
	}

	return t.executeInternal(ctx, args.AppointmentID, args.DoctorID)
}

func (t *AppointmentReportTool) executeInternal(ctx context.Context, appointmentID, doctorID string) (string, error) {
	query := `
		SELECT mr.appointment_id, mr.patient_first_name, mr.patient_last_name,
			mr.doctor_first_name, mr.doctor_last_name, mr.diagnosis_made,
			mr.diagnosis_name, mr.diagnosis_details, mr.report_content,
			mr.referral_needed, mr.referral_specialty, mr.referral_doctor_name,
			mr.referral_message
		FROM medical_reports mr
		JOIN appointments a ON a.appointment_id = mr.appointment_id
		WHERE mr.appointment_id = $1
		  AND a.doctor_id = $2
		  AND COALESCE(a.is_doctor_patient, false) = false
		ORDER BY mr.created_at DESC
	`

	rows, err := t.db.Query(ctx, query, appointmentID, doctorID)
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

	reports := make([]map[string]interface{}, 0)
	for rows.Next() {
		var (
			appointmentIDValue, patientFirstName, patientLastName interface{}
			doctorFirstName, doctorLastName                       interface{}
			diagnosisMade, diagnosisName, diagnosisDetails        interface{}
			reportContent                                         interface{}
			referralNeeded, referralSpecialty                     interface{}
			referralDoctorName, referralMessage                   interface{}
		)

		if err := rows.Scan(
			&appointmentIDValue,
			&patientFirstName,
			&patientLastName,
			&doctorFirstName,
			&doctorLastName,
			&diagnosisMade,
			&diagnosisName,
			&diagnosisDetails,
			&reportContent,
			&referralNeeded,
			&referralSpecialty,
			&referralDoctorName,
			&referralMessage,
		); err != nil {
			continue
		}

		reports = append(reports, map[string]interface{}{
			"appointment_id":       toStringOrNil(appointmentIDValue),
			"patient_first_name":   toStringOrNil(patientFirstName),
			"patient_last_name":    toStringOrNil(patientLastName),
			"doctor_first_name":    toStringOrNil(doctorFirstName),
			"doctor_last_name":     toStringOrNil(doctorLastName),
			"diagnosis_made":       diagnosisMade,
			"diagnosis_name":       toStringOrNil(diagnosisName),
			"diagnosis_details":    toStringOrNil(diagnosisDetails),
			"report_content":       toStringOrNil(reportContent),
			"referral_needed":      referralNeeded,
			"referral_specialty":   toStringOrNil(referralSpecialty),
			"referral_doctor_name": toStringOrNil(referralDoctorName),
			"referral_message":     toStringOrNil(referralMessage),
		})
	}

	result := map[string]interface{}{
		"total_reports": len(reports),
		"reports":       reports,
	}

	b, _ := json.Marshal(result)
	return string(b), nil
}
