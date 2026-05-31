package medicalrecords

import (
	"bytes"
	"context"
	"database/sql"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"

	"healthcare_backend/pkg/config"
	"healthcare_backend/pkg/models"
	medicalRecordsService "healthcare_backend/pkg/services/medical-records"
	"healthcare_backend/pkg/utils"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v4/pgxpool"
)

type MedicalRecordsHandler struct {
	medicalRecordsService medicalRecordsService.MedicalRecordsServiceInterface
	historyService        medicalRecordsService.HistoryServiceInterface
	config                *config.Config
	db                    *pgxpool.Pool
}

func NewMedicalRecordsHandler(db *pgxpool.Pool, cfg *config.Config) *MedicalRecordsHandler {
	return &MedicalRecordsHandler{
		medicalRecordsService: medicalRecordsService.NewMedicalRecordsService(db, cfg),
		historyService:        medicalRecordsService.NewHistoryService(db),
		config:                cfg,
		db:                    db,
	}
}

func (h *MedicalRecordsHandler) canAccessItem(itemID, callerID, callerUserType string) (bool, error) {
	var ownerID string
	var folderType sql.NullString
	var patientID sql.NullString
	err := h.db.QueryRow(
		context.Background(),
		"SELECT user_id, folder_type, patient_id FROM folder_file_info WHERE id = $1",
		itemID,
	).Scan(&ownerID, &folderType, &patientID)
	if err != nil {
		return false, err
	}

	allowed, _, err := h.authorizeItemAccess(ownerID, folderType, patientID, callerID, callerUserType)
	if err != nil {
		return false, err
	}

	return allowed, nil
}

func evaluateBaseItemAccess(ownerID string, folderType, patientID sql.NullString, callerID, callerUserType string) (bool, bool) {
	if ownerID == callerID {
		return true, false
	}

	if folderType.Valid && folderType.String == string(models.FolderTypeClinical) {
		if patientID.Valid && patientID.String == callerID {
			return true, false
		}

		if patientID.Valid && callerUserType == "doctor" {
			return false, true
		}
	}

	return false, false
}

func evaluateDoctorClinicalAccess(hasRelationship, hasConsent bool) (bool, bool) {
	if !hasRelationship {
		return false, false
	}

	if !hasConsent {
		return false, true
	}

	return true, false
}

func (h *MedicalRecordsHandler) hasDoctorPatientRelationship(doctorID, patientID string) (bool, error) {
	var hasRelationship bool
	err := h.db.QueryRow(
		context.Background(),
		`SELECT EXISTS(
			SELECT 1
			FROM appointments
			WHERE doctor_id = $1 AND patient_id = $2 AND COALESCE(is_doctor_patient, false) = false
		)`,
		doctorID,
		patientID,
	).Scan(&hasRelationship)
	if err != nil {
		return false, err
	}

	return hasRelationship, nil
}

func (h *MedicalRecordsHandler) hasActiveConsent(patientID, doctorID string) (bool, error) {
	var hasConsent bool
	err := h.db.QueryRow(
		context.Background(),
		`SELECT EXISTS(
			SELECT 1
			FROM medical_record_consents
			WHERE patient_id = $1 AND doctor_id = $2 AND granted_at IS NOT NULL AND revoked_at IS NULL
		)`,
		patientID,
		doctorID,
	).Scan(&hasConsent)
	if err != nil {
		return false, err
	}

	return hasConsent, nil
}

func (h *MedicalRecordsHandler) authorizeItemAccess(ownerID string, folderType, patientID sql.NullString, callerID, callerUserType string) (bool, bool, error) {
	allowed, requiresDoctorChecks := evaluateBaseItemAccess(ownerID, folderType, patientID, callerID, callerUserType)
	if allowed || !requiresDoctorChecks {
		return allowed, false, nil
	}

	hasRelationship, err := h.hasDoctorPatientRelationship(callerID, patientID.String)
	if err != nil {
		return false, false, err
	}

	hasConsent, err := h.hasActiveConsent(patientID.String, callerID)
	if err != nil {
		return false, false, err
	}

	allowed, consentRequired := evaluateDoctorClinicalAccess(hasRelationship, hasConsent)
	return allowed, consentRequired, nil
}

