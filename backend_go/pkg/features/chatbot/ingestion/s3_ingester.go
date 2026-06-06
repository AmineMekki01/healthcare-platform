package ingestion

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"log"
	"os"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/google/uuid"
	openaiapi "github.com/openai/openai-go/v2"
	"github.com/openai/openai-go/v2/option"

	"healthcare_backend/pkg/features/chatbot/document"
	"healthcare_backend/pkg/features/chatbot/vector"
)

const (
	defaultEmbeddingModel = "text-embedding-3-small"
	maxEmbeddingBatchSize = 96
)

func (i *GoIngester) IngestFromS3(ctx context.Context, s3Client *s3.Client, bucketName string, metadata RecordIngestionMetadata) error {
	s3Key := strings.TrimSpace(metadata.S3Key)
	if s3Key == "" {
		return fmt.Errorf("s3 key is required for ingestion")
	}

	log.Printf("[chatbot-ingestion] start key=%s patient=%s uploader=%s", s3Key, metadata.PatientID, metadata.UploadedByUserID)

	getObjectOutput, err := s3Client.GetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(bucketName),
		Key:    aws.String(s3Key),
	})
	if err != nil {
		return fmt.Errorf("failed to download from S3: %w", err)
	}
	defer getObjectOutput.Body.Close()

	bodyBytes, err := io.ReadAll(getObjectOutput.Body)
	if err != nil {
		return fmt.Errorf("failed to read S3 object body: %w", err)
	}
	reader := bytes.NewReader(bodyBytes)

	mimeType := strings.TrimSpace(metadata.MimeType)
	if mimeType == "" {
		mimeType = mimeFromExtension(metadata.Extension)
	}
	if getObjectOutput.ContentType != nil {
		if contentType := strings.TrimSpace(*getObjectOutput.ContentType); contentType != "" {
			mimeType = contentType
		}
	}
	if mimeType == "" {
		mimeType = "application/octet-stream"
	}

	if !isIngestibleMimeType(mimeType) {
		log.Printf("[chatbot-ingestion] skipping non-ingestible file type key=%s mime=%s", s3Key, mimeType)
		return nil
	}

	extractor := document.GetExtractor(mimeType)
	if extractor == nil {
		return fmt.Errorf("unsupported file type: %s", mimeType)
	}

	text, err := extractor.Extract(ctx, reader)
	if err != nil {
		return fmt.Errorf("failed to extract text: %w", err)
	}
	text = strings.TrimSpace(text)
	if text == "" {
		return fmt.Errorf("no text extracted from document")
	}

	chunks := document.SemanticChunkText(text, document.SemanticChunkOptions{
		MaxTokens:     900,
		MinTokens:     120,
		OverlapTokens: 120,
	})
	if len(chunks) == 0 {
		return fmt.Errorf("no semantic chunks produced")
	}

	if i.vector == nil {
		log.Printf("[chatbot-ingestion] vector adapter not configured, skipping qdrant upload key=%s", s3Key)
		return nil
	}

	chunkTexts := make([]string, 0, len(chunks))
	for _, chunk := range chunks {
		chunkTexts = append(chunkTexts, chunk.Text)
	}

	embeddings, embeddingModel, err := generateOpenAIEmbeddings(ctx, chunkTexts)
	if err != nil {
		return fmt.Errorf("failed to generate OpenAI embeddings: %w", err)
	}
	if len(embeddings) != len(chunks) {
		return fmt.Errorf("embedding count mismatch: got %d embeddings for %d chunks", len(embeddings), len(chunks))
	}
	if len(embeddings) == 0 || len(embeddings[0]) == 0 {
		return fmt.Errorf("empty embedding vectors returned by OpenAI")
	}

	vectorSize := uint64(len(embeddings[0]))

	collectionName := "medical_records"
	if err := i.vector.EnsureCollection(ctx, collectionName, vectorSize); err != nil {
		return fmt.Errorf("failed to ensure collection: %w", err)
	}

	points := make([]vector.Point, 0, len(chunks))
	for idx, chunk := range chunks {
		pointIDSeed := fmt.Sprintf("%s:%s:%d", strings.TrimSpace(metadata.FileID), s3Key, chunk.Index)
		if strings.TrimSpace(metadata.FileID) == "" {
			pointIDSeed = fmt.Sprintf("%s:%d", s3Key, chunk.Index)
		}

		pointID := uuid.NewSHA1(uuid.NameSpaceOID, []byte(pointIDSeed)).String()

		payloadFields := buildChunkPayload(metadata, chunk, len(chunks), mimeType, embeddingModel, len(embeddings[idx]))
		payload, err := vector.BuildPayload(payloadFields)
		if err != nil {
			return fmt.Errorf("failed to build payload for chunk %d: %w", chunk.Index, err)
		}

		points = append(points, vector.Point{
			ID:      pointID,
			Vector:  embeddings[idx],
			Payload: payload,
		})
	}

	if err := i.vector.Upsert(ctx, collectionName, points); err != nil {
		return fmt.Errorf("failed to upsert to Qdrant: %w", err)
	}

	log.Printf("[chatbot-ingestion] completed key=%s chunks=%d patient=%s", s3Key, len(chunks), metadata.PatientID)
	return nil
}

