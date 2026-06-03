package auth

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"healthcare_backend/pkg/auth"
	"healthcare_backend/pkg/config"
	"healthcare_backend/pkg/models"
	authService "healthcare_backend/pkg/services/auth"
	"healthcare_backend/pkg/services/doctor"
	"healthcare_backend/pkg/services/patient"
	"healthcare_backend/pkg/services/receptionist"
	"healthcare_backend/pkg/utils"
	"healthcare_backend/pkg/utils/validators"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v4/pgxpool"
)

type AuthHandler struct {
	authService         *authService.AuthService
	doctorService       doctor.Service
	patientService      patient.Service
	receptionistService receptionist.Service
	cfg                 *config.Config
	db                  *pgxpool.Pool
}

func NewAuthHandler(db *pgxpool.Pool, cfg *config.Config) *AuthHandler {
	return &AuthHandler{
		authService:         authService.NewAuthService(db, cfg),
		doctorService:       doctor.NewDoctorService(db, cfg),
		patientService:      patient.NewPatientService(db, cfg),
		receptionistService: receptionist.NewReceptionistService(db, cfg),
		cfg:                 cfg,
		db:                  db,
	}
}

func (h *AuthHandler) setAuthCookies(c *gin.Context, accessToken, refreshToken string) {
	isProd := strings.EqualFold(h.cfg.AppEnv, "production")
	csrfToken := uuid.NewString()

	accessCookie := &http.Cookie{
		Name:     "access_token",
		Value:    accessToken,
		Path:     "/",
		HttpOnly: true,
		Secure:   isProd,
		SameSite: http.SameSiteLaxMode,
		Expires:  time.Now().Add(auth.AccessTokenExpiry),
	}

	refreshCookie := &http.Cookie{
		Name:     "refresh_token",
		Value:    refreshToken,
		Path:     "/",
		HttpOnly: true,
		Secure:   isProd,
		SameSite: http.SameSiteLaxMode,
		Expires:  time.Now().Add(auth.RefreshTokenExpiry),
	}

	csrfCookie := &http.Cookie{
		Name:     "csrf_token",
		Value:    csrfToken,
		Path:     "/",
		HttpOnly: false,
		Secure:   isProd,
		SameSite: http.SameSiteLaxMode,
		Expires:  time.Now().Add(auth.RefreshTokenExpiry),
	}

	http.SetCookie(c.Writer, accessCookie)
	http.SetCookie(c.Writer, refreshCookie)
	http.SetCookie(c.Writer, csrfCookie)
}

func parseStringSliceClaim(raw any) []string {
	values, ok := raw.([]any)
	if !ok {
		return nil
	}
	result := make([]string, 0, len(values))
	for _, value := range values {
		if str, ok := value.(string); ok && strings.TrimSpace(str) != "" {
			result = append(result, str)
		}
	}
	return result
}

func parseProfileIDsClaim(raw any) models.AccountProfileIDs {
	profileIDs := models.AccountProfileIDs{}
	claims, ok := raw.(map[string]any)
	if !ok {
		return profileIDs
	}

	if value, ok := claims["doctorId"].(string); ok {
		profileIDs.DoctorID = value
	}
	if value, ok := claims["patientId"].(string); ok {
		profileIDs.PatientID = value
	}
	if value, ok := claims["receptionistId"].(string); ok {
		profileIDs.ReceptionistID = value
	}

	return profileIDs
}

func (h *AuthHandler) clearAuthCookies(c *gin.Context) {
	isProd := strings.EqualFold(h.cfg.AppEnv, "production")

	accessCookie := &http.Cookie{
		Name:     "access_token",
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		Secure:   isProd,
		SameSite: http.SameSiteLaxMode,
		Expires:  time.Unix(0, 0),
		MaxAge:   -1,
	}

	refreshCookie := &http.Cookie{
		Name:     "refresh_token",
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		Secure:   isProd,
		SameSite: http.SameSiteLaxMode,
		Expires:  time.Unix(0, 0),
		MaxAge:   -1,
	}

	csrfCookie := &http.Cookie{
		Name:     "csrf_token",
		Value:    "",
		Path:     "/",
		HttpOnly: false,
		Secure:   isProd,
		SameSite: http.SameSiteLaxMode,
		Expires:  time.Unix(0, 0),
		MaxAge:   -1,
	}

	http.SetCookie(c.Writer, accessCookie)
	http.SetCookie(c.Writer, refreshCookie)
	http.SetCookie(c.Writer, csrfCookie)
}

