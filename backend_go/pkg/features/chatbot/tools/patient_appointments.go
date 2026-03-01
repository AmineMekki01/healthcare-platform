package tools

import (
	"context"
	"encoding/json"
	"fmt"
	"log"

	"github.com/Ingenimax/agent-sdk-go/pkg/interfaces"
	"github.com/jackc/pgx/v4/pgxpool"
)

type PatientAppointmentsTool struct {
	db *pgxpool.Pool
}

func NewPatientAppointmentsTool(db *pgxpool.Pool) *PatientAppointmentsTool {
	return &PatientAppointmentsTool{db: db}
}

func (t *PatientAppointmentsTool) Name() string {
	return "get_patient_appointments"
}

func (t *PatientAppointmentsTool) Description() string {
	return "Retrieves past and upcoming appointments for a patient scoped to the authenticated doctor."
}

func (t *PatientAppointmentsTool) Parameters() map[string]interfaces.ParameterSpec {
	return map[string]interfaces.ParameterSpec{
		"patient_id": {
			Type:        "string",
			Description: "The ID of the patient",
			Required:    true,
		},
		"doctor_id": {
			Type:        "string",
			Description: "The authenticated doctor ID requesting this patient's appointments",
			Required:    true,
		},
		"limit": {
			Type:        "integer",
			Description: "Maximum number of appointments to retrieve (default 10)",
			Required:    false,
		},
	}
}

func (t *PatientAppointmentsTool) Run(ctx context.Context, input string) (string, error) {
	return t.Execute(ctx, input)
}

func (t *PatientAppointmentsTool) Execute(ctx context.Context, argsStr string) (string, error) {
	var args struct {
		PatientID string `json:"patient_id"`
		DoctorID  string `json:"doctor_id"`
		Limit     int    `json:"limit"`
	}
	if err := json.Unmarshal([]byte(argsStr), &args); err != nil {
		log.Printf("Failed to parse arguments: %v", err)
		return "", fmt.Errorf("failed to parse arguments: %w", err)
	}

	if args.Limit == 0 {
		args.Limit = 10
	}
	if args.PatientID == "" {
		return "", fmt.Errorf("patient_id is required")
	}
	if args.DoctorID == "" {
		return "", fmt.Errorf("doctor_id is required")
	}

	return t.executeInternal(ctx, args.PatientID, args.DoctorID, args.Limit)
}

func (t *PatientAppointmentsTool) executeInternal(ctx context.Context, patientID, doctorID string, limit int) (string, error) {
	query := `
		SELECT a.appointment_id, a.appointment_start, a.appointment_end, a.title,
			a.doctor_id, d.first_name, d.last_name, d.specialty_code,
			COALESCE(mr.report_id IS NOT NULL, false) AS has_report
		FROM appointments a
		JOIN doctor_info d ON a.doctor_id = d.doctor_id
		LEFT JOIN medical_reports mr ON a.appointment_id = mr.appointment_id
		WHERE a.patient_id = $1
		  AND a.doctor_id = $2
		  AND COALESCE(a.is_doctor_patient, false) = false
		ORDER BY a.appointment_start DESC
		LIMIT $3
	`

	rows, err := t.db.Query(ctx, query, patientID, doctorID, limit)
	if err != nil {
		log.Printf("Failed to query appointments: %v", err)
		b, _ := json.Marshal(map[string]interface{}{"error": "Appointment history is currently unavailable due to a system error."})
		return string(b), nil
	}
	defer rows.Close()

	var appointments []map[string]interface{}
	for rows.Next() {
		var (
			appointmentID, doctorIDValue, doctorFirstName, doctorLastName, specialty interface{}
			appointmentStart, appointmentEnd                                         interface{}
			title                                                                    string
			hasReport                                                                bool
		)
		if err := rows.Scan(
			&appointmentID,
			&appointmentStart,
			&appointmentEnd,
			&title,
			&doctorIDValue,
			&doctorFirstName,
			&doctorLastName,
			&specialty,
			&hasReport,
		); err != nil {
			log.Printf("Failed to scan appointment row: %v", err)
			continue
		}

		doctorName := fmt.Sprintf("Dr. %v %v", doctorFirstName, doctorLastName)
		appointments = append(appointments, map[string]interface{}{
			"appointment_id":     fmt.Sprint(appointmentID),
			"date":               fmt.Sprint(appointmentStart),
			"end_time":           fmt.Sprint(appointmentEnd),
			"title":              title,
			"doctor":             map[string]interface{}{"id": fmt.Sprint(doctorIDValue), "name": doctorName, "specialty": fmt.Sprint(specialty)},
			"has_medical_report": hasReport,
		})
	}

	result := map[string]interface{}{
		"total_appointments": len(appointments),
		"appointments":       appointments,
	}

	b, _ := json.Marshal(result)
	return string(b), nil
}