func buildChunkPayload(metadata RecordIngestionMetadata, chunk document.SemanticChunk, totalChunks int, mimeType, embeddingModel string, embeddingDimensions int) map[string]interface{} {
	processedAt := time.Now().UTC()

	fields := map[string]interface{}{
		"source":            "medical_records",
		"collection":        "medical_records",
		"chunk_text":        chunk.Text,
		"content_preview":   preview(chunk.Text, 240),
		"chunk_index":       int64(chunk.Index),
		"chunk_token_count": int64(chunk.TokenCount),
		"total_chunks":      int64(totalChunks),
		"processed_at":      processedAt.Format(time.RFC3339),
		"mime_type":         mimeType,
		"embedding_model":   embeddingModel,
		"embedding_dims":    int64(embeddingDimensions),
		"file_size_bytes":   metadata.FileSize,
		"included_in_rag":   metadata.IncludedInRAG,
		"s3_key":            metadata.S3Key,
	}

	addStringIfNotEmpty(fields, "document_id", metadata.FileID)
	addStringIfNotEmpty(fields, "file_name", metadata.Filename)
	addStringIfNotEmpty(fields, "file_type", metadata.FileType)
	addStringIfNotEmpty(fields, "file_extension", metadata.Extension)
	addStringIfNotEmpty(fields, "user_id", metadata.UserID)
	addStringIfNotEmpty(fields, "user_type", metadata.UserType)
	addStringIfNotEmpty(fields, "folder_type", metadata.FolderType)
	addStringIfNotEmpty(fields, "category", metadata.Category)
	addStringIfNotEmpty(fields, "body_part", metadata.BodyPart)
	addStringIfNotEmpty(fields, "doctor_name", metadata.DoctorName)
	addStringIfNotEmpty(fields, "owner_user_id", metadata.OwnerUserID)
	addStringIfNotEmpty(fields, "patient_id", metadata.PatientID)
	addStringIfNotEmpty(fields, "uploaded_by_user_id", metadata.UploadedByUserID)
	addStringIfNotEmpty(fields, "uploaded_by_role", metadata.UploadedByRole)
	addStringIfNotEmpty(fields, "shared_by_id", metadata.SharedByID)
	addStringIfNotEmpty(fields, "shared_with_id", metadata.SharedWithID)

	if !metadata.CreatedAt.IsZero() {
		fields["uploaded_at"] = metadata.CreatedAt.UTC().Format(time.RFC3339)
	}
	if !metadata.UpdatedAt.IsZero() {
		fields["document_updated_at"] = metadata.UpdatedAt.UTC().Format(time.RFC3339)
	}
	if metadata.StudyDate != nil && !metadata.StudyDate.IsZero() {
		fields["study_date"] = metadata.StudyDate.UTC().Format(time.RFC3339)
	}

	return fields
}

func generateOpenAIEmbeddings(ctx context.Context, texts []string) ([][]float32, string, error) {
	if len(texts) == 0 {
		return nil, "", nil
	}

	apiKey := strings.TrimSpace(os.Getenv("OPENAI_API_KEY"))
	if apiKey == "" {
		return nil, "", fmt.Errorf("OPENAI_API_KEY is not set")
	}

	model := strings.TrimSpace(os.Getenv("OPENAI_EMBEDDING_MODEL"))
	if model == "" {
		model = defaultEmbeddingModel
	}

	client := openaiapi.NewClient(option.WithAPIKey(apiKey))
	vectors := make([][]float32, len(texts))

	for start := 0; start < len(texts); start += maxEmbeddingBatchSize {
		end := start + maxEmbeddingBatchSize
		if end > len(texts) {
			end = len(texts)
		}

		batch := texts[start:end]
		resp, err := client.Embeddings.New(ctx, openaiapi.EmbeddingNewParams{
			Model: openaiapi.EmbeddingModel(model),
			Input: openaiapi.EmbeddingNewParamsInputUnion{OfArrayOfStrings: batch},
		})
		if err != nil {
			return nil, model, err
		}

		if len(resp.Data) != len(batch) {
			return nil, model, fmt.Errorf("unexpected embeddings count: got %d, expected %d", len(resp.Data), len(batch))
		}

		for _, item := range resp.Data {
			localIdx := int(item.Index)
			if localIdx < 0 || localIdx >= len(batch) {
				return nil, model, fmt.Errorf("invalid embedding index returned: %d", localIdx)
			}

			vectors[start+localIdx] = toFloat32Slice(item.Embedding)
		}

		for localIdx := range batch {
			if len(vectors[start+localIdx]) == 0 {
				return nil, model, fmt.Errorf("missing embedding vector for index %d", start+localIdx)
			}
		}
	}

	return vectors, model, nil
}

func toFloat32Slice(values []float64) []float32 {
	out := make([]float32, len(values))
	for idx, value := range values {
		out[idx] = float32(value)
	}
	return out
}

func addStringIfNotEmpty(fields map[string]interface{}, key, value string) {
	trimmed := strings.TrimSpace(value)
	if trimmed != "" {
		fields[key] = trimmed
	}
}

func preview(text string, limit int) string {
	trimmed := strings.TrimSpace(text)
	if trimmed == "" {
		return ""
	}
	if limit <= 0 || len(trimmed) <= limit {
		return trimmed
	}
	return trimmed[:limit] + "..."
}

func isIngestibleMimeType(mimeType string) bool {
	switch strings.ToLower(strings.TrimSpace(mimeType)) {
	case "application/pdf",
		"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		"text/plain":
		return true
	default:
		return false
	}
}

func mimeFromExtension(extension string) string {
	switch strings.TrimPrefix(strings.ToLower(strings.TrimSpace(extension)), ".") {
	case "pdf":
		return "application/pdf"
	case "txt":
		return "text/plain"
	case "docx":
		return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
	case "jpg", "jpeg":
		return "image/jpeg"
	case "png":
		return "image/png"
	case "webp":
		return "image/webp"
	default:
		return ""
	}
}