func (h *AuthHandler) writeAuthResponse(c *gin.Context, account *models.AccountAuthContext, accessToken, refreshToken string) {
	h.setAuthCookies(c, accessToken, refreshToken)
	c.JSON(http.StatusOK, gin.H{
		"success":          true,
		"accessToken":      accessToken,
		"refreshToken":     refreshToken,
		"accountId":        account.AccountID,
		"cin":              account.CIN,
		"email":            account.Email,
		"firstName":        account.FirstName,
		"firstNameAr":      account.FirstNameAr,
		"lastName":         account.LastName,
		"lastNameAr":       account.LastNameAr,
		"phoneNumber":      account.PhoneNumber,
		"roles":            account.Roles,
		"activeRole":       account.ActiveRole,
		"userId":           account.UserID,
		"userType":         account.ActiveRole,
		"profileIdsByRole": account.ProfileIDsByRole,
		"assignedDoctorId": account.AssignedDoctorID,
	})
}

func (h *AuthHandler) Login(c *gin.Context) {
	var loginRequest struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}

	if err := c.ShouldBindJSON(&loginRequest); err != nil {
		log.Printf("Error binding JSON: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid JSON format"})
		return
	}

	if loginRequest.Email == "" || loginRequest.Password == "" {
		log.Printf("Email or password is empty")
		c.JSON(http.StatusBadRequest, gin.H{"error": "Email and password are required"})
		return
	}

	account, accessToken, refreshToken, err := h.authService.LoginAccount(loginRequest.Email, loginRequest.Password)
	if err != nil {
		log.Printf("Error logging in: %v", err)
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid credentials"})
		return
	}

	_ = h.authService.CreateAuthSession(
		c.Request.Context(),
		account.UserID,
		account.ActiveRole,
		refreshToken,
		c.ClientIP(),
		c.Request.UserAgent(),
		time.Now().Add(auth.RefreshTokenExpiry),
	)

	h.writeAuthResponse(c, account, accessToken, refreshToken)
}

func (h *AuthHandler) SwitchRole(c *gin.Context) {
	var request struct {
		Role string `json:"role"`
	}

	if err := c.ShouldBindJSON(&request); err != nil {
		log.Printf("Error binding JSON: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid JSON format"})
		return
	}

	accountID := strings.TrimSpace(c.GetString("accountId"))
	if accountID == "" {
		log.Printf("Account context missing")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Account context missing"})
		return
	}

	account, accessToken, refreshToken, err := h.authService.SwitchAccountRole(accountID, request.Role)
	if err != nil {
		log.Printf("Error switching role: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	_ = h.authService.CreateAuthSession(
		c.Request.Context(),
		account.UserID,
		account.ActiveRole,
		refreshToken,
		c.ClientIP(),
		c.Request.UserAgent(),
		time.Now().Add(auth.RefreshTokenExpiry),
	)

	h.writeAuthResponse(c, account, accessToken, refreshToken)
}

