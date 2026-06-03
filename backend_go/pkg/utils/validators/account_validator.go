package validators

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	coreauth "healthcare_backend/pkg/auth"
	"log"
	"net/http"
	"net/smtp"
	"net/url"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v4"
	"github.com/jackc/pgx/v4/pgxpool"
)

func SendVerificationEmail(recipientEmail, verificationLink string) error {
	from := strings.TrimSpace(os.Getenv("SMTP_EMAIL"))
	password := os.Getenv("SMTP_EMAIL_PASSWORD")
	to := []string{recipientEmail}
	smtpHost := strings.TrimSpace(os.Getenv("SMTP_HOST"))
	smtpPort := strings.TrimSpace(os.Getenv("SMTP_PORT"))
	if from == "" || password == "" || smtpHost == "" || smtpPort == "" {
		return fmt.Errorf("SMTP configuration is incomplete")
	}

	subject := "Verify Your Email At TBIBI."
	body := "Please verify your email by clicking on the link below:\n" + verificationLink

	message := []byte("From: " + from + "\n" +
		"To: " + recipientEmail + "\n" +
		"Subject: " + subject + "\n\n" +
		body)

	auth := smtp.PlainAuth("", from, password, smtpHost)

	err := smtp.SendMail(smtpHost+":"+smtpPort, auth, from, to, message)
	if err != nil {
		log.Printf("Error sending email: %v", err)
		return fmt.Errorf("failed to send verification email: %v", err)
	}
	return nil
}

func GenerateSecureToken() string {
	token := make([]byte, 32)
	_, err := rand.Read(token)
	if err != nil {
		log.Println("Error generating token: ", err)
		return ""
	}
	encodedToken := base64.URLEncoding.EncodeToString(token)
	return encodedToken
}

var moroccanCINPattern = regexp.MustCompile(`^[A-Z0-9]{6,20}$`)

func ValidateCIN(cin string) (string, error) {
	normalized := strings.ToUpper(strings.TrimSpace(cin))
	if normalized == "" {
		return "", fmt.Errorf("cin is required")
	}
	if !moroccanCINPattern.MatchString(normalized) {
		return "", fmt.Errorf("cin format is invalid")
	}
	return normalized, nil
}

func GenerateVerificationLink(email string, c *gin.Context, pool *pgxpool.Pool) string {
	email = strings.TrimSpace(email)
	token := GenerateSecureToken()
	if token == "" {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not generate verification token"})
		return ""
	}
	baseURL := coreauth.FrontendBaseURL("")
	verificationLink := fmt.Sprintf("%s/activate_account?token=%s", baseURL, url.QueryEscape(token))
	err := SaveVerificationToken(email, token, pool)
	if err != nil {
		log.Println("Error saving verification token: ", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Could not save verification token"})
		return ""
	}
	return verificationLink
}

func SaveVerificationToken(email, token string, pool *pgxpool.Pool) error {
	email = strings.TrimSpace(email)
	token = strings.TrimSpace(token)

	ctx := context.Background()
	tx, err := pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return fmt.Errorf("failed to begin transaction")
	}
	defer func() { _ = tx.Rollback(ctx) }()

	_, err = tx.Exec(ctx,
		"DELETE FROM verification_tokens WHERE email = $1 AND type = $2",
		email, coreauth.TokenTypeAccountValidation())
	if err != nil {
		return fmt.Errorf("failed to clear previous verification tokens")
	}

	_, err = tx.Exec(ctx,
		"INSERT INTO verification_tokens (email, token, type, expires_at) VALUES ($1, $2, $3, $4)",
		email, token, coreauth.TokenTypeAccountValidation(), time.Now().Add(coreauth.AccountValidationTokenTTL()))
	if err != nil {
		log.Println("Error saving verification token: ", err)
		return fmt.Errorf("failed to save verification token: %v", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("failed to commit verification token")
	}

	return nil
}

func IsUserAccountVerified(email string, pool *pgxpool.Pool) (bool, error) {
	if pool == nil {
		log.Println("IsUserAccountVerified called with nil pool")
		return false, fmt.Errorf("database not configured")
	}

	var isVerified bool
	err := pool.QueryRow(context.Background(), "SELECT email_verified FROM accounts WHERE email = $1", email).Scan(&isVerified)
	if err != nil {
		log.Println("Error checking account verification status: ", err)
		return false, fmt.Errorf("failed to check account verification status: %v", err)
	}
	return isVerified, nil
}

func VerifyToken(token string, pool *pgxpool.Pool) (string, error) {
	var email string

	query := `
		WITH consumed AS (
			DELETE FROM verification_tokens
			WHERE token = $1
			  AND type = $2
			  AND (expires_at IS NULL OR expires_at > NOW())
			RETURNING email
		)
		SELECT email FROM consumed LIMIT 1
	`
	err := pool.QueryRow(context.Background(), query, strings.TrimSpace(token), coreauth.TokenTypeAccountValidation()).Scan(&email)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", fmt.Errorf("invalid or expired token")
		}
		log.Printf("Error verifying token: %v", err)
		return "", fmt.Errorf("invalid or expired token")
	}

	return email, nil
}
