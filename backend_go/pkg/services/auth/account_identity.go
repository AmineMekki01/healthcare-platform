package auth

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"strings"
	"time"

	coreauth "healthcare_backend/pkg/auth"
	"healthcare_backend/pkg/models"
	utilsvalidators "healthcare_backend/pkg/utils/validators"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v4"
	"golang.org/x/crypto/bcrypt"
)

func (s *AuthService) getAccountByField(ctx context.Context, field, value string) (*models.Account, error) {
	if s.db == nil {
		return nil, fmt.Errorf("database not configured")
	}

	var account models.Account
	query := fmt.Sprintf(`
		SELECT account_id, cin, email,
			COALESCE(first_name, ''), COALESCE(first_name_ar, ''),
			COALESCE(last_name, ''), COALESCE(last_name_ar, ''),
			COALESCE(phone_number, ''), hashed_password, salt,
			email_verified, is_active, created_at, updated_at
		FROM accounts
		WHERE %s = $1
	`, field)

	err := s.db.QueryRow(ctx, query, strings.TrimSpace(value)).Scan(
		&account.AccountID,
		&account.CIN,
		&account.Email,
		&account.FirstName,
		&account.FirstNameAr,
		&account.LastName,
		&account.LastNameAr,
		&account.PhoneNumber,
		&account.HashedPassword,
		&account.Salt,
		&account.EmailVerified,
		&account.IsActive,
		&account.CreatedAt,
		&account.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
		return nil, fmt.Errorf("failed to load account")
	}

	return &account, nil
}

func (s *AuthService) GetAccountByEmail(ctx context.Context, email string) (*models.Account, error) {
	return s.getAccountByField(ctx, "email", email)
}

func (s *AuthService) GetAccountByCIN(ctx context.Context, cin string) (*models.Account, error) {
	return s.getAccountByField(ctx, "cin", cin)
}

func (s *AuthService) GetOrCreateAccount(ctx context.Context, cin, email, firstName, firstNameAr, lastName, lastNameAr, phoneNumber, password string, emailVerified bool) (*models.Account, error) {
	normalizedCIN, err := utilsvalidators.ValidateCIN(cin)
	if err != nil {
		return nil, err
	}

	email = strings.TrimSpace(email)
	if email == "" {
		return nil, fmt.Errorf("email is required")
	}

	if s.db == nil {
		return nil, fmt.Errorf("database not configured")
	}

	if existing, err := s.GetAccountByCIN(ctx, normalizedCIN); err == nil {
		if !strings.EqualFold(existing.Email, email) {
			return nil, fmt.Errorf("cin is already associated with another email")
		}
		if bcrypt.CompareHashAndPassword([]byte(existing.HashedPassword), []byte(password)) != nil {
			return nil, fmt.Errorf("password does not match existing account")
		}
		if err := s.mergeAccountIdentity(ctx, existing.AccountID.String(), firstName, firstNameAr, lastName, lastNameAr, phoneNumber); err != nil {
			return nil, err
		}
		existing.FirstName = pickAccountIdentity(existing.FirstName, firstName)
		existing.FirstNameAr = pickAccountIdentity(existing.FirstNameAr, firstNameAr)
		existing.LastName = pickAccountIdentity(existing.LastName, lastName)
		existing.LastNameAr = pickAccountIdentity(existing.LastNameAr, lastNameAr)
		existing.PhoneNumber = pickAccountIdentity(existing.PhoneNumber, phoneNumber)
		return existing, nil
	} else {
		if !errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
	}

	if existing, err := s.GetAccountByEmail(ctx, email); err == nil {
		if existing.CIN != normalizedCIN {
			return nil, fmt.Errorf("email is already associated with another cin")
		}
		if bcrypt.CompareHashAndPassword([]byte(existing.HashedPassword), []byte(password)) != nil {
			return nil, fmt.Errorf("password does not match existing account")
		}
		if err := s.mergeAccountIdentity(ctx, existing.AccountID.String(), firstName, firstNameAr, lastName, lastNameAr, phoneNumber); err != nil {
			return nil, err
		}
		existing.FirstName = pickAccountIdentity(existing.FirstName, firstName)
		existing.FirstNameAr = pickAccountIdentity(existing.FirstNameAr, firstNameAr)
		existing.LastName = pickAccountIdentity(existing.LastName, lastName)
		existing.LastNameAr = pickAccountIdentity(existing.LastNameAr, lastNameAr)
		existing.PhoneNumber = pickAccountIdentity(existing.PhoneNumber, phoneNumber)
		return existing, nil
	} else {
		if !errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
	}

	saltBytes := make([]byte, 16)
	if _, err := rand.Read(saltBytes); err != nil {
		return nil, fmt.Errorf("error generating salt: %v", err)
	}
	salt := hex.EncodeToString(saltBytes)

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, fmt.Errorf("error hashing password: %v", err)
	}

	account := &models.Account{
		AccountID:      uuid.New(),
		CIN:            normalizedCIN,
		Email:          email,
		FirstName:      strings.TrimSpace(firstName),
		FirstNameAr:    strings.TrimSpace(firstNameAr),
		LastName:       strings.TrimSpace(lastName),
		LastNameAr:     strings.TrimSpace(lastNameAr),
		PhoneNumber:    strings.TrimSpace(phoneNumber),
		HashedPassword: string(hashedPassword),
		Salt:           salt,
		EmailVerified:  emailVerified,
		IsActive:       true,
		CreatedAt:      time.Now(),
		UpdatedAt:      time.Now(),
	}

	_, err = s.db.Exec(ctx, `
		INSERT INTO accounts (
			account_id, cin, email, first_name, first_name_ar, last_name, last_name_ar,
			phone_number, hashed_password, salt, email_verified, is_active, created_at, updated_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
	`,
		account.AccountID,
		account.CIN,
		account.Email,
		nullIfEmptyString(account.FirstName),
		nullIfEmptyString(account.FirstNameAr),
		nullIfEmptyString(account.LastName),
		nullIfEmptyString(account.LastNameAr),
		nullIfEmptyString(account.PhoneNumber),
		account.HashedPassword,
		account.Salt,
		account.EmailVerified,
		account.IsActive,
		account.CreatedAt,
		account.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("failed to create account: %v", err)
	}

	return account, nil
}

