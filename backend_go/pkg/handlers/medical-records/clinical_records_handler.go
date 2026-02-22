package medicalrecords

import (
	"bytes"
	"context"
	"database/sql"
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
	var fileInfo models.FileFolder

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

	if bodyPart != "" {
		bp := strings.ToUpper(bodyPart)
		switch models.BodyPart(bp) {
		case models.BodyPartHead, models.BodyPartNeck, models.BodyPartChest, models.BodyPartAbdomen, models.BodyPartPelvis,
			models.BodyPartSpine, models.BodyPartArm, models.BodyPartHand, models.BodyPartLeg, models.BodyPartFoot,
			models.BodyPartBrain, models.BodyPartHeart, models.BodyPartLungs, models.BodyPartKidney, models.BodyPartLiver,
			models.BodyPartKnee, models.BodyPartShoulder, models.BodyPartHip, models.BodyPartAnkle, models.BodyPartWrist,
			models.BodyPartFullBody, models.BodyPartOther:
			fileInfo.BodyPart = &bp
		default:
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid body part"})
			return
		}
	}

	if studyDateStr != "" {
		parsed, err := time.Parse("2006-01-02", studyDateStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid study date"})
			return
		}
		fileInfo.StudyDate = &parsed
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

	uploadedByUserID := callerUserID.(string)
	uploadedByRole := callerUserType

	fileInfo.Name = validatedUpload.FileName
	fileInfo.Type = "file"
	ext := strings.TrimPrefix(validatedUpload.Extension, ".")
	fileInfo.Ext = &ext

	fileInfo.FolderType = models.FolderTypeClinical
	categoryEnum := models.Category(category)
	fileInfo.Category = &categoryEnum
	fileInfo.PatientID = &patientID
	fileInfo.OwnerUserID = &patientID
	fileInfo.UploadedByUserID = &uploadedByUserID
	fileInfo.UploadedByRole = &uploadedByRole
	fileInfo.UserID = patientID
	fileInfo.UserType = "patient"

	var firstName, lastName string
	if err := h.db.QueryRow(context.Background(), "SELECT first_name, last_name FROM doctor_info WHERE doctor_id = $1", effectiveDoctorID).Scan(&firstName, &lastName); err == nil {
		doctorName := strings.TrimSpace(firstName + " " + lastName)
		if doctorName != "" {
			fileInfo.DoctorName = &doctorName
		}
	} else {
		log.Printf("UploadAndShareClinicalDocument: failed to load doctor name: %v", err)
	}

	if err := h.medicalRecordsService.ShareDocumentToPatient(&fileInfo, bytes.NewReader(validatedUpload.Content), folderName, validatedUpload.Size, validatedUpload.ContentType); err != nil {
		log.Printf("Error uploading clinical document: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to upload clinical document"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message":    "Clinical document uploaded successfully",
		"documentId": fileInfo.ID,
		"category":   category,
		"patientId":  patientID,
	})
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
			c.granted_at
		FROM medical_record_consents c
		JOIN doctor_info d ON d.doctor_id = c.doctor_id
		WHERE c.patient_id = $1 AND c.revoked_at IS NULL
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
		DoctorID  string `json:"doctorId"`
		Doctor    string `json:"doctor"`
		Email     string `json:"email"`
		GrantedAt any    `json:"grantedAt"`
	}
	var out []ConsentRow
	for rows.Next() {
		var doctorID, firstName, lastName, email string
		var grantedAt any
		if err := rows.Scan(&doctorID, &firstName, &lastName, &email, &grantedAt); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to load consents"})
			return
		}
		out = append(out, ConsentRow{DoctorID: doctorID, Doctor: strings.TrimSpace(firstName + " " + lastName), Email: email, GrantedAt: grantedAt})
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
		INSERT INTO medical_record_consents (patient_id, doctor_id, granted_at, revoked_at)
		VALUES ($1, $2, NOW(), NULL)
		ON CONFLICT (patient_id, doctor_id)
		DO UPDATE SET revoked_at = NULL, granted_at = NOW()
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
