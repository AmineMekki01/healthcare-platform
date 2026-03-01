package tools

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/Ingenimax/agent-sdk-go/pkg/interfaces"
	"github.com/jackc/pgx/v4/pgxpool"
)

type PatientDocumentsTool struct {
	db *pgxpool.Pool
}

func NewPatientDocumentsTool(db *pgxpool.Pool) *PatientDocumentsTool {
	return &PatientDocumentsTool{db: db}
}

func (t *PatientDocumentsTool) Name() string {
	return "get_patient_documents"
}

func (t *PatientDocumentsTool) Description() string {
	return "Retrieves the medical documents metadata for a patient, optionally filtered by keywords."
}

func (t *PatientDocumentsTool) Parameters() map[string]interfaces.ParameterSpec {
	return map[string]interfaces.ParameterSpec{
		"patient_id": {
			Type:        "string",
			Description: "The ID of the patient",
			Required:    true,
		},
		"query": {
			Type:        "string",
			Description: "Optional search query to filter documents",
			Required:    false,
		},
		"doctor_id": {
			Type:        "string",
			Description: "The authenticated doctor ID requesting this patient's documents",
			Required:    true,
		},
		"limit": {
			Type:        "integer",
			Description: "Maximum number of documents to retrieve (default 5)",
			Required:    false,
		},
	}
}

func (t *PatientDocumentsTool) Run(ctx context.Context, input string) (string, error) {
	var args struct {
		PatientID string `json:"patient_id"`
		Query     string `json:"query"`
		DoctorID  string `json:"doctor_id"`
		Limit     int    `json:"limit"`
	}
	if err := json.Unmarshal([]byte(input), &args); err != nil {
		return "", fmt.Errorf("failed to parse arguments: %w", err)
	}

	if args.Limit == 0 {
		args.Limit = 5
	}
	if args.PatientID == "" {
		return "", fmt.Errorf("patient_id is required")
	}
	if args.DoctorID == "" {
		return "", fmt.Errorf("doctor_id is required")
	}

	return t.executeInternal(ctx, args.PatientID, args.DoctorID, args.Query, args.Limit)
}

func (t *PatientDocumentsTool) Execute(ctx context.Context, argsStr string) (string, error) {
	var args struct {
		PatientID string `json:"patient_id"`
		Query     string `json:"query"`
		DoctorID  string `json:"doctor_id"`
		Limit     int    `json:"limit"`
	}
	if err := json.Unmarshal([]byte(argsStr), &args); err != nil {
		return "", fmt.Errorf("failed to parse arguments: %w", err)
	}

	if args.Limit == 0 {
		args.Limit = 5
	}
	if args.PatientID == "" {
		return "", fmt.Errorf("patient_id is required")
	}
	if args.DoctorID == "" {
		return "", fmt.Errorf("doctor_id is required")
	}

	return t.executeInternal(ctx, args.PatientID, args.DoctorID, args.Query, args.Limit)
}

func (t *PatientDocumentsTool) executeInternal(ctx context.Context, patientID, doctorID, query string, limit int) (string, error) {
	searchContext := "patient-specific"
	queryUsed := query
	if queryUsed == "" {
		queryUsed = "medical record patient document"
	}

	dbQuery := `
		SELECT id, name, type, size, extension, path, patient_id, created_at
		FROM folder_file_info
		WHERE patient_id = $1
		  AND EXISTS (
			SELECT 1
			FROM appointments a
			WHERE a.patient_id = folder_file_info.patient_id
			  AND a.doctor_id = $2
			  AND COALESCE(a.is_doctor_patient, false) = false
		)
	`

	args := []interface{}{patientID, doctorID}
	if query != "" {
		searchPattern := "%" + query + "%"
		dbQuery += fmt.Sprintf(" AND (name ILIKE $%d OR COALESCE(path, '') ILIKE $%d OR COALESCE(extension, '') ILIKE $%d)", len(args)+1, len(args)+1, len(args)+1)
		args = append(args, searchPattern)
	}

	dbQuery += fmt.Sprintf(" ORDER BY created_at DESC LIMIT $%d", len(args)+1)
	args = append(args, limit)

	rows, err := t.db.Query(ctx, dbQuery, args...)
	if err != nil {
		b, _ := json.Marshal(map[string]interface{}{"error": fmt.Sprintf("Failed to search documents: %v", err)})
		return string(b), nil
	}
	defer rows.Close()

	toStringOrNil := func(v interface{}) interface{} {
		if v == nil {
			return nil
		}
		return fmt.Sprint(v)
	}

	var documents []map[string]interface{}
	for rows.Next() {
		var id, name, fileType, extension, path, pid, createdAt interface{}
		var size int64
		if err := rows.Scan(&id, &name, &fileType, &size, &extension, &path, &pid, &createdAt); err != nil {
			continue
		}
		documents = append(documents, map[string]interface{}{
			"content_preview":   "",
			"score":             nil,
			"file_name":         toStringOrNil(name),
			"file_type":         toStringOrNil(fileType),
			"file_s3_path":      toStringOrNil(path),
			"patient_id":        toStringOrNil(pid),
			"doctor_id":         nil,
			"source_collection": "folder_file_info",
			"document_id":       toStringOrNil(id),
			"extension":         toStringOrNil(extension),
			"size":              size,
			"created_at":        toStringOrNil(createdAt),
		})
	}

	result := map[string]interface{}{
		"documents":      documents,
		"total_found":    len(documents),
		"search_context": searchContext,
		"query_used":     queryUsed,
	}

	b, _ := json.Marshal(result)
	return string(b), nil
}