func pickAccountIdentity(current, next string) string {
	current = strings.TrimSpace(current)
	next = strings.TrimSpace(next)
	if current != "" {
		return current
	}
	return next
}

func (s *AuthService) mergeAccountIdentity(ctx context.Context, accountID, firstName, firstNameAr, lastName, lastNameAr, phoneNumber string) error {
	if s.db == nil {
		return fmt.Errorf("database not configured")
	}

	_, err := s.db.Exec(ctx, `
		UPDATE accounts
		SET
			first_name = COALESCE(NULLIF(first_name, ''), NULLIF($1, '')),
			first_name_ar = COALESCE(NULLIF(first_name_ar, ''), NULLIF($2, '')),
			last_name = COALESCE(NULLIF(last_name, ''), NULLIF($3, '')),
			last_name_ar = COALESCE(NULLIF(last_name_ar, ''), NULLIF($4, '')),
			phone_number = COALESCE(NULLIF(phone_number, ''), NULLIF($5, '')),
			updated_at = NOW()
		WHERE account_id = $6
	`, strings.TrimSpace(firstName), strings.TrimSpace(firstNameAr), strings.TrimSpace(lastName), strings.TrimSpace(lastNameAr), strings.TrimSpace(phoneNumber), accountID)
	if err != nil {
		return fmt.Errorf("failed to update account identity: %v", err)
	}

	return nil
}

func nullIfEmptyString(value string) any {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	return value
}

func (s *AuthService) loadAccountRoles(ctx context.Context, accountID string) (models.AccountProfileIDs, []string, error) {
	profileIDs := models.AccountProfileIDs{}
	roles := make([]string, 0, 3)

	if doctorID, err := s.fetchRoleProfileID(ctx, "doctor_info", "doctor_id", accountID); err != nil {
		return models.AccountProfileIDs{}, nil, err
	} else if doctorID != "" {
		profileIDs.DoctorID = doctorID
		roles = append(roles, "doctor")
	}

	if receptionistID, err := s.fetchRoleProfileID(ctx, "receptionists", "receptionist_id", accountID); err != nil {
		return models.AccountProfileIDs{}, nil, err
	} else if receptionistID != "" {
		profileIDs.ReceptionistID = receptionistID
		roles = append(roles, "receptionist")
	}

	if patientID, err := s.fetchRoleProfileID(ctx, "patient_info", "patient_id", accountID); err != nil {
		return models.AccountProfileIDs{}, nil, err
	} else if patientID != "" {
		profileIDs.PatientID = patientID
		roles = append(roles, "patient")
	}

	return profileIDs, roles, nil
}

