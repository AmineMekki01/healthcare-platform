package service

import (
	"context"
	"fmt"
	"strings"
)

func (s *ChatbotService) SearchPatients(ctx context.Context, doctorID, query string, limit int) ([]map[string]interface{}, error) {
	if limit <= 0 {
		limit = 5
	}

	results, err := s.repo.SearchPatients(ctx, doctorID, query, limit)
	if err != nil {
		return nil, fmt.Errorf("failed to search patients: %w", err)
	}

	var patients []map[string]interface{}
	for _, result := range results {
		fName := result.FirstName
		lName := result.LastName
		fullName := strings.TrimSpace(strings.Join([]string{fName, lName}, " "))

		patient := map[string]interface{}{
			"patient_id":   result.PatientID,
			"username":     result.Username,
			"first_name":   fName,
			"last_name":    lName,
			"full_name":    fullName,
			"email":        result.Email,
			"phone_number": result.PhoneNumber,
			"age":          nil,
			"sex":          result.Sex,
			"location":     result.Location,
		}

		if result.Age != nil {
			patient["age"] = *result.Age
		}

		patients = append(patients, patient)
	}

	if patients == nil {
		patients = make([]map[string]interface{}, 0)
	}

	return []map[string]interface{}{
		{
			"total_patients": len(patients),
			"patients":       patients,
		},
	}, nil
}