func (h *MedicalRecordsHandler) CreateFolder(c *gin.Context) {
	callerUserID, exists := c.Get("userId")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")

	if callerUserType == "receptionist" {
		var assignedDoctorID sql.NullString
		err := h.db.QueryRow(context.Background(), "SELECT assigned_doctor_id FROM receptionists WHERE receptionist_id = $1", callerUserID.(string)).Scan(&assignedDoctorID)
		if err != nil {
			log.Printf("CreateFolder: failed to verify receptionist assignment: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify receptionist assignment"})
			return
		}
		if !assignedDoctorID.Valid {
			c.JSON(http.StatusForbidden, gin.H{"error": "Receptionist has no assigned doctor"})
			return
		}
	}

	var fileFolder models.FileFolder
	if err := c.ShouldBind(&fileFolder); err != nil {
		log.Printf("Error parsing form: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Failed to parse form"})
		return
	}

	safeFolderName, err := utils.SanitizeStorageName(fileFolder.Name)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid folder name"})
		return
	}
	fileFolder.Name = safeFolderName

	fileFolder.UserID = callerUserID.(string)
	fileFolder.UserType = callerUserType

	if fileFolder.ParentID != nil && *fileFolder.ParentID != "" {
		var parentOwnerID string
		var sharedByID sql.NullString
		err := h.db.QueryRow(context.Background(), "SELECT user_id, shared_by_id FROM folder_file_info WHERE id = $1", *fileFolder.ParentID).Scan(&parentOwnerID, &sharedByID)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid parent folder"})
			return
		}
		if parentOwnerID != callerUserID.(string) || sharedByID.Valid {
			c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
			return
		}
	}

	if err := h.medicalRecordsService.CreateFolder(&fileFolder); err != nil {
		log.Printf("Error creating folder: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, fileFolder)
}

func (h *MedicalRecordsHandler) UploadFile(c *gin.Context) {
	var fileInfo models.FileFolder

	callerUserID, exists := c.Get("userId")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")

	if callerUserType == "receptionist" {
		var assignedDoctorID sql.NullString
		err := h.db.QueryRow(context.Background(), "SELECT assigned_doctor_id FROM receptionists WHERE receptionist_id = $1", callerUserID.(string)).Scan(&assignedDoctorID)
		if err != nil {
			log.Printf("UploadFile: failed to verify receptionist assignment: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify receptionist assignment"})
			return
		}
		if !assignedDoctorID.Valid {
			c.JSON(http.StatusForbidden, gin.H{"error": "Receptionist has no assigned doctor"})
			return
		}
	}

	err := c.Request.ParseMultipartForm(utils.MedicalUploadMaxBytes())
	if err != nil {
		log.Printf("Error parsing multipart form: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Could not parse multipart form"})
		return
	}

	file, handler, err := c.Request.FormFile("file")
	if err != nil {
		log.Printf("Error retrieving file from request: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Could not get file from request"})
		return
	}
	defer file.Close()

	validatedUpload, err := utils.ValidateAndReadUploadedFile(file, handler, utils.MedicalDocumentUploadPolicy())
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	parentFolderID := c.Request.FormValue("parentFolderId")
	if parentFolderID != "" {
		if _, err := uuid.Parse(parentFolderID); err != nil {
			log.Printf("Invalid parentFolderId: %v", err)
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid parentFolderId"})
			return
		}
		var parentOwnerID string
		var sharedByID sql.NullString
		perr := h.db.QueryRow(context.Background(), "SELECT user_id, shared_by_id FROM folder_file_info WHERE id = $1", parentFolderID).Scan(&parentOwnerID, &sharedByID)
		if perr != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid parentFolderId"})
			return
		}
		if parentOwnerID != callerUserID.(string) || sharedByID.Valid {
			c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
			return
		}
		fileInfo.ParentID = &parentFolderID
	}

	fileInfo.Type = "file"
	ext := strings.TrimPrefix(validatedUpload.Extension, ".")
	fileInfo.Ext = &ext
	fileInfo.UserID = callerUserID.(string)
	fileInfo.UserType = callerUserType
	fileInfo.Name = validatedUpload.FileName

	folderTypeStr := c.Request.FormValue("folder_type")
	if folderTypeStr != "" {
		fileInfo.FolderType = models.FolderType(folderTypeStr)
	} else {
		fileInfo.FolderType = models.FolderTypePersonal
	}

	categoryStr := c.Request.FormValue("category")
	if categoryStr != "" {
		category := models.Category(categoryStr)
		fileInfo.Category = &category
	}

	ownerUserID := c.Request.FormValue("owner_user_Id")
	if ownerUserID != "" {
		fileInfo.OwnerUserID = &ownerUserID
	}

	patientID := c.Request.FormValue("patient_id")
	if patientID != "" {
		fileInfo.PatientID = &patientID
	}

	uploadedByUserID := callerUserID.(string)
	uploadedByRole := callerUserType
	fileInfo.UploadedByUserID = &uploadedByUserID
	fileInfo.UploadedByRole = &uploadedByRole

	if err := h.medicalRecordsService.UploadFile(&fileInfo, bytes.NewReader(validatedUpload.Content), validatedUpload.Size, validatedUpload.ContentType); err != nil {
		log.Printf("Error uploading file: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to upload file"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "File uploaded successfully"})
}

