package medicalrecords

import (
	"bytes"
	"context"
	"database/sql"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"healthcare_backend/pkg/config"
	"healthcare_backend/pkg/models"
	medicalRecordsService "healthcare_backend/pkg/services/medical-records"
	"healthcare_backend/pkg/utils"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v4/pgxpool"
)

type ClinicalRecordsHandler struct {
	medicalRecordsService medicalRecordsService.MedicalRecordsServiceInterface
	config                *config.Config
	db                    *pgxpool.Pool
}

func NewClinicalRecordsHandler(db *pgxpool.Pool, cfg *config.Config) *ClinicalRecordsHandler {
	return &ClinicalRecordsHandler{
		medicalRecordsService: medicalRecordsService.NewMedicalRecordsService(db, cfg),
		config:                cfg,
		db:                    db,
	}
}

func (h *ClinicalRecordsHandler) GetMedicalRecordsByCategory(c *gin.Context) {
	callerUserID := c.GetString("userId")
	if callerUserID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")
	if callerUserType == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	category := c.Query("category")
	requestedPatientID := c.Query("patient_id")

	targetPatientID := callerUserID
	if callerUserType == "doctor" {
		if requestedPatientID != "" && requestedPatientID != callerUserID {
			var hasRelationship bool
			err := h.db.QueryRow(
				context.Background(),
				`SELECT EXISTS(
					SELECT 1
					FROM appointments
					WHERE doctor_id = $1 AND patient_id = $2 AND COALESCE(is_doctor_patient, false) = false
				)`,
				callerUserID,
				requestedPatientID,
			).Scan(&hasRelationship)
			if err != nil {
				log.Printf("GetMedicalRecordsByCategory: failed to validate doctor-patient relationship: %v", err)
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to validate doctor-patient relationship"})
				return
			}
			if !hasRelationship {
				c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
				return
			}

			var hasConsent bool
			err = h.db.QueryRow(
				context.Background(),
				`SELECT EXISTS(
					SELECT 1
					FROM medical_record_consents
					WHERE patient_id = $1 AND doctor_id = $2 AND revoked_at IS NULL
				)`,
				requestedPatientID,
				callerUserID,
			).Scan(&hasConsent)
			if err != nil {
				log.Printf("GetMedicalRecordsByCategory: failed to validate consent: %v", err)
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to validate consent"})
				return
			}
			if !hasConsent {
				c.JSON(http.StatusForbidden, gin.H{"error": "Consent required"})
				return
			}

			targetPatientID = requestedPatientID
		}
	} else {
		if requestedPatientID != "" && requestedPatientID != callerUserID {
			c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
			return
		}
	}

	records, err := h.medicalRecordsService.GetMedicalRecordsByCategory(targetPatientID, callerUserType, category, targetPatientID)
	if err != nil {
		log.Printf("Error getting medical records by category: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, records)
}

func (h *ClinicalRecordsHandler) GetAllUsers(c *gin.Context) {
	callerUserID, exists := c.Get("userId")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")

	limit := 100
	offset := 0
	if v := c.Query("limit"); v != "" {
		if parsed, err := strconv.Atoi(v); err == nil {
			limit = parsed
		}
	}
	if v := c.Query("offset"); v != "" {
		if parsed, err := strconv.Atoi(v); err == nil {
			offset = parsed
		}
	}

	if callerUserType != "doctor" && callerUserType != "receptionist" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	effectiveDoctorID := callerUserID.(string)
	if callerUserType == "receptionist" {
		var assignedDoctorID sql.NullString
		err := h.db.QueryRow(context.Background(), "SELECT assigned_doctor_id FROM receptionists WHERE receptionist_id = $1", callerUserID.(string)).Scan(&assignedDoctorID)
		if err != nil {
			log.Printf("GetAllUsers: failed to verify receptionist assignment: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify receptionist assignment"})
			return
		}
		if !assignedDoctorID.Valid {
			c.JSON(http.StatusForbidden, gin.H{"error": "Receptionist has no assigned doctor"})
			return
		}
		effectiveDoctorID = assignedDoctorID.String
	}

	users, err := h.medicalRecordsService.GetEligiblePatientsForDoctor(effectiveDoctorID, limit, offset)
	if err != nil {
		log.Printf("GetAllUsers: error getting eligible patients: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, users)
}

func (h *ClinicalRecordsHandler) UploadAndShareClinicalDocument(c *gin.Context) {
	callerUserID, exists := c.Get("userId")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")
	if callerUserType != "doctor" && callerUserType != "receptionist" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Only doctors and receptionists can upload clinical documents"})
		return
	}

	effectiveDoctorID := callerUserID.(string)
	if callerUserType == "receptionist" {
		var assignedDoctorID sql.NullString
		err := h.db.QueryRow(context.Background(), "SELECT assigned_doctor_id FROM receptionists WHERE receptionist_id = $1", callerUserID.(string)).Scan(&assignedDoctorID)
		if err != nil {
			log.Printf("UploadAndShareClinicalDocument: failed to verify receptionist assignment: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify receptionist assignment"})
			return
		}
		if !assignedDoctorID.Valid {
			c.JSON(http.StatusForbidden, gin.H{"error": "Receptionist has no assigned doctor"})
			return
		}
		effectiveDoctorID = assignedDoctorID.String
	}

	err := c.Request.ParseMultipartForm(utils.MedicalUploadMaxBytes())
	if err != nil {
		log.Printf("Error parsing multipart form: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Could not parse multipart form"})
		return
	}

	patientID := c.Request.FormValue("patient_id")
	category := c.Request.FormValue("category")
	folderName := c.Request.FormValue("folder_name")
	bodyPart := strings.TrimSpace(c.Request.FormValue("body_part"))
	studyDateStr := strings.TrimSpace(c.Request.FormValue("study_date"))

	if patientID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Patient ID is required for clinical documents"})
		return
	}

	if category == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Category is required for clinical documents"})
		return
	}

	var hasRelationship bool
	err = h.db.QueryRow(
		context.Background(),
		`SELECT EXISTS(
			SELECT 1
			FROM appointments
			WHERE doctor_id = $1 AND patient_id = $2 AND COALESCE(is_doctor_patient, false) = false
		)`,
		effectiveDoctorID,
		patientID,
	).Scan(&hasRelationship)
	if err != nil {
		log.Printf("UploadAndShareClinicalDocument: failed to validate doctor-patient relationship: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to validate doctor-patient relationship"})
		return
	}
	if !hasRelationship {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	// Fetch doctor name
	var firstName, lastName, doctorName string
	var doctorNamePtr *string
	if err := h.db.QueryRow(context.Background(), "SELECT first_name, last_name FROM doctor_info WHERE doctor_id = $1", effectiveDoctorID).Scan(&firstName, &lastName); err == nil {
		doctorName = strings.TrimSpace(firstName + " " + lastName)
		if doctorName != "" {
			doctorNamePtr = &doctorName
		}
	} else {
		log.Printf("UploadAndShareClinicalDocument: failed to load doctor name: %v", err)
	}

	categoryEnum := models.Category(category)
	uploadedByUserID := callerUserID.(string)
	uploadedByRole := callerUserType

	var bodyPartPtr *string
	if bodyPart != "" {
		bp := strings.ToUpper(bodyPart)
		switch models.BodyPart(bp) {
		case models.BodyPartHead, models.BodyPartNeck, models.BodyPartChest, models.BodyPartAbdomen, models.BodyPartPelvis,
			models.BodyPartSpine, models.BodyPartArm, models.BodyPartHand, models.BodyPartLeg, models.BodyPartFoot,
			models.BodyPartBrain, models.BodyPartHeart, models.BodyPartLungs, models.BodyPartKidney, models.BodyPartLiver,
			models.BodyPartKnee, models.BodyPartShoulder, models.BodyPartHip, models.BodyPartAnkle, models.BodyPartWrist,
			models.BodyPartFullBody, models.BodyPartOther:
			bodyPartPtr = &bp
		default:
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid body part"})
			return
		}
	}

	var studyDatePtr *time.Time
	if studyDateStr != "" {
		parsed, err := time.Parse("2006-01-02", studyDateStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid study date"})
			return
		}
		studyDatePtr = &parsed
	}

	// For imaging studies, generate a unique StudyID to link all study files together.
	var studyIDPtr *string
	if categoryEnum.IsImagingCategory() {
		studyUUID, _ := uuid.NewRandom()
		idStr := studyUUID.String()
		studyIDPtr = &idStr
	}

	var filesToUpload []*utils.ValidatedUpload

	if formFiles, ok := c.Request.MultipartForm.File["file"]; ok {
		for _, fh := range formFiles {
			f, err := fh.Open()
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Failed to open file %s: %v", fh.Filename, err)})
				return
			}
			validated, err := utils.ValidateAndReadUploadedFile(f, fh, utils.MedicalDocumentUploadPolicy())
			f.Close()
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Validation failed for file %s: %v", fh.Filename, err)})
				return
			}
			filesToUpload = append(filesToUpload, validated)
		}
	}

	// Read "files" files (alternative key)
	if formFiles, ok := c.Request.MultipartForm.File["files"]; ok {
		for _, fh := range formFiles {
			f, err := fh.Open()
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Failed to open file %s: %v", fh.Filename, err)})
				return
			}
			validated, err := utils.ValidateAndReadUploadedFile(f, fh, utils.MedicalDocumentUploadPolicy())
			f.Close()
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Validation failed for file %s: %v", fh.Filename, err)})
				return
			}
			filesToUpload = append(filesToUpload, validated)
		}
	}

	if len(filesToUpload) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "At least one file is required"})
		return
	}

	var uploadedDocumentIDs []string
	for _, valUpload := range filesToUpload {
		var fileInfo models.FileFolder
		fileInfo.Name = valUpload.FileName
		fileInfo.Type = "file"
		ext := strings.TrimPrefix(valUpload.Extension, ".")
		fileInfo.Ext = &ext

		fileInfo.FolderType = models.FolderTypeClinical
		fileInfo.Category = &categoryEnum
		fileInfo.BodyPart = bodyPartPtr
		fileInfo.StudyDate = studyDatePtr
		fileInfo.DoctorName = doctorNamePtr
		fileInfo.PatientID = &patientID
		fileInfo.OwnerUserID = &patientID
		fileInfo.UploadedByUserID = &uploadedByUserID
		fileInfo.UploadedByRole = &uploadedByRole
		fileInfo.UserID = patientID
		fileInfo.UserType = "patient"
		fileInfo.StudyID = studyIDPtr
		fileInfo.IsStudyReport = false

		if err := h.medicalRecordsService.ShareDocumentToPatient(&fileInfo, bytes.NewReader(valUpload.Content), folderName, valUpload.Size, valUpload.ContentType); err != nil {
			log.Printf("Error uploading clinical file %s: %v", valUpload.FileName, err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("Failed to upload file %s", valUpload.FileName)})
			return
		}
		uploadedDocumentIDs = append(uploadedDocumentIDs, fileInfo.ID)
	}

	var reportDocumentID string
	if rfh, err := c.FormFile("report_file"); err == nil {
		rf, err := rfh.Open()
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Failed to open report file: %v", err)})
			return
		}
		valReport, err := utils.ValidateAndReadUploadedFile(rf, rfh, utils.MedicalDocumentUploadPolicy())
		rf.Close()
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Validation failed for report file: %v", err)})
			return
		}

		var fileInfo models.FileFolder
		fileInfo.Name = valReport.FileName
		fileInfo.Type = "file"
		ext := strings.TrimPrefix(valReport.Extension, ".")
		fileInfo.Ext = &ext

		fileInfo.FolderType = models.FolderTypeClinical
		fileInfo.Category = &categoryEnum
		fileInfo.BodyPart = bodyPartPtr
		fileInfo.StudyDate = studyDatePtr
		fileInfo.DoctorName = doctorNamePtr
		fileInfo.PatientID = &patientID
		fileInfo.OwnerUserID = &patientID
		fileInfo.UploadedByUserID = &uploadedByUserID
		fileInfo.UploadedByRole = &uploadedByRole
		fileInfo.UserID = patientID
		fileInfo.UserType = "patient"
		fileInfo.StudyID = studyIDPtr
		fileInfo.IsStudyReport = true

		if err := h.medicalRecordsService.ShareDocumentToPatient(&fileInfo, bytes.NewReader(valReport.Content), folderName, valReport.Size, valReport.ContentType); err != nil {
			log.Printf("Error uploading study report file %s: %v", valReport.FileName, err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to upload study report file"})
			return
		}
		reportDocumentID = fileInfo.ID
	}

	resp := gin.H{
		"message":     "Clinical document(s) uploaded successfully",
		"documentIds": uploadedDocumentIDs,
		"category":    category,
		"patientId":   patientID,
	}
	if studyIDPtr != nil {
		resp["studyId"] = *studyIDPtr
	}
	if reportDocumentID != "" {
		resp["reportDocumentId"] = reportDocumentID
	}

	c.JSON(http.StatusOK, resp)
}