func (h *AuthHandler) Me(c *gin.Context) {
	userID := c.GetString("userId")
	if userID == "" {
		log.Printf("User ID missing")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	userType := c.GetString("userType")
	if userType == "" {
		log.Printf("User type missing")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	accountID := c.GetString("accountId")
	roles := make([]string, 0)
	if rawRoles, ok := c.Get("roles"); ok {
		if typedRoles, ok := rawRoles.([]string); ok {
			roles = typedRoles
		}
	}
	profileIDs := models.AccountProfileIDs{}
	if rawProfileIDs, ok := c.Get("profileIdsByRole"); ok {
		if typedProfileIDs, ok := rawProfileIDs.(map[string]uuid.UUID); ok {
			if v, ok := typedProfileIDs["doctorId"]; ok {
				profileIDs.DoctorID = v.String()
			}
			if v, ok := typedProfileIDs["patientId"]; ok {
				profileIDs.PatientID = v.String()
			}
			if v, ok := typedProfileIDs["receptionistId"]; ok {
				profileIDs.ReceptionistID = v.String()
			}
		}
	}

	accountContext, err := h.authService.GetAccountAuthContextByID(c.Request.Context(), accountID)
	if err != nil {
		log.Printf("Failed to load account context: %v", err)
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	var assignedDoctorID *uuid.UUID
	if userType == "receptionist" {
		_ = h.db.QueryRow(context.Background(), "SELECT assigned_doctor_id FROM receptionists WHERE receptionist_id = $1", userID).Scan(&assignedDoctorID)
	}

	c.JSON(http.StatusOK, gin.H{
		"success":          true,
		"accountId":        accountID,
		"userId":           userID,
		"userType":         userType,
		"firstName":        accountContext.FirstName,
		"firstNameAr":      accountContext.FirstNameAr,
		"lastName":         accountContext.LastName,
		"lastNameAr":       accountContext.LastNameAr,
		"phoneNumber":      accountContext.PhoneNumber,
		"email":            accountContext.Email,
		"roles":            roles,
		"activeRole":       userType,
		"profileIdsByRole": profileIDs,
		"assignedDoctorId": assignedDoctorID,
	})
}

func (h *AuthHandler) Logout(c *gin.Context) {
	refreshToken := ""
	if cookieToken, err := c.Cookie("refresh_token"); err == nil && cookieToken != "" {
		refreshToken = cookieToken
	}
	if refreshToken == "" {
		refreshToken = strings.TrimSpace(c.GetHeader("X-Refresh-Token"))
	}
	if refreshToken == "" {
		var request struct {
			RefreshToken string `json:"refreshToken"`
		}
		_ = c.ShouldBindJSON(&request)
		refreshToken = strings.TrimSpace(request.RefreshToken)
	}
	if refreshToken != "" {
		_ = h.authService.RevokeAuthSession(c.Request.Context(), refreshToken)
	}
	h.clearAuthCookies(c)
	c.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *AuthHandler) ActivateAccount(c *gin.Context) {
	token := c.Query("token")
	if token == "" {
		log.Printf("Token is empty")
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid token"})
		return
	}

	err := h.authService.ActivateAccount(token)
	if err != nil {
		log.Printf("Error activating account: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true, "message": "Account activated successfully"})
}

func (h *AuthHandler) RequestReset(c *gin.Context) {
	contentType := strings.ToLower(strings.TrimSpace(c.GetHeader("Content-Type")))
	if contentType == "" || !strings.HasPrefix(contentType, "application/json") {
		log.Printf("Invalid content type: %s", contentType)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request data"})
		return
	}

	var request struct {
		Email string `json:"email" binding:"required,email"`
	}

	if err := c.ShouldBindJSON(&request); err != nil {
		log.Printf("Error binding JSON: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request data"})
		return
	}

	err := h.authService.RequestPasswordReset(request.Email)
	if err != nil {
		log.Printf("RequestReset failed for email=%s: %v", strings.TrimSpace(request.Email), err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to process password reset request"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "If an account exists for that email, a password reset email has been sent"})
}

func (h *AuthHandler) UpdatePassword(c *gin.Context) {
	var request struct {
		Token    string `json:"token" binding:"required"`
		Password string `json:"password" binding:"required,min=6"`
	}

	if err := c.ShouldBindJSON(&request); err != nil {
		log.Printf("Error binding JSON: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request data"})
		return
	}

	err := h.authService.UpdatePassword(request.Token, request.Password)
	if err != nil {
		log.Printf("Error updating password: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Password updated successfully"})
}

func (h *AuthHandler) RefreshToken(c *gin.Context) {
	refreshToken, err := c.Cookie("refresh_token")
	if err != nil || refreshToken == "" {
		refreshToken = c.GetHeader("Authorization")
		if refreshToken != "" {
			if strings.HasPrefix(refreshToken, "Bearer ") {
				refreshToken = strings.TrimPrefix(refreshToken, "Bearer ")
				if refreshToken == "" {
					log.Println("Invalid or expired refresh token")
					c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired refresh token"})
					return
				}
			}
		}
	}
	if refreshToken == "" {
		log.Println("No token provided.")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "No token provided"})
		return
	}

	token, err := auth.ValidateRefreshToken(refreshToken)
	if err != nil || !token.Valid {
		log.Println("Invalid or expired refresh token : ", err)
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired refresh token"})
		return
	}

	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok {
		log.Println("Invalid token claims")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid token claims"})
		return
	}

	userID, ok := claims["userId"].(string)
	if !ok {
		log.Println("UserID not found in token claims")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid token claims"})
		return
	}

	userType, ok := claims["userType"].(string)
	if !ok {
		log.Println("UserType not found in token claims")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid token claims"})
		return
	}
	accountID, _ := claims["accountId"].(string)
	activeRole, _ := claims["activeRole"].(string)
	if activeRole == "" {
		activeRole = userType
	}
	roles := parseStringSliceClaim(claims["roles"])
	if len(roles) == 0 {
		roles = []string{userType}
	}
	profileIDs := parseProfileIDsClaim(claims["profileIdsByRole"])

	if accountID != "" {
		accountContext, err := h.authService.GetAccountAuthContextByID(c.Request.Context(), accountID)
		if err != nil {
			log.Printf("Failed to get account auth context: %v", err)
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired refresh token"})
			return
		}
		accountContext.ActiveRole = activeRole
		accountContext.Roles = roles
		accountContext.ProfileIDsByRole = profileIDs
		switch activeRole {
		case "doctor":
			if profileIDs.DoctorID != "" {
				accountContext.UserID = profileIDs.DoctorID
			}
		case "receptionist":
			if profileIDs.ReceptionistID != "" {
				accountContext.UserID = profileIDs.ReceptionistID
			}
			assignedDoctorID, _ := h.authService.FetchReceptionistAssignedDoctorID(c.Request.Context(), accountContext.UserID)
			accountContext.AssignedDoctorID = assignedDoctorID
		case "patient":
			if profileIDs.PatientID != "" {
				accountContext.UserID = profileIDs.PatientID
			}
		}

		newAccessToken, err := auth.GenerateScopedToken(
			accountContext.UserID,
			accountContext.ActiveRole,
			accountContext.AccountID,
			accountContext.Roles,
			accountContext.ProfileIDsByRole,
			false,
		)
		if err != nil {
			log.Println("Failed to generate new access token : ", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate new access token"})
			return
		}

		newRefreshToken, err := auth.GenerateScopedToken(
			accountContext.UserID,
			accountContext.ActiveRole,
			accountContext.AccountID,
			accountContext.Roles,
			accountContext.ProfileIDsByRole,
			true,
		)
		if err != nil {
			log.Println("Failed to generate new refresh token : ", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate new refresh token"})
			return
		}

		rotated, err := h.authService.RotateAuthSession(
			c.Request.Context(),
			refreshToken,
			newRefreshToken,
			c.ClientIP(),
			c.Request.UserAgent(),
			time.Now().Add(auth.RefreshTokenExpiry),
		)
		if err != nil {
			log.Println("Failed to rotate auth session : ", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to rotate auth session"})
			return
		}
		if !rotated {
			log.Println("Failed to rotate auth session : session not found")
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired refresh token"})
			return
		}

		h.writeAuthResponse(c, accountContext, newAccessToken, newRefreshToken)
		return
	}

	newAccessToken, err := auth.GenerateAccessToken(userID, userType)
	if err != nil {
		log.Println("Failed to generate new access token : ", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate new access token"})
		return
	}

	newRefreshToken, err := auth.GenerateRefreshToken(userID, userType)
	if err != nil {
		log.Println("Failed to generate new refresh token : ", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate new refresh token"})
		return
	}

	rotated, err := h.authService.RotateAuthSession(
		c.Request.Context(),
		refreshToken,
		newRefreshToken,
		c.ClientIP(),
		c.Request.UserAgent(),
		time.Now().Add(auth.RefreshTokenExpiry),
	)
	if err != nil {
		log.Println("Failed to rotate auth session : ", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to rotate auth session"})
		return
	}
	if !rotated {
		log.Println("Failed to rotate auth session : session not found")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired refresh token"})
		return
	}

	h.setAuthCookies(c, newAccessToken, newRefreshToken)
	c.JSON(http.StatusOK, gin.H{
		"success":          true,
		"accessToken":      newAccessToken,
		"refreshToken":     newRefreshToken,
		"accountId":        accountID,
		"userId":           userID,
		"userType":         userType,
		"roles":            roles,
		"activeRole":       activeRole,
		"profileIdsByRole": profileIDs,
	})
}

func (h *AuthHandler) RegisterAccount(c *gin.Context) {
	var userType string

	if strings.HasPrefix(c.ContentType(), "multipart/form-data") {
		if err := c.Request.ParseMultipartForm(10 << 20); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Failed to parse form"})
			return
		}
		userType = strings.ToLower(strings.TrimSpace(c.PostForm("Type")))
		if userType == "" {
			userType = strings.ToLower(strings.TrimSpace(c.PostForm("type")))
		}
	} else {
		var req struct {
			Type string `json:"type"`
		}
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request data"})
			return
		}
		userType = strings.ToLower(strings.TrimSpace(req.Type))
	}

	switch userType {
	case "doctor":
		if !strings.HasPrefix(c.ContentType(), "multipart/form-data") {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Doctor registration requires multipart/form-data"})
			return
		}
		h.RegisterDoctor(c)
	case "patient":
		if !strings.HasPrefix(c.ContentType(), "multipart/form-data") {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Patient registration requires multipart/form-data"})
			return
		}
		h.RegisterPatient(c)
	case "receptionist":
		h.RegisterReceptionist(c)
	default:
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid or missing account type. Expected: doctor, patient, or receptionist"})
	}
}

func (h *AuthHandler) RegisterDoctor(c *gin.Context) {
	var doctor models.Doctor

	if err := c.Request.ParseMultipartForm(10 << 20); err != nil {
		log.Printf("Failed to parse form: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Failed to parse form"})
		return
	}

	doctor.DoctorID = uuid.New()

	doctor.CIN = c.PostForm("CIN")
	if doctor.CIN == "" {
		doctor.CIN = c.PostForm("cin")
	}
	validatedCIN, err := validators.ValidateCIN(doctor.CIN)
	if err != nil {
		log.Printf("Invalid CIN: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	doctor.CIN = validatedCIN

	doctor.Username = c.PostForm("Username")
	doctor.Password = c.PostForm("Password")
	doctor.Email = c.PostForm("Email")
	doctor.PhoneNumber = c.PostForm("PhoneNumber")
	doctor.ClinicPhoneNumber = c.PostForm("ClinicPhoneNumber")
	showClinicPhoneRaw := strings.ToLower(strings.TrimSpace(c.PostForm("ShowClinicPhone")))
	if showClinicPhoneRaw == "" {
		doctor.ShowClinicPhone = true
	} else {
		doctor.ShowClinicPhone = showClinicPhoneRaw == "true" || showClinicPhoneRaw == "1" || showClinicPhoneRaw == "yes" || showClinicPhoneRaw == "on"
	}
	doctor.FirstName = c.PostForm("FirstName")
	doctor.FirstNameAr = c.PostForm("FirstNameAr")
	doctor.LastName = c.PostForm("LastName")
	doctor.LastNameAr = c.PostForm("LastNameAr")
	doctor.BirthDate = c.PostForm("BirthDate")
	doctor.MedicalLicense = c.PostForm("MedicalLicense")
	doctor.StreetAddress = c.PostForm("StreetAddress")
	doctor.StreetAddressAr = c.PostForm("StreetAddressAr")
	doctor.StreetAddressFr = c.PostForm("StreetAddressFr")
	doctor.CityName = c.PostForm("CityName")
	doctor.CityNameAr = c.PostForm("CityNameAr")
	doctor.CityNameFr = c.PostForm("CityNameFr")
	doctor.StateName = c.PostForm("StateName")
	doctor.StateNameAr = c.PostForm("StateNameAr")
	doctor.StateNameFr = c.PostForm("StateNameFr")
	doctor.ZipCode = c.PostForm("ZipCode")
	doctor.CountryName = c.PostForm("CountryName")
	doctor.CountryNameAr = c.PostForm("CountryNameAr")
	doctor.CountryNameFr = c.PostForm("CountryNameFr")
	doctor.Bio = c.PostForm("Bio")
	doctor.BioAr = c.PostForm("BioAr")
	doctor.BioFr = c.PostForm("BioFr")
	doctor.SpecialtyCode = c.PostForm("SpecialtyCode")
	if doctor.SpecialtyCode == "" {
		doctor.SpecialtyCode = c.PostForm("Specialty")
	}
	doctor.Specialty = doctor.SpecialtyCode
	doctor.Experience = c.PostForm("Experience")
	doctor.Sex = c.PostForm("Sex")
	doctor.ProfilePictureURL = fmt.Sprintf("images/profile_photos/%s.jpg", doctor.DoctorID)

	if latitude := c.PostForm("Latitude"); latitude != "" {
		if lat, err := strconv.ParseFloat(latitude, 64); err == nil {
			doctor.Latitude = lat
		}
	}

	if longitude := c.PostForm("Longitude"); longitude != "" {
		if lng, err := strconv.ParseFloat(longitude, 64); err == nil {
			doctor.Longitude = lng
		}
	}

	file, handler, err := c.Request.FormFile("file")
	if err == nil {
		defer file.Close()
		err = utils.UploadToS3(file, handler, doctor.ProfilePictureURL)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to upload profile photo"})
			return
		}
	}

	if doctor.Username == "" || doctor.Email == "" || doctor.Password == "" || doctor.FirstName == "" || doctor.LastName == "" || doctor.SpecialtyCode == "" || doctor.Experience == "" || doctor.ClinicPhoneNumber == "" {
		log.Println("Missing required fields for doctor registration")
		c.JSON(http.StatusBadRequest, gin.H{"error": "CIN, username, email, password, first name, last name, specialtyCode, experience, and clinic phone number are required"})
		return
	}

	registeredDoctor, err := h.doctorService.RegisterDoctor(doctor)
	if err != nil {
		if err.Error() == "email already exists" || err.Error() == "username already exists" {
			log.Printf("Registration failed: %v", err)
			c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
			return
		}
		log.Printf("Registration failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Registration failed: " + err.Error()})
		return
	}

	verificationLink := validators.GenerateVerificationLink(registeredDoctor.Email, c, h.doctorService.GetDBPool())
	if verificationLink == "" {
		log.Println("Failed to generate verification link")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate verification link"})
		return
	}

	err = validators.SendVerificationEmail(registeredDoctor.Email, verificationLink)
	if err != nil {
		log.Printf("Failed to send verification email: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to send verification email: " + err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"success":   true,
		"doctor_id": registeredDoctor.DoctorID,
		"email":     registeredDoctor.Email,
		"name":      registeredDoctor.FirstName + " " + registeredDoctor.LastName,
	})
}

func (h *AuthHandler) RegisterPatient(c *gin.Context) {
	var patient models.Patient

	if err := c.Request.ParseMultipartForm(10 << 20); err != nil {
		log.Printf("Failed to parse form: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Failed to parse form"})
		return
	}

	patient.PatientID = uuid.New()
	patient.CIN = c.PostForm("CIN")
	if patient.CIN == "" {
		patient.CIN = c.PostForm("cin")
	}
	validatedCIN, err := validators.ValidateCIN(patient.CIN)
	if err != nil {
		log.Printf("Invalid CIN: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	patient.CIN = validatedCIN

	patient.Username = c.PostForm("Username")
	patient.Password = c.PostForm("Password")
	patient.Email = c.PostForm("Email")
	patient.PhoneNumber = c.PostForm("PhoneNumber")
	patient.FirstName = c.PostForm("FirstName")
	patient.FirstNameAr = c.PostForm("FirstNameAr")
	patient.LastName = c.PostForm("LastName")
	patient.LastNameAr = c.PostForm("LastNameAr")
	patient.BirthDate = c.PostForm("BirthDate")
	patient.StreetAddress = c.PostForm("StreetAddress")
	patient.StreetAddressAr = c.PostForm("StreetAddressAr")
	patient.StreetAddressFr = c.PostForm("StreetAddressFr")
	patient.CityName = c.PostForm("CityName")
	patient.CityNameAr = c.PostForm("CityNameAr")
	patient.CityNameFr = c.PostForm("CityNameFr")
	patient.StateName = c.PostForm("StateName")
	patient.StateNameAr = c.PostForm("StateNameAr")
	patient.StateNameFr = c.PostForm("StateNameFr")
	patient.ZipCode = c.PostForm("ZipCode")
	patient.CountryName = c.PostForm("CountryName")
	patient.CountryNameAr = c.PostForm("CountryNameAr")
	patient.CountryNameFr = c.PostForm("CountryNameFr")
	patient.Sex = c.PostForm("Sex")
	patient.Bio = c.PostForm("PatientBio")
	patient.BioAr = c.PostForm("PatientBioAr")

	file, handler, err := c.Request.FormFile("file")
	if err != nil {
		log.Printf("Failed to upload file: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Failed to upload file"})
		return
	}
	defer file.Close()

	fileName := fmt.Sprintf("images/profile_photos/%s.jpg", patient.PatientID.String())
	err = utils.UploadToS3(file, handler, fileName)
	if err != nil {
		log.Printf("Failed to upload profile photo: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to upload profile photo"})
		return
	}
	patient.ProfilePictureURL = fileName

	err = h.patientService.RegisterPatient(patient)
	if err != nil {
		if err.Error() == "email already exists" || err.Error() == "username already exists" {
			log.Printf("Registration failed: %v", err)
			c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
			return
		}
		log.Printf("Registration failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Registration failed: " + err.Error()})
		return
	}

	verificationLink := validators.GenerateVerificationLink(patient.Email, c, h.patientService.GetDBPool())
	if verificationLink == "" {
		log.Println("Failed to generate verification link")
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate verification link"})
		return
	}

	err = validators.SendVerificationEmail(patient.Email, verificationLink)
	if err != nil {
		log.Printf("Failed to send verification email: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to send verification email: " + err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"success": "true",
		"message": "Patient created successfully. Please check your email to verify your account.",
	})
}

func (h *AuthHandler) RegisterReceptionist(c *gin.Context) {
	var req models.ReceptionistRegisterRequest

	if strings.HasPrefix(c.ContentType(), "multipart/form-data") {
		if err := c.Request.ParseMultipartForm(10 << 20); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Failed to parse form"})
			return
		}

		receptionistID := uuid.New()
		req.ReceptionistID = receptionistID.String()
		req.CIN = c.PostForm("CIN")
		if req.CIN == "" {
			req.CIN = c.PostForm("cin")
		}

		req.Username = c.PostForm("Username")
		if req.Username == "" {
			req.Username = c.PostForm("username")
		}
		req.Password = c.PostForm("Password")
		if req.Password == "" {
			req.Password = c.PostForm("password")
		}
		req.Email = c.PostForm("Email")
		if req.Email == "" {
			req.Email = c.PostForm("email")
		}
		req.PhoneNumber = c.PostForm("PhoneNumber")
		if req.PhoneNumber == "" {
			req.PhoneNumber = c.PostForm("phoneNumber")
		}
		req.FirstName = c.PostForm("FirstName")
		if req.FirstName == "" {
			req.FirstName = c.PostForm("firstName")
		}
		req.FirstNameAr = c.PostForm("FirstNameAr")
		if req.FirstNameAr == "" {
			req.FirstNameAr = c.PostForm("firstNameAr")
		}
		req.LastName = c.PostForm("LastName")
		if req.LastName == "" {
			req.LastName = c.PostForm("lastName")
		}
		req.LastNameAr = c.PostForm("LastNameAr")
		if req.LastNameAr == "" {
			req.LastNameAr = c.PostForm("lastNameAr")
		}
		req.BirthDate = c.PostForm("BirthDate")
		if req.BirthDate == "" {
			req.BirthDate = c.PostForm("birthDate")
		}
		req.StreetAddress = c.PostForm("StreetAddress")
		if req.StreetAddress == "" {
			req.StreetAddress = c.PostForm("streetAddress")
		}
		req.StreetAddressAr = c.PostForm("StreetAddressAr")
		if req.StreetAddressAr == "" {
			req.StreetAddressAr = c.PostForm("streetAddressAr")
		}
		req.StreetAddressFr = c.PostForm("StreetAddressFr")
		if req.StreetAddressFr == "" {
			req.StreetAddressFr = c.PostForm("streetAddressFr")
		}
		req.CityName = c.PostForm("CityName")
		if req.CityName == "" {
			req.CityName = c.PostForm("cityName")
		}
		req.CityNameAr = c.PostForm("CityNameAr")
		if req.CityNameAr == "" {
			req.CityNameAr = c.PostForm("cityNameAr")
		}
		req.CityNameFr = c.PostForm("CityNameFr")
		if req.CityNameFr == "" {
			req.CityNameFr = c.PostForm("cityNameFr")
		}
		req.StateName = c.PostForm("StateName")
		if req.StateName == "" {
			req.StateName = c.PostForm("stateName")
		}
		req.StateNameAr = c.PostForm("StateNameAr")
		if req.StateNameAr == "" {
			req.StateNameAr = c.PostForm("stateNameAr")
		}
		req.StateNameFr = c.PostForm("StateNameFr")
		if req.StateNameFr == "" {
			req.StateNameFr = c.PostForm("stateNameFr")
		}
		req.ZipCode = c.PostForm("ZipCode")
		if req.ZipCode == "" {
			req.ZipCode = c.PostForm("zipCode")
		}
		req.CountryName = c.PostForm("CountryName")
		if req.CountryName == "" {
			req.CountryName = c.PostForm("countryName")
		}
		req.CountryNameAr = c.PostForm("CountryNameAr")
		if req.CountryNameAr == "" {
			req.CountryNameAr = c.PostForm("countryNameAr")
		}
		req.CountryNameFr = c.PostForm("CountryNameFr")
		if req.CountryNameFr == "" {
			req.CountryNameFr = c.PostForm("countryNameFr")
		}
		req.Sex = c.PostForm("Sex")
		if req.Sex == "" {
			req.Sex = c.PostForm("sex")
		}
		req.Bio = c.PostForm("Bio")
		if req.Bio == "" {
			req.Bio = c.PostForm("bio")
		}
		req.BioAr = c.PostForm("BioAr")
		if req.BioAr == "" {
			req.BioAr = c.PostForm("bioAr")
		}

		experiencesRaw := c.PostForm("Experiences")
		if experiencesRaw == "" {
			experiencesRaw = c.PostForm("experiences")
		}
		if experiencesRaw != "" {
			if err := json.Unmarshal([]byte(experiencesRaw), &req.Experiences); err != nil {
				log.Printf("Invalid experiences data: %v", err)
				c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid experiences data"})
				return
			}
		}

		file, handler, err := c.Request.FormFile("file")
		if err == nil {
			defer file.Close()
			req.ProfilePictureURL = fmt.Sprintf("images/profile_photos/%s.jpg", receptionistID.String())
			err = utils.UploadToS3(file, handler, req.ProfilePictureURL)
			if err != nil {
				log.Printf("Failed to upload profile photo: %v", err)
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to upload profile photo"})
				return
			}
		}
	} else {
		if err := c.ShouldBindJSON(&req); err != nil {
			log.Printf("Invalid request data: %v", err)
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request data"})
			return
		}
	}

	validatedCIN, err := validators.ValidateCIN(req.CIN)
	if err != nil {
		log.Printf("Invalid CIN: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	req.CIN = validatedCIN

	receptionist, err := h.receptionistService.RegisterReceptionist(req)
	if err != nil {
		log.Printf("Receptionist registration failed: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"success":        true,
		"receptionistId": receptionist.ReceptionistID,
		"receptionist":   receptionist,
	})
}