func (h *MedicalRecordsHandler) DownloadFile(c *gin.Context) {
	callerUserID, exists := c.Get("userId")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerID := callerUserID.(string)
	callerUserType := c.GetString("userType")

	fileID := c.Param("fileId")
	if fileID == "" {
		log.Printf("Download request missing file ID")
		c.JSON(http.StatusBadRequest, gin.H{"error": "File ID is required"})
		return
	}

	var (
		userID     string
		folderType sql.NullString
		patientID  sql.NullString
	)
	if err := h.db.QueryRow(
		context.Background(),
		"SELECT user_id, folder_type, patient_id FROM folder_file_info WHERE id = $1",
		fileID,
	).Scan(&userID, &folderType, &patientID); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "File not found"})
		return
	}

	allowed, consentRequired, err := h.authorizeItemAccess(userID, folderType, patientID, callerID, callerUserType)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to validate access"})
		return
	}

	if !allowed {
		if consentRequired {
			c.JSON(http.StatusForbidden, gin.H{"error": "Consent required"})
			return
		}
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	file, fileReader, err := h.medicalRecordsService.DownloadFile(fileID)
	if err != nil {
		log.Printf("Error downloading file ID %s: %v", fileID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not download file"})
		return
	}
	defer fileReader.Close()
	if tempZip, ok := fileReader.(*os.File); ok {
		defer os.Remove(tempZip.Name())
	}

	if file.Name == "" {
		log.Printf("Warning: File name is empty for ID %s", fileID)
		file.Name = "download"
	}

	var contentType string
	var filename string

	if file.Type == "folder" {
		filename = fmt.Sprintf("%s.zip", file.Name)
		contentType = "application/zip"
	} else {
		filename = file.Name
		contentType = getContentTypeFromExtension(file.Ext)
	}

	if safeFilename, nameErr := utils.SanitizeStorageName(filename); nameErr == nil {
		filename = safeFilename
	} else if file.Type == "folder" {
		filename = "download.zip"
	} else {
		filename = "download"
	}

	origin := c.Request.Header.Get("Origin")
	if origin != "" {
		c.Header("Access-Control-Allow-Origin", origin)
		c.Header("Vary", "Origin")
		c.Header("Access-Control-Allow-Credentials", "true")
	}

	c.Header("Access-Control-Expose-Headers", "Content-Disposition, Content-Type")
	c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=\"%s\"", filename))
	c.Header("Content-Type", contentType)
	c.Header("Cache-Control", "no-cache")

	c.DataFromReader(http.StatusOK, -1, contentType, fileReader, nil)
}