func (h *ClinicalRecordsHandler) GetCategoriesForRole(c *gin.Context) {
	userType := c.Query("user_type")

	categories := []map[string]string{
		{"value": string(models.CategoryLabResults), "label": models.CategoryLabResults.GetDisplayName()},
		{"value": string(models.CategoryImagingCT), "label": models.CategoryImagingCT.GetDisplayName()},
		{"value": string(models.CategoryImagingXray), "label": models.CategoryImagingXray.GetDisplayName()},
		{"value": string(models.CategoryImagingUS), "label": models.CategoryImagingUS.GetDisplayName()},
		{"value": string(models.CategoryImagingMammo), "label": models.CategoryImagingMammo.GetDisplayName()},
		{"value": string(models.CategoryImagingMRI), "label": models.CategoryImagingMRI.GetDisplayName()},
		{"value": string(models.CategoryImagingPET), "label": models.CategoryImagingPET.GetDisplayName()},
		{"value": string(models.CategoryClinicalReport), "label": models.CategoryClinicalReport.GetDisplayName()},
		{"value": string(models.CategoryDischarge), "label": models.CategoryDischarge.GetDisplayName()},
		{"value": string(models.CategoryOther), "label": models.CategoryOther.GetDisplayName()},
	}

	c.JSON(http.StatusOK, gin.H{
		"categories": categories,
		"userType":   userType,
	})
}

