package ingestion

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"os"
	"path"
	"strings"
	"time"

	"healthcare_backend/pkg/features/chatbot/vector"
	"healthcare_backend/pkg/utils"

	"github.com/jackc/pgx/v4"
	"github.com/jackc/pgx/v4/pgxpool"
)

type RecordIngestionMetadata struct {
	FileID           string
	Filename         string
	FileType         string
	FileSize         int64
	Extension        string
	MimeType         string
	S3Key            string
	UserID           string
	UserType         string
	FolderType       string
	Category         string
	BodyPart         string
	StudyDate        *time.Time
	DoctorName       string
	OwnerUserID      string
	PatientID        string
	UploadedByUserID string
	UploadedByRole   string
	SharedByID       string
	SharedWithID     string
	CreatedAt        time.Time
	UpdatedAt        time.Time
	IncludedInRAG    bool
}

type GoIngester struct {
	db     *pgxpool.Pool
	vector *vector.VectorAdapter
}

func NewGoIngester(db *pgxpool.Pool, v *vector.VectorAdapter) *GoIngester {
	return &GoIngester{
		db:     db,
		vector: v,
	}
}

func (i *GoIngester) TriggerIngestion(ctx context.Context, patientID, doctorID string, s3Keys []string) error {
	if len(s3Keys) == 0 {
		return nil
	}

	if i.vector == nil {
		log.Printf("[chatbot-ingestion] vector adapter not configured, skipping ingestion for patient=%s files=%d", patientID, len(s3Keys))
		return nil
	}

	bucketName := strings.TrimSpace(os.Getenv("S3_BUCKET_NAME"))
	if bucketName == "" {
		return fmt.Errorf("S3_BUCKET_NAME environment variable is not set")
	}

	s3Client, err := utils.GetS3Client()
	if err != nil {
		return fmt.Errorf("failed to initialize s3 client: %w", err)
	}

	failed := make([]string, 0)
	for _, s3Key := range s3Keys {
		safeKey, err := utils.SanitizeS3ObjectKey(s3Key)
		if err != nil {
			log.Printf("[chatbot-ingestion] invalid s3 key skipped key=%s err=%v", s3Key, err)
			failed = append(failed, s3Key)
			continue
		}

		metadata, err := i.resolveRecordMetadata(ctx, safeKey, patientID, doctorID)
		if err != nil {
			log.Printf("[chatbot-ingestion] failed metadata resolution key=%s err=%v", safeKey, err)
			failed = append(failed, safeKey)
			continue
		}

		if err := i.IngestFromS3(ctx, s3Client, bucketName, metadata); err != nil {
			log.Printf("[chatbot-ingestion] failed ingestion key=%s err=%v", safeKey, err)
			failed = append(failed, safeKey)
			continue
		}
	}

	if len(failed) > 0 {
		return fmt.Errorf("ingestion failed for %d file(s): %s", len(failed), strings.Join(failed, ", "))
	}

	return nil
}

func (i *GoIngester) TriggerIngestionAsync(patientID, doctorID string, s3Keys []string) {
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
		defer cancel()

		if err := i.TriggerIngestion(ctx, patientID, doctorID, s3Keys); err != nil {
			log.Printf("Async ingestion failed: %v", err)
		}
	}()
}

func (i *GoIngester) resolveRecordMetadata(ctx context.Context, s3Key, fallbackPatientID, fallbackDoctorID string) (RecordIngestionMetadata, error) {
	fallback := RecordIngestionMetadata{
		S3Key:            s3Key,
		Filename:         path.Base(s3Key),
		Extension:        strings.TrimPrefix(strings.ToLower(path.Ext(s3Key)), "."),
		PatientID:        strings.TrimSpace(fallbackPatientID),
		UploadedByUserID: strings.TrimSpace(fallbackDoctorID),
		SharedByID:       strings.TrimSpace(fallbackDoctorID),
		SharedWithID:     strings.TrimSpace(fallbackPatientID),
		FolderType:       "CLINICAL",
		IncludedInRAG:    true,
		CreatedAt:        time.Now().UTC(),
		UpdatedAt:        time.Now().UTC(),
	}

	if i.db == nil {
		return fallback, nil
	}

	query := `
		SELECT
			f.id::text,
			f.name,
			f.type,
			f.size,
			COALESCE(f.extension, ''),
			f.path,
			f.user_id::text,
			f.user_type,
			COALESCE(f.folder_type, ''),
			COALESCE(f.category, ''),
			COALESCE(f.body_part, ''),
			f.study_date,
			COALESCE(f.doctor_name, ''),
			COALESCE(f.owner_user_id::text, ''),
			COALESCE(f.patient_id::text, ''),
			COALESCE(f.uploaded_by_user_id::text, ''),
			COALESCE(f.uploaded_by_role, ''),
			f.created_at,
			f.updated_at,
			COALESCE(f.included_in_rag, false),
			COALESCE(si.shared_by_id::text, ''),
			COALESCE(si.shared_with_id::text, '')
		FROM folder_file_info f
		LEFT JOIN shared_items si ON si.item_id = f.id
		WHERE f.path = $1
		ORDER BY si.shared_at DESC NULLS LAST
		LIMIT 1
	`

	var (
		metadata  RecordIngestionMetadata
		studyDate sql.NullTime
	)

	err := i.db.QueryRow(ctx, query, s3Key).Scan(
		&metadata.FileID,
		&metadata.Filename,
		&metadata.FileType,
		&metadata.FileSize,
		&metadata.Extension,
		&metadata.S3Key,
		&metadata.UserID,
		&metadata.UserType,
		&metadata.FolderType,
		&metadata.Category,
		&metadata.BodyPart,
		&studyDate,
		&metadata.DoctorName,
		&metadata.OwnerUserID,
		&metadata.PatientID,
		&metadata.UploadedByUserID,
		&metadata.UploadedByRole,
		&metadata.CreatedAt,
		&metadata.UpdatedAt,
		&metadata.IncludedInRAG,
		&metadata.SharedByID,
		&metadata.SharedWithID,
	)
	if err != nil {
		if err == pgx.ErrNoRows {
			return fallback, nil
		}
		return RecordIngestionMetadata{}, err
	}

	if studyDate.Valid {
		metadata.StudyDate = &studyDate.Time
	}

	if strings.TrimSpace(metadata.PatientID) == "" {
		metadata.PatientID = strings.TrimSpace(fallbackPatientID)
	}
	if strings.TrimSpace(metadata.UploadedByUserID) == "" {
		metadata.UploadedByUserID = strings.TrimSpace(fallbackDoctorID)
	}
	if strings.TrimSpace(metadata.SharedByID) == "" {
		metadata.SharedByID = strings.TrimSpace(fallbackDoctorID)
	}
	if strings.TrimSpace(metadata.SharedWithID) == "" {
		metadata.SharedWithID = strings.TrimSpace(fallbackPatientID)
	}
	if strings.TrimSpace(metadata.Extension) == "" {
		metadata.Extension = strings.TrimPrefix(strings.ToLower(path.Ext(metadata.Filename)), ".")
	}
	if strings.TrimSpace(metadata.Filename) == "" {
		metadata.Filename = path.Base(metadata.S3Key)
	}

	return metadata, nil
}
