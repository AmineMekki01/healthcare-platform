package auth

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	coreauth "healthcare_backend/pkg/auth"
	"log"
	"net/smtp"
	"net/url"
	"strings"
	"time"

	"healthcare_backend/pkg/config"

	"github.com/jackc/pgx/v4"
	"github.com/jackc/pgx/v4/pgxpool"
	"golang.org/x/crypto/bcrypt"
)

type AuthService struct {
	db  *pgxpool.Pool
	cfg *config.Config
}

func NewAuthService(db *pgxpool.Pool, cfg *config.Config) *AuthService {
	return &AuthService{
		db:  db,
		cfg: cfg,
	}
}

func (s *AuthService) frontendBaseURL() string {
	configValue := ""
	if s.cfg != nil {
		configValue = s.cfg.FrontendBaseURL
	}
	return coreauth.FrontendBaseURL(configValue)
}

func (s *AuthService) buildResetLink(token string) string {
	return fmt.Sprintf("%s/reset-password?token=%s", s.frontendBaseURL(), url.QueryEscape(token))
}

func (s *AuthService) consumeVerificationToken(ctx context.Context, tx pgx.Tx, token, tokenType string) (string, error) {
	var email string
	err := tx.QueryRow(ctx, `
		WITH consumed AS (
			DELETE FROM verification_tokens
			WHERE token = $1
			  AND type = $2
			  AND (expires_at IS NULL OR expires_at > NOW())
			RETURNING email
		)
		SELECT email FROM consumed LIMIT 1
	`, token, tokenType).Scan(&email)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", fmt.Errorf("invalid or expired token")
		}
		return "", fmt.Errorf("failed to consume verification token")
	}

	return email, nil
}

func (s *AuthService) ActivateAccount(token string) error {
	token = strings.TrimSpace(token)
	if token == "" {
		return fmt.Errorf("invalid token")
	}

	if s.db == nil {
		return fmt.Errorf("database not configured")
	}

	ctx := context.Background()
	tx, err := s.db.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return fmt.Errorf("failed to begin transaction")
	}
	defer func() { _ = tx.Rollback(ctx) }()

	email, err := s.consumeVerificationToken(ctx, tx, token, coreauth.TokenTypeAccountValidation())
	if err != nil {
		if err.Error() == "invalid or expired token" {
			log.Println("Activation token is no longer valid")
			return fmt.Errorf("token is no longer valid")
		}
		return err
	}

	updated := false

	patientTag, err := tx.Exec(ctx, "UPDATE patient_info SET is_verified = true WHERE email = $1", email)
	if err != nil {
		log.Println("Error updating patient verification status:", err)
		return fmt.Errorf("failed to verify account")
	}
	if patientTag.RowsAffected() > 0 {
		updated = true
	}

	doctorTag, err := tx.Exec(ctx, "UPDATE doctor_info SET is_verified = true WHERE email = $1", email)
	if err != nil {
		log.Println("Error updating doctor verification status:", err)
		return fmt.Errorf("failed to verify account")
	}
	if doctorTag.RowsAffected() > 0 {
		updated = true
	}

	receptionistTag, err := tx.Exec(ctx, "UPDATE receptionists SET email_verified = true WHERE email = $1", email)
	if err != nil {
		log.Println("Error updating receptionist verification status:", err)
		return fmt.Errorf("failed to verify account")
	}
	if receptionistTag.RowsAffected() > 0 {
		updated = true
	}

	if !updated {
		return fmt.Errorf("user not found")
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("failed to commit account activation")
	}

	return nil
}

