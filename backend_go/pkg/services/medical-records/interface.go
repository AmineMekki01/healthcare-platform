package medicalrecords

import (
	"io"

	"healthcare_backend/pkg/models"
)

// MedicalRecordsServiceInterface defines the interface for medical records operations.
type MedicalRecordsServiceInterface interface {
	CreateFolder(fileFolder *models.FileFolder) error
	UploadFile(fileInfo *models.FileFolder, file io.Reader, fileSize int64, contentType string) error
	DownloadFile(fileID string) (*models.FileFolder, io.ReadCloser, error)
	DownloadMultipleFiles(fileIDs []string) (io.ReadCloser, error)
	DeleteFolderAndContents(folderID string) error
	RenameFileOrFolder(id, newName string) error
	GetBreadcrumbs(folderID string) ([]models.FileFolder, error)
	GetFolders(userID, parentID string, isSharedWithMe bool) ([]models.FileFolder, error)
	GetSubFolders(parentID string) ([]models.FileFolder, error)
	GetAllUsers() ([]models.User, error)
	GetEligiblePatientsForDoctor(doctorID string, limit, offset int) ([]models.User, error)
	GetMedicalRecordsByCategory(userID, userType, category, patientID string) ([]models.FileFolder, error)
	ShareDocumentToPatient(fileInfo *models.FileFolder, file io.Reader, folderName string, fileSize int64, contentType string) error
}

// HistoryServiceInterface defines the interface for file/folder history operations.
type HistoryServiceInterface interface {
	AddHistoryEntry(entry models.FileFolderHistory) error
	GetHistory(itemID string) ([]models.FileFolderHistory, error)
}

// ShareServiceInterface defines the interface for medical records sharing operations.
type ShareServiceInterface interface {
	ListDoctors() ([]models.Doctor, error)
	ListDoctorsForPatient(patientID string) ([]models.Doctor, error)
	GetDoctorByID(doctorID string) (*models.Doctor, error)
	ShareItems(req models.ShareRequest) error
	GetSharedWithMe(userID string) ([]models.FileFolder, error)
	GetSharedByMe(userID string) ([]models.FileFolder, error)
}