func (h *MedicalRecordsHandler) DownloadPreviewFile(c *gin.Context) {
	callerUserID, exists := c.Get("userId")
	if !exists {
		log.Println("Unauthorized: userId not found in context")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerID := callerUserID.(string)
	callerUserType := c.GetString("userType")

	fileID := c.Param("fileId")
	if fileID == "" {
		log.Println("Bad request: File ID is required")
		c.JSON(http.StatusBadRequest, gin.H{"error": "File ID is required"})
		return
	}

	var (
		userID     string
		folderType sql.NullString
		patientID  sql.NullString
	)
	if err := h.db.QueryRow(
		context.Background(),
		"SELECT user_id, folder_type, patient_id FROM folder_file_info WHERE id = $1",
		fileID,
	).Scan(&userID, &folderType, &patientID); err != nil {
		log.Printf("Error querying file info for ID %s: %v", fileID, err)
		c.JSON(http.StatusNotFound, gin.H{"error": "File not found"})
		return
	}

	allowed, consentRequired, err := h.authorizeItemAccess(userID, folderType, patientID, callerID, callerUserType)
	if err != nil {
		log.Printf("Error authorizing item access for file ID %s: %v", fileID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to validate access"})
		return
	}

	if !allowed {
		if consentRequired {
			log.Printf("Access denied for file ID %s: consent required", fileID)
			c.JSON(http.StatusForbidden, gin.H{"error": "Consent required"})
			return
		}
		log.Printf("Access denied for file ID %s: forbidden", fileID)
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	file, fileReader, err := h.medicalRecordsService.DownloadFile(fileID)
	if err != nil {
		log.Printf("Error loading preview source file ID %s: %v", fileID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not load file"})
		return
	}
	defer fileReader.Close()
	if tempZip, ok := fileReader.(*os.File); ok {
		log.Printf("Removing temp file: %s", tempZip.Name())
		defer os.Remove(tempZip.Name())
	}

	if file == nil || file.Ext == nil || strings.ToLower(strings.TrimSpace(*file.Ext)) != "dcm" {
		log.Printf("Preview not available for file ID %s: unsupported format", fileID)
		c.JSON(http.StatusUnsupportedMediaType, gin.H{"error": "Preview is only available for DICOM files"})
		return
	}

	brightness := parsePreviewParam(c.Query("brightness"), 100)
	contrast := parsePreviewParam(c.Query("contrast"), 100)

	raw, err := io.ReadAll(fileReader)
	if err != nil {
		log.Printf("Error reading DICOM file %s: %v", fileID, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not read DICOM file"})
		return
	}

	frameIndex, _ := strconv.Atoi(c.Query("frame"))
	preview, err := renderDicomPreviewPNGWithLib(raw, frameIndex, brightness, contrast)
	if err != nil {
		log.Printf("Error rendering DICOM preview for %s: %v", fileID, err)
		c.JSON(http.StatusUnprocessableEntity, gin.H{"error": err.Error()})
		return
	}

	c.Header("Cache-Control", "no-cache")
	c.Data(http.StatusOK, "image/png", preview)
}

func (h *MedicalRecordsHandler) GetDownloadURL(c *gin.Context) {
	callerUserID, exists := c.Get("userId")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerID := callerUserID.(string)
	callerUserType := c.GetString("userType")

	fileID := c.Param("fileId")
	if fileID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "File ID is required"})
		return
	}

	var (
		id           string
		name         string
		path         string
		typeStr      string
		userID       string
		sharedByID   sql.NullString
		folderType   sql.NullString
		patientID    sql.NullString
		uploadedByID sql.NullString
	)

	err := h.db.QueryRow(
		context.Background(),
		"SELECT id, name, path, type, user_id, shared_by_id, folder_type, patient_id, uploaded_by_user_id FROM folder_file_info WHERE id = $1",
		fileID,
	).Scan(&id, &name, &path, &typeStr, &userID, &sharedByID, &folderType, &patientID, &uploadedByID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "File not found"})
		return
	}

	if typeStr != "file" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Only files support download URL"})
		return
	}

	allowed, consentRequired, err := h.authorizeItemAccess(userID, folderType, patientID, callerID, callerUserType)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to validate access"})
		return
	}

	if !allowed {
		if consentRequired {
			c.JSON(http.StatusForbidden, gin.H{"error": "Consent required"})
			return
		}
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	url, err := utils.GeneratePresignedObjectURL(path)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate download URL"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"url": url, "filename": name})
}

