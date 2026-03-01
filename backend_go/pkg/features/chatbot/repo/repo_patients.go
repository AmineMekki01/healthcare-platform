package repo

import (
	"context"
	"database/sql"
	"fmt"
)

type PatientResult struct {
	PatientID   string `json:"patient_id"`
	Username    string `json:"username"`
	FirstName   string `json:"first_name"`
	LastName    string `json:"last_name"`
	Email       string `json:"email,omitempty"`
	PhoneNumber string `json:"phone_number,omitempty"`
	Age         *int   `json:"age,omitempty"`
	Sex         string `json:"sex,omitempty"`
	Location    string `json:"location,omitempty"`
}

func (r *ChatbotRepo) SearchPatients(ctx context.Context, doctorID, query string, limit int) ([]PatientResult, error) {
	if limit == 0 {
		limit = 5
	}

	baseQuery := `
		SELECT DISTINCT
			p.patient_id,
			p.username,
			p.first_name,
			p.last_name,
			p.email,
			p.phone_number,
			p.age,
			p.sex,
			p.location
		FROM patient_info p
		INNER JOIN appointments a ON p.patient_id = a.patient_id
		WHERE a.doctor_id = $1
		  AND p.is_verified = true
		  AND COALESCE(a.is_doctor_patient, false) = false
	`

	args := []interface{}{doctorID}
	querySQL := baseQuery
	if query != "" {
		querySQL += `
			AND (
				LOWER(p.first_name) LIKE LOWER($2)
				OR LOWER(p.last_name) LIKE LOWER($2)
				OR LOWER(CONCAT(p.first_name, ' ', p.last_name)) LIKE LOWER($2)
			)
		`
		args = append(args, "%"+query+"%")
	}

	querySQL += fmt.Sprintf(" ORDER BY p.last_name, p.first_name LIMIT $%d", len(args)+1)
	args = append(args, limit)

	rows, err := r.db.Query(ctx, querySQL, args...)
	if err != nil {
		return nil, fmt.Errorf("failed to search patients: %w", err)
	}
	defer rows.Close()

	var results []PatientResult
	for rows.Next() {
		var (
			result                                   PatientResult
			patientID, username, firstName, lastName sql.NullString
			email, phoneNumber, sex, location        sql.NullString
			age                                      sql.NullInt32
		)

		if err := rows.Scan(&patientID, &username, &firstName, &lastName, &email, &phoneNumber, &age, &sex, &location); err != nil {
			continue
		}

		result.PatientID = patientID.String
		result.Username = username.String
		result.FirstName = firstName.String
		result.LastName = lastName.String
		result.Email = email.String
		result.PhoneNumber = phoneNumber.String
		result.Sex = sex.String
		result.Location = location.String

		if age.Valid {
			value := int(age.Int32)
			result.Age = &value
		}

		results = append(results, result)
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("failed while scanning patient rows: %w", err)
	}

	if results == nil {
		results = []PatientResult{}
	}

	return results, nil
}