func (s *AuthService) fetchRoleProfileID(ctx context.Context, tableName, columnName, accountID string) (string, error) {
	if s.db == nil {
		return "", fmt.Errorf("database not configured")
	}

	var profileID string
	query := fmt.Sprintf(`SELECT %s::text FROM %s WHERE account_id = $1 LIMIT 1`, columnName, tableName)
	err := s.db.QueryRow(ctx, query, accountID).Scan(&profileID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", nil
		}
		return "", fmt.Errorf("failed to load %s profile", tableName)
	}
	return profileID, nil
}

func (s *AuthService) FetchReceptionistAssignedDoctorID(ctx context.Context, receptionistID string) (*uuid.UUID, error) {
	if s.db == nil {
		return nil, fmt.Errorf("database not configured")
	}

	var assignedDoctorID *uuid.UUID
	err := s.db.QueryRow(ctx, `SELECT assigned_doctor_id FROM receptionists WHERE receptionist_id = $1`, receptionistID).Scan(&assignedDoctorID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to load receptionist assignment")
	}
	return assignedDoctorID, nil
}

func defaultActiveRole(roles []string) string {
	for _, role := range roles {
		if role != "patient" {
			return role
		}
	}
	if len(roles) > 0 {
		return roles[0]
	}
	return "patient"
}

func (s *AuthService) loadAccountAuthContext(ctx context.Context, account *models.Account) (*models.AccountAuthContext, error) {
	if account == nil {
		return nil, fmt.Errorf("account not found")
	}
	if !account.IsActive {
		return nil, fmt.Errorf("account is deactivated")
	}
	if !account.EmailVerified {
		return nil, fmt.Errorf("account not verified")
	}

	profileIDs, roles, err := s.loadAccountRoles(ctx, account.AccountID.String())
	if err != nil {
		return nil, err
	}
	if len(roles) == 0 {
		return nil, fmt.Errorf("account has no role profiles")
	}

	activeRole := defaultActiveRole(roles)
	userID := ""
	switch activeRole {
	case "doctor":
		userID = profileIDs.DoctorID
	case "receptionist":
		userID = profileIDs.ReceptionistID
	case "patient":
		userID = profileIDs.PatientID
	}
	if userID == "" {
		return nil, fmt.Errorf("account profile missing for active role")
	}

	var assignedDoctorID *uuid.UUID
	if activeRole == "receptionist" {
		assignedDoctorID, err = s.FetchReceptionistAssignedDoctorID(ctx, userID)
		if err != nil {
			return nil, err
		}
	}

	return &models.AccountAuthContext{
		AccountID:        account.AccountID.String(),
		CIN:              account.CIN,
		Email:            account.Email,
		FirstName:        account.FirstName,
		FirstNameAr:      account.FirstNameAr,
		LastName:         account.LastName,
		LastNameAr:       account.LastNameAr,
		PhoneNumber:      account.PhoneNumber,
		Roles:            roles,
		ActiveRole:       activeRole,
		UserID:           userID,
		AssignedDoctorID: assignedDoctorID,
		ProfileIDsByRole: profileIDs,
	}, nil
}

func (s *AuthService) GetAccountAuthContextByEmail(ctx context.Context, email string) (*models.AccountAuthContext, error) {
	account, err := s.GetAccountByEmail(ctx, email)
	if err != nil {
		return nil, err
	}
	return s.loadAccountAuthContext(ctx, account)
}

func (s *AuthService) GetAccountAuthContextByID(ctx context.Context, accountID string) (*models.AccountAuthContext, error) {
	if s.db == nil {
		return nil, fmt.Errorf("database not configured")
	}
	var account models.Account
	err := s.db.QueryRow(ctx, `
		SELECT account_id, cin, email,
			COALESCE(first_name, ''), COALESCE(first_name_ar, ''),
			COALESCE(last_name, ''), COALESCE(last_name_ar, ''),
			COALESCE(phone_number, ''), hashed_password, salt,
			email_verified, is_active, created_at, updated_at
		FROM accounts
		WHERE account_id = $1
	`, accountID).Scan(
		&account.AccountID,
		&account.CIN,
		&account.Email,
		&account.FirstName,
		&account.FirstNameAr,
		&account.LastName,
		&account.LastNameAr,
		&account.PhoneNumber,
		&account.HashedPassword,
		&account.Salt,
		&account.EmailVerified,
		&account.IsActive,
		&account.CreatedAt,
		&account.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("account not found")
		}
		return nil, fmt.Errorf("failed to load account")
	}
	return s.loadAccountAuthContext(ctx, &account)
}