func (h *MedicalRecordsHandler) DownloadMultipleFiles(c *gin.Context) {
	callerUserID, exists := c.Get("userId")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerID := callerUserID.(string)
	callerUserType := c.GetString("userType")

	var request struct {
		FileIDs    []string `json:"file_ids" binding:"required"`
		FolderName string   `json:"folder_name,omitempty"`
	}
	if err := c.ShouldBindJSON(&request); err != nil {
		log.Printf("Error parsing JSON: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	if len(request.FileIDs) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "At least one file ID is required"})
		return
	}
	if request.FolderName != "" {
		safeFolderName, err := utils.SanitizeStorageName(request.FolderName)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid folder name"})
			return
		}
		request.FolderName = safeFolderName
	}
	if len(request.FileIDs) > utils.ZipDownloadMaxFiles() {
		c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Too many files requested; max is %d", utils.ZipDownloadMaxFiles())})
		return
	}

	for _, fileID := range request.FileIDs {
		var (
			userID     string
			folderType sql.NullString
			patientID  sql.NullString
		)
		if err := h.db.QueryRow(
			context.Background(),
			"SELECT user_id, folder_type, patient_id FROM folder_file_info WHERE id = $1",
			fileID,
		).Scan(&userID, &folderType, &patientID); err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "File not found"})
			return
		}

		allowed, consentRequired, authErr := h.authorizeItemAccess(userID, folderType, patientID, callerID, callerUserType)
		if authErr != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to validate access"})
			return
		}

		if !allowed {
			if consentRequired {
				c.JSON(http.StatusForbidden, gin.H{"error": "Consent required"})
				return
			}
			c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
			return
		}
	}

	zipReader, err := h.medicalRecordsService.DownloadMultipleFiles(request.FileIDs)
	if err != nil {
		log.Printf("Error downloading multiple files: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not download files"})
		return
	}
	defer zipReader.Close()
	if tempZip, ok := zipReader.(*os.File); ok {
		defer os.Remove(tempZip.Name())
	}

	var filename string
	if request.FolderName != "" {
		filename = fmt.Sprintf("%s.zip", request.FolderName)
	} else {
		filename = fmt.Sprintf("selected_files_%d.zip", len(request.FileIDs))
	}
	if safeFilename, err := utils.SanitizeStorageName(filename); err == nil {
		filename = safeFilename
	} else {
		filename = "selected_files.zip"
	}
	contentType := "application/zip"

	origin := c.Request.Header.Get("Origin")
	if origin != "" {
		c.Header("Access-Control-Allow-Origin", origin)
		c.Header("Vary", "Origin")
		c.Header("Access-Control-Allow-Credentials", "true")
	}

	c.Header("Access-Control-Expose-Headers", "Content-Disposition, Content-Type")
	c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=\"%s\"", filename))
	c.Header("Content-Type", contentType)
	c.Header("Cache-Control", "no-cache")

	c.DataFromReader(http.StatusOK, -1, contentType, zipReader, nil)
}

func getContentTypeFromExtension(ext *string) string {
	if ext == nil {
		return "application/octet-stream"
	}

	extension := strings.ToLower(*ext)
	switch extension {
	case "pdf":
		return "application/pdf"
	case "jpg", "jpeg":
		return "image/jpeg"
	case "png":
		return "image/png"
	case "gif":
		return "image/gif"
	case "bmp":
		return "image/bmp"
	case "webp":
		return "image/webp"
	case "svg":
		return "image/svg+xml"
	case "doc":
		return "application/msword"
	case "docx":
		return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
	case "xls":
		return "application/vnd.ms-excel"
	case "xlsx":
		return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
	case "ppt":
		return "application/vnd.ms-powerpoint"
	case "pptx":
		return "application/vnd.openxmlformats-officedocument.presentationml.presentation"
	case "txt":
		return "text/plain"
	case "html", "htm":
		return "text/html"
	case "css":
		return "text/css"
	case "js":
		return "application/javascript"
	case "json":
		return "application/json"
	case "xml":
		return "application/xml"
	case "zip":
		return "application/zip"
	case "rar":
		return "application/vnd.rar"
	case "7z":
		return "application/x-7z-compressed"
	case "mp3":
		return "audio/mpeg"
	case "wav":
		return "audio/wav"
	case "mp4":
		return "video/mp4"
	case "avi":
		return "video/x-msvideo"
	case "mov":
		return "video/quicktime"
	default:
		return "application/octet-stream"
	}
}

