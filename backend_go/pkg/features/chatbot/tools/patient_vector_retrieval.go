package tools

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"strings"

	"healthcare_backend/pkg/features/chatbot/vector"

	"github.com/Ingenimax/agent-sdk-go/pkg/interfaces"
	"github.com/jackc/pgx/v4/pgxpool"
	openaiapi "github.com/openai/openai-go/v2"
	"github.com/openai/openai-go/v2/option"
	"github.com/qdrant/go-client/qdrant"
)

const (
	defaultPatientVectorSearchLimit = 5
	maxPatientVectorSearchLimit     = 15
	defaultEmbeddingModel           = "text-embedding-3-small"
	patientVectorCollectionName     = "medical_records"
)

type PatientVectorRetrievalTool struct {
	db             *pgxpool.Pool
	vector         *vector.VectorAdapter
	openAIAPIKey   string
	embeddingModel string
}

func NewPatientVectorRetrievalTool(db *pgxpool.Pool, vectorAdapter *vector.VectorAdapter, openAIAPIKey string) *PatientVectorRetrievalTool {
	embeddingModel := strings.TrimSpace(os.Getenv("OPENAI_EMBEDDING_MODEL"))
	if embeddingModel == "" {
		embeddingModel = defaultEmbeddingModel
	}

	return &PatientVectorRetrievalTool{
		db:             db,
		vector:         vectorAdapter,
		openAIAPIKey:   strings.TrimSpace(openAIAPIKey),
		embeddingModel: embeddingModel,
	}
}

func (t *PatientVectorRetrievalTool) Name() string {
	return "search_patient_vector_records"
}

func (t *PatientVectorRetrievalTool) Description() string {
	return "Performs semantic retrieval over vectorized patient medical records from the medical_records collection using the provided query."
}

func (t *PatientVectorRetrievalTool) Parameters() map[string]interfaces.ParameterSpec {
	return map[string]interfaces.ParameterSpec{
		"patient_id": {
			Type:        "string",
			Description: "The ID of the patient",
			Required:    true,
		},
		"doctor_id": {
			Type:        "string",
			Description: "The authenticated doctor ID requesting this patient's vector records",
			Required:    true,
		},
		"query": {
			Type:        "string",
			Description: "Semantic question/query used to retrieve relevant record chunks",
			Required:    true,
		},
		"limit": {
			Type:        "integer",
			Description: "Maximum number of chunks to return (default 5, max 15)",
			Required:    false,
		},
	}
}

func (t *PatientVectorRetrievalTool) Run(ctx context.Context, input string) (string, error) {
	return t.Execute(ctx, input)
}

func (t *PatientVectorRetrievalTool) Execute(ctx context.Context, argsStr string) (string, error) {
	var args struct {
		PatientID string `json:"patient_id"`
		DoctorID  string `json:"doctor_id"`
		Query     string `json:"query"`
		Limit     int    `json:"limit"`
	}
	if err := json.Unmarshal([]byte(argsStr), &args); err != nil {
		return "", fmt.Errorf("failed to parse arguments: %w", err)
	}

	if strings.TrimSpace(args.PatientID) == "" {
		return "", fmt.Errorf("patient_id is required")
	}
	if strings.TrimSpace(args.DoctorID) == "" {
		return "", fmt.Errorf("doctor_id is required")
	}
	if strings.TrimSpace(args.Query) == "" {
		return "", fmt.Errorf("query is required")
	}

	if args.Limit <= 0 {
		args.Limit = defaultPatientVectorSearchLimit
	}
	if args.Limit > maxPatientVectorSearchLimit {
		args.Limit = maxPatientVectorSearchLimit
	}

	return t.executeInternal(ctx, strings.TrimSpace(args.PatientID), strings.TrimSpace(args.DoctorID), strings.TrimSpace(args.Query), args.Limit)
}