func (h *ClinicalRecordsHandler) GetEligibleDoctorsForConsent(c *gin.Context) {
	callerUserID := c.GetString("userId")
	if callerUserID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")
	if callerUserType != "patient" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	limit := 100
	offset := 0
	if v := c.Query("limit"); v != "" {
		if parsed, err := strconv.Atoi(v); err == nil {
			limit = parsed
		}
	}
	if v := c.Query("offset"); v != "" {
		if parsed, err := strconv.Atoi(v); err == nil {
			offset = parsed
		}
	}

	rows, err := h.db.Query(
		context.Background(),
		`
		SELECT DISTINCT
			d.doctor_id as id,
			d.first_name,
			d.last_name,
			d.email,
			'doctor' as role
		FROM doctor_info d
		JOIN appointments a ON a.doctor_id = d.doctor_id
		WHERE a.patient_id = $1 AND COALESCE(a.is_doctor_patient, false) = false
		ORDER BY d.first_name, d.last_name
		LIMIT $2 OFFSET $3
		`,
		callerUserID,
		limit,
		offset,
	)
	if err != nil {
		log.Printf("GetEligibleDoctorsForConsent: query failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load doctors"})
		return
	}
	defer rows.Close()

	var users []models.User
	for rows.Next() {
		var user models.User
		var firstName, lastName string
		if err := rows.Scan(&user.ID, &firstName, &lastName, &user.Email, &user.Role); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load doctors"})
			return
		}
		user.Name = strings.TrimSpace(firstName + " " + lastName)
		users = append(users, user)
	}
	if err := rows.Err(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load doctors"})
		return
	}

	c.JSON(http.StatusOK, users)
}