func (s *AuthService) LoginAccount(email, password string) (*models.AccountAuthContext, string, string, error) {
	ctx := context.Background()
	account, err := s.GetAccountByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {

			return nil, "", "", fmt.Errorf("account not found")
		}
		return nil, "", "", err
	}

	if err := bcrypt.CompareHashAndPassword([]byte(account.HashedPassword), []byte(password)); err != nil {
		return nil, "", "", fmt.Errorf("invalid credentials")
	}

	accountContext, err := s.loadAccountAuthContext(ctx, account)
	if err != nil {
		return nil, "", "", err
	}

	accessToken, err := coreauth.GenerateScopedToken(
		accountContext.UserID,
		accountContext.ActiveRole,
		accountContext.AccountID,
		accountContext.Roles,
		accountContext.ProfileIDsByRole,
		false,
	)
	if err != nil {
		return nil, "", "", fmt.Errorf("failed to generate access token")
	}

	refreshToken, err := coreauth.GenerateScopedToken(
		accountContext.UserID,
		accountContext.ActiveRole,
		accountContext.AccountID,
		accountContext.Roles,
		accountContext.ProfileIDsByRole,
		true,
	)
	if err != nil {
		return nil, "", "", fmt.Errorf("failed to generate refresh token")
	}

	return accountContext, accessToken, refreshToken, nil
}

func (s *AuthService) SwitchAccountRole(accountID, role string) (*models.AccountAuthContext, string, string, error) {
	ctx := context.Background()
	accountContext, err := s.GetAccountAuthContextByID(ctx, accountID)
	if err != nil {
		return nil, "", "", err
	}

	requestedRole := strings.TrimSpace(role)
	if requestedRole == "" {
		return nil, "", "", fmt.Errorf("role is required")
	}

	allowed := false
	for _, existingRole := range accountContext.Roles {
		if existingRole == requestedRole {
			allowed = true
			break
		}
	}
	if !allowed {
		return nil, "", "", fmt.Errorf("role is not assigned to this account")
	}

	userID := ""
	switch requestedRole {
	case "doctor":
		userID = accountContext.ProfileIDsByRole.DoctorID
	case "receptionist":
		userID = accountContext.ProfileIDsByRole.ReceptionistID
	case "patient":
		userID = accountContext.ProfileIDsByRole.PatientID
	default:
		return nil, "", "", fmt.Errorf("invalid role")
	}
	if userID == "" {
		return nil, "", "", fmt.Errorf("role profile missing")
	}

	activeContext := *accountContext
	activeContext.ActiveRole = requestedRole
	activeContext.UserID = userID
	if requestedRole == "receptionist" {
		assignedDoctorID, err := s.FetchReceptionistAssignedDoctorID(ctx, userID)
		if err != nil {
			return nil, "", "", err
		}
		activeContext.AssignedDoctorID = assignedDoctorID
	} else {
		activeContext.AssignedDoctorID = nil
	}

	accessToken, err := coreauth.GenerateScopedToken(
		activeContext.UserID,
		activeContext.ActiveRole,
		activeContext.AccountID,
		activeContext.Roles,
		activeContext.ProfileIDsByRole,
		false,
	)
	if err != nil {
		return nil, "", "", fmt.Errorf("failed to generate token")
	}

	refreshToken, err := coreauth.GenerateScopedToken(
		activeContext.UserID,
		activeContext.ActiveRole,
		activeContext.AccountID,
		activeContext.Roles,
		activeContext.ProfileIDsByRole,
		true,
	)
	if err != nil {
		return nil, "", "", fmt.Errorf("failed to generate token")
	}

	return &activeContext, accessToken, refreshToken, nil
}

func (s *AuthService) createOrReuseAccount(ctx context.Context, cin, email, phoneNumber, password string, emailVerified bool) (*models.Account, error) {
	return s.GetOrCreateAccount(ctx, cin, email, "", "", "", "", phoneNumber, password, emailVerified)
}

func (s *AuthService) logAccountContextFailure(err error, email string) {
	if err != nil {
		log.Printf("Account context lookup failed for %s: %v", strings.TrimSpace(email), err)
	}
}