func (s *AuthService) RequestPasswordReset(email string) error {
	email = strings.TrimSpace(email)
	if email == "" {
		return fmt.Errorf("email is required")
	}

	if s.db == nil {
		return fmt.Errorf("database not configured")
	}

	var userExists bool
	err := s.db.QueryRow(context.Background(),
		"SELECT EXISTS(SELECT 1 FROM patient_info WHERE email = $1) OR EXISTS(SELECT 1 FROM doctor_info WHERE email = $1) OR EXISTS(SELECT 1 FROM receptionists WHERE email = $1)",
		email).Scan(&userExists)
	if err != nil {
		log.Printf("Error checking user existence: %v", err)
		return fmt.Errorf("internal server error")
	}

	if !userExists {
		return nil
	}

	token, err := s.GenerateSecureToken()
	if err != nil {
		return fmt.Errorf("failed to generate reset token")
	}

	ctx := context.Background()
	tx, err := s.db.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return fmt.Errorf("failed to begin transaction")
	}
	defer func() { _ = tx.Rollback(ctx) }()

	_, err = tx.Exec(ctx,
		"DELETE FROM verification_tokens WHERE email = $1 AND type = $2",
		email, coreauth.TokenTypePasswordReset())
	if err != nil {
		log.Printf("Error cleaning previous reset tokens: %v", err)
		return fmt.Errorf("failed to store reset token")
	}

	_, err = tx.Exec(ctx,
		"INSERT INTO verification_tokens (email, token, type, expires_at) VALUES ($1, $2, $3, $4)",
		email, token, coreauth.TokenTypePasswordReset(), time.Now().Add(coreauth.PasswordResetTokenTTL()))
	if err != nil {
		log.Printf("Error storing reset token: %v", err)
		return fmt.Errorf("failed to store reset token")
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("failed to commit reset token")
	}

	resetLink := s.buildResetLink(token)
	if err := s.SendResetPasswordEmail(email, resetLink); err != nil {
		log.Printf("Error sending reset email: %v", err)
	}

	return nil
}

func (s *AuthService) UpdatePassword(token, newPassword string) error {
	token = strings.TrimSpace(token)
	if token == "" || newPassword == "" {
		return fmt.Errorf("token and password are required")
	}

	if s.db == nil {
		return fmt.Errorf("database not configured")
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return fmt.Errorf("failed to hash password")
	}

	ctx := context.Background()
	tx, err := s.db.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return fmt.Errorf("failed to begin transaction")
	}
	defer func() { _ = tx.Rollback(ctx) }()

	email, err := s.consumeVerificationToken(ctx, tx, token, coreauth.TokenTypePasswordReset())
	if err != nil {
		return err
	}

	updatedRows := int64(0)

	patientTag, err := tx.Exec(ctx,
		"UPDATE patient_info SET hashed_password = $1, updated_at = NOW() WHERE email = $2",
		string(hashedPassword), email)
	if err != nil {
		log.Printf("Error updating patient password: %v", err)
		return fmt.Errorf("failed to update password")
	}
	updatedRows += patientTag.RowsAffected()

	doctorTag, err := tx.Exec(ctx,
		"UPDATE doctor_info SET hashed_password = $1, updated_at = NOW() WHERE email = $2",
		string(hashedPassword), email)
	if err != nil {
		log.Printf("Error updating doctor password: %v", err)
		return fmt.Errorf("failed to update password")
	}
	updatedRows += doctorTag.RowsAffected()

	receptionistTag, err := tx.Exec(ctx,
		"UPDATE receptionists SET hashed_password = $1, updated_at = NOW() WHERE email = $2",
		string(hashedPassword), email)
	if err != nil {
		log.Printf("Error updating receptionist password: %v", err)
		return fmt.Errorf("failed to update password")
	}
	updatedRows += receptionistTag.RowsAffected()

	if updatedRows == 0 {
		return fmt.Errorf("user not found")
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("failed to commit password update")
	}

	return nil
}

const TokenLength = 64

func (s *AuthService) GenerateSecureToken() (string, error) {
	token := make([]byte, TokenLength)
	_, err := rand.Read(token)
	if err != nil {
		return "", err
	}
	return hex.EncodeToString(token), nil
}

func (s *AuthService) SendResetPasswordEmail(recipientEmail, verificationLink string) error {
	from := s.cfg.SMTPEmail
	password := s.cfg.SMTPPassword
	to := []string{recipientEmail}
	smtpHost := s.cfg.SMTPHost
	smtpPort := s.cfg.SMTPPort

	subject := "Password Reset Request"
	body := fmt.Sprintf("Click the link below to reset your password:\n%s", verificationLink)

	message := []byte("From: " + from + "\n" +
		"To: " + recipientEmail + "\n" +
		"Subject: " + subject + "\n\n" +
		body)

	auth := smtp.PlainAuth("", from, password, smtpHost)
	err := smtp.SendMail(smtpHost+":"+smtpPort, auth, from, to, message)
	if err != nil {
		log.Printf("Error sending email: %v", err)
		return fmt.Errorf("failed to send reset email")
	}

	return nil
}