func (t *PatientVectorRetrievalTool) executeInternal(ctx context.Context, patientID, doctorID, query string, limit int) (string, error) {
	log.Printf("[chatbot-agent] vector retrieval start patient_id=%s doctor_id=%s limit=%d query_len=%d", patientID, doctorID, limit, len(query))

	if t.vector == nil {
		return vectorToolMarshalError("Vector retrieval is not configured")
	}
	if t.openAIAPIKey == "" {
		return vectorToolMarshalError("OPENAI_API_KEY is missing for vector retrieval")
	}

	hasAccess, err := t.ensureDoctorPatientAccess(ctx, patientID, doctorID)
	if err != nil {
		return vectorToolMarshalError(fmt.Sprintf("Failed to verify doctor-patient access: %v", err))
	}
	if !hasAccess {
		return vectorToolMarshalError("Access denied for this patient's records")
	}

	queryVector, err := t.generateQueryEmbedding(ctx, query)
	if err != nil {
		return vectorToolMarshalError(fmt.Sprintf("Failed to generate query embedding: %v", err))
	}
	log.Printf("[chatbot-agent] vector retrieval embedding ready patient_id=%s dims=%d", patientID, len(queryVector))

	type searchPlan struct {
		label  string
		filter *qdrant.Filter
	}

	plans := []searchPlan{
		{
			label: "patient_id + included_in_rag=true",
			filter: &qdrant.Filter{Must: []*qdrant.Condition{
				qdrant.NewMatchKeyword("patient_id", patientID),
				qdrant.NewMatchBool("included_in_rag", true),
			}},
		},
		{
			label: "patient_id only (legacy fallback)",
			filter: &qdrant.Filter{Must: []*qdrant.Condition{
				qdrant.NewMatchKeyword("patient_id", patientID),
			}},
		},
		{
			label: "chunk_metadata.patient_id (legacy nested fallback)",
			filter: &qdrant.Filter{Must: []*qdrant.Condition{
				qdrant.NewMatchKeyword("chunk_metadata.patient_id", patientID),
			}},
		},
	}

	var (
		points      []*qdrant.ScoredPoint
		searchLabel string
	)

	for _, plan := range plans {
		points, err = t.vector.Search(ctx, patientVectorCollectionName, queryVector, uint64(limit), plan.filter)
		if err != nil {
			log.Printf("[chatbot-agent] vector retrieval search failed patient_id=%s plan=%q err=%v", patientID, plan.label, err)
			return vectorToolMarshalError(fmt.Sprintf("Vector search failed: %v", err))
		}

		if len(points) > 0 {
			searchLabel = plan.label
			break
		}
	}

	if searchLabel == "" {
		searchLabel = plans[0].label
	}

	log.Printf("[chatbot-agent] vector retrieval search completed patient_id=%s points=%d plan=%q", patientID, len(points), searchLabel)

	documents := make([]map[string]interface{}, 0, len(points))
	for _, point := range points {
		payload := vectorToolPayloadToMap(point.Payload)
		chunkMetadata := vectorToolMapFromAny(payload["chunk_metadata"])

		chunkText := vectorToolStringFromAny(payload["chunk_text"])
		if chunkText == "" {
			chunkText = vectorToolStringFromAny(payload["content"])
		}
		contentPreview := vectorToolStringFromAny(payload["content_preview"])
		if contentPreview == "" {
			contentPreview = vectorToolStringFromAny(chunkMetadata["content_preview"])
		}
		if contentPreview == "" && chunkText != "" {
			contentPreview = vectorToolTruncateRunes(chunkText, 320)
		}

		documentID := payload["document_id"]
		if documentID == nil {
			documentID = chunkMetadata["chunk_id"]
		}

		fileName := payload["file_name"]
		if fileName == nil {
			fileName = chunkMetadata["file_name"]
		}

		fileType := payload["file_type"]
		if fileType == nil {
			fileType = chunkMetadata["file_type"]
		}

		mimeType := payload["mime_type"]
		if mimeType == nil {
			mimeType = chunkMetadata["file_content_type"]
		}

		s3Key := payload["s3_key"]
		if s3Key == nil {
			s3Key = chunkMetadata["file_s3_path"]
		}

		documents = append(documents, map[string]interface{}{
			"score":             point.Score,
			"content_preview":   contentPreview,
			"chunk_text":        chunkText,
			"document_id":       documentID,
			"file_name":         fileName,
			"file_type":         fileType,
			"mime_type":         mimeType,
			"chunk_index":       payload["chunk_index"],
			"chunk_token_count": payload["chunk_token_count"],
			"s3_key":            s3Key,
			"source_collection": payload["collection"],
			"processed_at":      payload["processed_at"],
		})
		log.Printf("[chatbot-agent] retrieved document: %v", documents)
	}

	if len(documents) == 0 {
		log.Printf("[chatbot-agent] vector retrieval produced no documents patient_id=%s (collection=%s). likely causes: ingestion not completed, included_in_rag=false, or legacy collection mismatch", patientID, patientVectorCollectionName)
	}

	result := map[string]interface{}{
		"documents":      documents,
		"total_found":    len(documents),
		"search_context": "patient-vector-semantic",
		"query_used":     query,
		"collection":     patientVectorCollectionName,
		"search_plan":    searchLabel,
	}

	b, _ := json.Marshal(result)
	return string(b), nil
}