func (h *ClinicalRecordsHandler) GetMyConsents(c *gin.Context) {
	callerUserID := c.GetString("userId")
	if callerUserID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")
	if callerUserType != "patient" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	rows, err := h.db.Query(
		context.Background(),
		`
		SELECT
			c.doctor_id,
			d.first_name,
			d.last_name,
			COALESCE(d.email, ''),
			c.requested_at,
			c.granted_at,
			c.revoked_at,
			c.denied_at,
			COALESCE(c.requested_by, 'patient'),
			CASE
				WHEN c.revoked_at IS NOT NULL THEN 'revoked'
				WHEN c.granted_at IS NOT NULL THEN 'granted'
				WHEN c.denied_at IS NOT NULL THEN 'denied'
				ELSE 'pending'
			END as status
		FROM medical_record_consents c
		JOIN doctor_info d ON d.doctor_id = c.doctor_id
		WHERE c.patient_id = $1
		ORDER BY d.first_name, d.last_name
		`,
		callerUserID,
	)
	if err != nil {
		log.Printf("GetMyConsents: query failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load consents"})
		return
	}
	defer rows.Close()

	type ConsentRow struct {
		DoctorID    string `json:"doctorId"`
		Doctor      string `json:"doctor"`
		Email       string `json:"email"`
		RequestedAt any    `json:"requestedAt"`
		GrantedAt   any    `json:"grantedAt"`
		RevokedAt   any    `json:"revokedAt"`
		DeniedAt    any    `json:"deniedAt"`
		RequestedBy string `json:"requestedBy"`
		Status      string `json:"status"`
	}
	var out []ConsentRow
	for rows.Next() {
		var doctorID, firstName, lastName, email, requestedBy, status string
		var requestedAt, grantedAt, revokedAt, deniedAt any
		if err := rows.Scan(&doctorID, &firstName, &lastName, &email, &requestedAt, &grantedAt, &revokedAt, &deniedAt, &requestedBy, &status); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load consents"})
			return
		}
		out = append(out, ConsentRow{
			DoctorID: doctorID, Doctor: strings.TrimSpace(firstName + " " + lastName), Email: email,
			RequestedAt: requestedAt, GrantedAt: grantedAt, RevokedAt: revokedAt, DeniedAt: deniedAt,
			RequestedBy: requestedBy, Status: status,
		})
	}
	if err := rows.Err(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load consents"})
		return
	}

	c.JSON(http.StatusOK, out)
}