func (h *MedicalRecordsHandler) DeleteFolderAndContents(c *gin.Context) {
	callerUserID, exists := c.Get("userId")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")

	if callerUserType == "receptionist" {
		var assignedDoctorID sql.NullString
		err := h.db.QueryRow(context.Background(), "SELECT assigned_doctor_id FROM receptionists WHERE receptionist_id = $1", callerUserID.(string)).Scan(&assignedDoctorID)
		if err != nil {
			log.Printf("DeleteFolderAndContents: failed to verify receptionist assignment: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify receptionist assignment"})
			return
		}
		if !assignedDoctorID.Valid {
			c.JSON(http.StatusForbidden, gin.H{"error": "Receptionist has no assigned doctor"})
			return
		}
	}

	var request struct {
		FolderID string `json:"folderId"`
	}
	if err := c.ShouldBindJSON(&request); err != nil {
		log.Printf("Error parsing JSON: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	var ownerID string
	var sharedByID sql.NullString
	err := h.db.QueryRow(context.Background(), "SELECT user_id, shared_by_id FROM folder_file_info WHERE id = $1", request.FolderID).Scan(&ownerID, &sharedByID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid folderId"})
		return
	}
	if ownerID != callerUserID.(string) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	if sharedByID.Valid && callerUserType != "doctor" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	if err := h.medicalRecordsService.DeleteFolderAndContents(request.FolderID); err != nil {
		log.Printf("Error deleting folder: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Folder and contents deleted successfully"})
}

func (h *MedicalRecordsHandler) RenameFileOrFolder(c *gin.Context) {
	callerUserID, exists := c.Get("userId")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")

	if callerUserType == "receptionist" {
		var assignedDoctorID sql.NullString
		err := h.db.QueryRow(context.Background(), "SELECT assigned_doctor_id FROM receptionists WHERE receptionist_id = $1", callerUserID.(string)).Scan(&assignedDoctorID)
		if err != nil {
			log.Printf("RenameFileOrFolder: failed to verify receptionist assignment: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify receptionist assignment"})
			return
		}
		if !assignedDoctorID.Valid {
			c.JSON(http.StatusForbidden, gin.H{"error": "Receptionist has no assigned doctor"})
			return
		}
	}

	var request struct {
		ID   string `json:"id" binding:"required"`
		Name string `json:"name" binding:"required"`
	}
	if err := c.ShouldBindJSON(&request); err != nil {
		log.Printf("Error parsing JSON: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	safeName, err := utils.SanitizeStorageName(request.Name)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid name"})
		return
	}
	request.Name = safeName

	var ownerID string
	var sharedByID sql.NullString
	err = h.db.QueryRow(context.Background(), "SELECT user_id, shared_by_id FROM folder_file_info WHERE id = $1", request.ID).Scan(&ownerID, &sharedByID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid item id"})
		return
	}
	if ownerID != callerUserID.(string) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	// Shared copies are read-only for patients, but doctors can manage (rename/delete) their own shared copies.
	if sharedByID.Valid && callerUserType != "doctor" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	if err := h.medicalRecordsService.RenameFileOrFolder(request.ID, request.Name); err != nil {
		log.Printf("Error renaming item: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Item renamed successfully"})
}

func (h *MedicalRecordsHandler) GetBreadcrumbs(c *gin.Context) {
	callerUserID, exists := c.Get("userId")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")

	folderID := c.Param("folderId")
	if folderID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Folder ID is required"})
		return
	}

	allowed, err := h.canAccessItem(folderID, callerUserID.(string), callerUserType)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Folder not found"})
		return
	}
	if !allowed {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	breadcrumbs, err := h.medicalRecordsService.GetBreadcrumbs(folderID)
	if err != nil {
		log.Printf("Error getting breadcrumbs: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, breadcrumbs)
}

func (h *MedicalRecordsHandler) GetFolders(c *gin.Context) {
	callerUserID, exists := c.Get("userId")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	userID := callerUserID.(string)
	callerUserType := c.GetString("userType")

	parentID := c.Query("parent_id")
	isSharedWithMe := c.Query("shared_with_me") == "true"

	if parentID != "" {
		allowed, err := h.canAccessItem(parentID, userID, callerUserType)
		if err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "Folder not found"})
			return
		}
		if !allowed {
			c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
			return
		}
	}

	folders, err := h.medicalRecordsService.GetFolders(userID, parentID, isSharedWithMe)
	if err != nil {
		log.Printf("Error getting folders: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, folders)
}

func (h *MedicalRecordsHandler) GetSubFolders(c *gin.Context) {
	callerUserID, exists := c.Get("userId")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")

	parentID := c.Param("folderId")
	if parentID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Folder ID is required"})
		return
	}

	allowed, err := h.canAccessItem(parentID, callerUserID.(string), callerUserType)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Folder not found"})
		return
	}
	if !allowed {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	subfolders, err := h.medicalRecordsService.GetSubFolders(parentID)
	if err != nil {
		log.Printf("Error getting subfolders: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, subfolders)
}

func (h *MedicalRecordsHandler) GetFileHistory(c *gin.Context) {
	callerUserID, exists := c.Get("userId")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")

	itemID := c.Param("itemId")
	if itemID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Item ID is required"})
		return
	}

	allowed, err := h.canAccessItem(itemID, callerUserID.(string), callerUserType)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Item not found"})
		return
	}
	if !allowed {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	history, err := h.historyService.GetHistory(itemID)
	if err != nil {
		log.Printf("Error getting file history: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, history)
}