func (t *PatientVectorRetrievalTool) ensureDoctorPatientAccess(ctx context.Context, patientID, doctorID string) (bool, error) {
	query := `
		SELECT EXISTS (
			SELECT 1
			FROM appointments a
			WHERE a.patient_id = $1
			  AND a.doctor_id = $2
			  AND COALESCE(a.is_doctor_patient, false) = false
		)
	`

	var hasAccess bool
	if err := t.db.QueryRow(ctx, query, patientID, doctorID).Scan(&hasAccess); err != nil {
		log.Printf("[chatbot-agent] failed to verify doctor-patient access: %v", err)
		return false, err
	}

	return hasAccess, nil
}

func (t *PatientVectorRetrievalTool) generateQueryEmbedding(ctx context.Context, query string) ([]float32, error) {
	client := openaiapi.NewClient(option.WithAPIKey(t.openAIAPIKey))
	resp, err := client.Embeddings.New(ctx, openaiapi.EmbeddingNewParams{
		Model: openaiapi.EmbeddingModel(t.embeddingModel),
		Input: openaiapi.EmbeddingNewParamsInputUnion{OfArrayOfStrings: []string{query}},
	})
	if err != nil {
		log.Printf("[chatbot-agent] failed to generate query embedding: %v", err)
		return nil, err
	}
	if len(resp.Data) == 0 {
		log.Printf("[chatbot-agent] OpenAI returned no embedding vectors")
		return nil, fmt.Errorf("OpenAI returned no embedding vectors")
	}

	vectorValues := vectorToolToFloat32Slice(resp.Data[0].Embedding)
	if len(vectorValues) == 0 {
		log.Printf("[chatbot-agent] OpenAI returned an empty embedding vector")
		return nil, fmt.Errorf("OpenAI returned an empty embedding vector")
	}

	return vectorValues, nil
}

func vectorToolToFloat32Slice(values []float64) []float32 {
	out := make([]float32, len(values))
	for idx, value := range values {
		out[idx] = float32(value)
	}
	return out
}

func vectorToolPayloadToMap(payload map[string]*qdrant.Value) map[string]interface{} {
	out := make(map[string]interface{}, len(payload))
	for key, value := range payload {
		if strings.TrimSpace(key) == "" || value == nil {
			continue
		}
		out[key] = vectorToolQdrantValueToInterface(value)
	}
	return out
}

func vectorToolQdrantValueToInterface(v *qdrant.Value) interface{} {
	if v == nil {
		return nil
	}

	switch kind := v.Kind.(type) {
	case *qdrant.Value_NullValue:
		return nil
	case *qdrant.Value_DoubleValue:
		return kind.DoubleValue
	case *qdrant.Value_IntegerValue:
		return kind.IntegerValue
	case *qdrant.Value_StringValue:
		return kind.StringValue
	case *qdrant.Value_BoolValue:
		return kind.BoolValue
	case *qdrant.Value_ListValue:
		values := make([]interface{}, 0, len(kind.ListValue.Values))
		for _, item := range kind.ListValue.Values {
			values = append(values, vectorToolQdrantValueToInterface(item))
		}
		return values
	case *qdrant.Value_StructValue:
		fields := make(map[string]interface{}, len(kind.StructValue.Fields))
		for key, fieldValue := range kind.StructValue.Fields {
			fields[key] = vectorToolQdrantValueToInterface(fieldValue)
		}
		return fields
	default:
		return nil
	}
}

func vectorToolStringFromAny(value interface{}) string {
	if value == nil {
		return ""
	}
	if typed, ok := value.(string); ok {
		return typed
	}
	return fmt.Sprint(value)
}

func vectorToolMapFromAny(value interface{}) map[string]interface{} {
	if value == nil {
		return nil
	}

	typed, ok := value.(map[string]interface{})
	if !ok {
		return nil
	}

	return typed
}

func vectorToolTruncateRunes(text string, maxRunes int) string {
	if maxRunes <= 0 {
		return ""
	}

	runes := []rune(text)
	if len(runes) <= maxRunes {
		return text
	}

	return string(runes[:maxRunes]) + "..."
}

func vectorToolMarshalError(message string) (string, error) {
	b, _ := json.Marshal(map[string]interface{}{"error": message})
	return string(b), nil
}