func (h *ClinicalRecordsHandler) GrantConsent(c *gin.Context) {
	callerUserID := c.GetString("userId")
	if callerUserID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")
	if callerUserType != "patient" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	var req struct {
		DoctorID string `json:"doctor_id" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
	if strings.TrimSpace(req.DoctorID) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Doctor ID is required"})
		return
	}

	var hasRelationship bool
	err := h.db.QueryRow(
		context.Background(),
		`SELECT EXISTS(
			SELECT 1
			FROM appointments
			WHERE doctor_id = $1 AND patient_id = $2 AND COALESCE(is_doctor_patient, false) = false
		)`,
		req.DoctorID,
		callerUserID,
	).Scan(&hasRelationship)
	if err != nil {
		log.Printf("GrantConsent: failed to validate relationship: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to validate relationship"})
		return
	}
	if !hasRelationship {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	_, err = h.db.Exec(
		context.Background(),
		`
		INSERT INTO medical_record_consents (patient_id, doctor_id, requested_by, granted_at, revoked_at, denied_at)
		VALUES ($1, $2, 'patient', NOW(), NULL, NULL)
		ON CONFLICT (patient_id, doctor_id)
		DO UPDATE SET revoked_at = NULL, denied_at = NULL, granted_at = NOW(), requested_by = 'patient'
		`,
		callerUserID,
		req.DoctorID,
	)
	if err != nil {
		log.Printf("GrantConsent: failed to upsert consent: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to grant consent"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *ClinicalRecordsHandler) RequestConsent(c *gin.Context) {
	callerUserID := c.GetString("userId")
	if callerUserID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")
	if callerUserType != "doctor" && callerUserType != "receptionist" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	effectiveDoctorID := callerUserID
	if callerUserType == "receptionist" {
		var assignedDoctorID sql.NullString
		err := h.db.QueryRow(context.Background(), "SELECT assigned_doctor_id FROM receptionists WHERE receptionist_id = $1", callerUserID).Scan(&assignedDoctorID)
		if err != nil {
			log.Printf("RequestConsent: failed to verify receptionist assignment: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify receptionist assignment"})
			return
		}
		if !assignedDoctorID.Valid {
			c.JSON(http.StatusForbidden, gin.H{"error": "Receptionist has no assigned doctor"})
			return
		}
		effectiveDoctorID = assignedDoctorID.String
	}

	var req struct {
		PatientID string `json:"patient_id" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
	if strings.TrimSpace(req.PatientID) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Patient ID is required"})
		return
	}

	var hasRelationship bool
	err := h.db.QueryRow(
		context.Background(),
		`SELECT EXISTS(
			SELECT 1
			FROM appointments
			WHERE doctor_id = $1 AND patient_id = $2 AND COALESCE(is_doctor_patient, false) = false
		)`,
		effectiveDoctorID,
		req.PatientID,
	).Scan(&hasRelationship)
	if err != nil {
		log.Printf("RequestConsent: failed to validate relationship: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to validate relationship"})
		return
	}
	if !hasRelationship {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	_, err = h.db.Exec(
		context.Background(),
		`
		INSERT INTO medical_record_consents (patient_id, doctor_id, requested_by, requested_at, granted_at, revoked_at, denied_at)
		VALUES ($1, $2, 'doctor', NOW(), NULL, NULL, NULL)
		ON CONFLICT (patient_id, doctor_id)
		DO UPDATE SET requested_by = 'doctor', requested_at = NOW(), granted_at = NULL, revoked_at = NULL, denied_at = NULL
		`,
		req.PatientID,
		effectiveDoctorID,
	)
	if err != nil {
		log.Printf("RequestConsent: failed to upsert consent request: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to request consent"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *ClinicalRecordsHandler) RespondToConsentRequest(c *gin.Context) {
	callerUserID := c.GetString("userId")
	if callerUserID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")
	if callerUserType != "patient" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	var req struct {
		DoctorID string `json:"doctor_id" binding:"required"`
		Action   string `json:"action" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
	if strings.TrimSpace(req.DoctorID) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Doctor ID is required"})
		return
	}
	if req.Action != "approve" && req.Action != "deny" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Action must be 'approve' or 'deny'"})
		return
	}

	var isPending bool
	err := h.db.QueryRow(
		context.Background(),
		`SELECT EXISTS(
			SELECT 1 FROM medical_record_consents
			WHERE patient_id = $1 AND doctor_id = $2
				AND granted_at IS NULL AND revoked_at IS NULL AND denied_at IS NULL
		)`,
		callerUserID,
		req.DoctorID,
	).Scan(&isPending)
	if err != nil {
		log.Printf("RespondToConsentRequest: failed to check pending status: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to check request status"})
		return
	}
	if !isPending {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No pending request found"})
		return
	}

	if req.Action == "approve" {
		_, err = h.db.Exec(
			context.Background(),
			`UPDATE medical_record_consents SET granted_at = NOW() WHERE patient_id = $1 AND doctor_id = $2`,
			callerUserID,
			req.DoctorID,
		)
	} else {
		_, err = h.db.Exec(
			context.Background(),
			`UPDATE medical_record_consents SET denied_at = NOW() WHERE patient_id = $1 AND doctor_id = $2`,
			callerUserID,
			req.DoctorID,
		)
	}
	if err != nil {
		log.Printf("RespondToConsentRequest: failed to update consent: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to respond to request"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *ClinicalRecordsHandler) GetMyConsentRequests(c *gin.Context) {
	callerUserID := c.GetString("userId")
	if callerUserID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")
	if callerUserType != "doctor" && callerUserType != "receptionist" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	effectiveDoctorID := callerUserID
	if callerUserType == "receptionist" {
		var assignedDoctorID sql.NullString
		err := h.db.QueryRow(context.Background(), "SELECT assigned_doctor_id FROM receptionists WHERE receptionist_id = $1", callerUserID).Scan(&assignedDoctorID)
		if err != nil {
			log.Printf("GetMyConsentRequests: failed to verify receptionist assignment: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify receptionist assignment"})
			return
		}
		if !assignedDoctorID.Valid {
			c.JSON(http.StatusOK, []gin.H{})
			return
		}
		effectiveDoctorID = assignedDoctorID.String
	}

	rows, err := h.db.Query(
		context.Background(),
		`
		SELECT
			c.patient_id,
			p.first_name,
			p.last_name,
			COALESCE(p.email, ''),
			c.requested_at,
			c.granted_at,
			c.revoked_at,
			c.denied_at,
			COALESCE(c.requested_by, 'patient'),
			CASE
				WHEN c.revoked_at IS NOT NULL THEN 'revoked'
				WHEN c.granted_at IS NOT NULL THEN 'granted'
				WHEN c.denied_at IS NOT NULL THEN 'denied'
				ELSE 'pending'
			END as status
		FROM medical_record_consents c
		JOIN patient_info p ON p.patient_id = c.patient_id
		WHERE c.doctor_id = $1
		ORDER BY c.requested_at DESC
		`,
		effectiveDoctorID,
	)
	if err != nil {
		log.Printf("GetMyConsentRequests: query failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load requests"})
		return
	}
	defer rows.Close()

	type RequestRow struct {
		PatientID   string `json:"patientId"`
		Patient     string `json:"patient"`
		Email       string `json:"email"`
		RequestedAt any    `json:"requestedAt"`
		GrantedAt   any    `json:"grantedAt"`
		RevokedAt   any    `json:"revokedAt"`
		DeniedAt    any    `json:"deniedAt"`
		RequestedBy string `json:"requestedBy"`
		Status      string `json:"status"`
	}
	var out []RequestRow
	for rows.Next() {
		var patientID, firstName, lastName, email, requestedBy, status string
		var requestedAt, grantedAt, revokedAt, deniedAt any
		if err := rows.Scan(&patientID, &firstName, &lastName, &email, &requestedAt, &grantedAt, &revokedAt, &deniedAt, &requestedBy, &status); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load requests"})
			return
		}
		out = append(out, RequestRow{
			PatientID: patientID, Patient: strings.TrimSpace(firstName + " " + lastName), Email: email,
			RequestedAt: requestedAt, GrantedAt: grantedAt, RevokedAt: revokedAt, DeniedAt: deniedAt,
			RequestedBy: requestedBy, Status: status,
		})
	}
	if err := rows.Err(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load requests"})
		return
	}

	c.JSON(http.StatusOK, out)
}

func (h *ClinicalRecordsHandler) RevokeConsent(c *gin.Context) {
	callerUserID := c.GetString("userId")
	if callerUserID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	callerUserType := c.GetString("userType")
	if callerUserType != "patient" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
		return
	}

	var req struct {
		DoctorID string `json:"doctor_id" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}
	if strings.TrimSpace(req.DoctorID) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Doctor ID is required"})
		return
	}

	_, err := h.db.Exec(
		context.Background(),
		`UPDATE medical_record_consents SET revoked_at = NOW() WHERE patient_id = $1 AND doctor_id = $2 AND revoked_at IS NULL`,
		callerUserID,
		req.DoctorID,
	)
	if err != nil {
		log.Printf("RevokeConsent: failed to revoke consent: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to revoke consent"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}
