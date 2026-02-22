package auth

import (
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

type User struct {
	ID string `json:"id"`
}

func getEnvBytes(key string) []byte {
	return []byte(os.Getenv(key))
}

var JWTSecret = getEnvBytes("JWT_SECRET_KEY")
var RefreshSecret = getEnvBytes("REFRESH_SECRET_KEY")

const (
	AccessTokenExpiry                 = 15 * time.Minute
	RefreshTokenExpiry                = 7 * 24 * time.Hour
	MinSecretLength                   = 32
	DefaultTokenTypeAccountValidation = "Account Validation"
	DefaultTokenTypePasswordReset     = "Password Reset"
	DefaultFrontendBaseURL            = "http://localhost:3000"
	DefaultAccountValidationTokenTTL  = 24 * time.Hour
	DefaultPasswordResetTokenTTL      = time.Hour
)

func getEnvString(primaryKey string, fallback string) string {
	value := strings.TrimSpace(os.Getenv(primaryKey))
	if value != "" {
		return value
	}
	return fallback
}

func getEnvDuration(primaryKey string, fallback time.Duration) time.Duration {
	raw := strings.TrimSpace(os.Getenv(primaryKey))
	if raw == "" {
		return fallback
	}

	if parsedDuration, err := time.ParseDuration(raw); err == nil && parsedDuration > 0 {
		return parsedDuration
	}

	if minutes, err := strconv.Atoi(raw); err == nil && minutes > 0 {
		return time.Duration(minutes) * time.Minute
	}

	return fallback
}

func TokenTypeAccountValidation() string {
	return getEnvString("ACCOUNT_VALIDATION_TOKEN_TYPE", DefaultTokenTypeAccountValidation)
}

func TokenTypePasswordReset() string {
	return getEnvString("PASSWORD_RESET_TOKEN_TYPE", DefaultTokenTypePasswordReset)
}

func AccountValidationTokenTTL() time.Duration {
	return getEnvDuration("ACCOUNT_VALIDATION_TOKEN_TTL", DefaultAccountValidationTokenTTL)
}

func PasswordResetTokenTTL() time.Duration {
	return getEnvDuration("PASSWORD_RESET_TOKEN_TTL", DefaultPasswordResetTokenTTL)
}

func FrontendBaseURL(configValue string) string {
	if envURL := strings.TrimRight(strings.TrimSpace(os.Getenv("FRONTEND_BASE_URL")), "/"); envURL != "" {
		return envURL
	}

	trimmedConfig := strings.TrimRight(strings.TrimSpace(configValue), "/")
	if trimmedConfig != "" {
		return trimmedConfig
	}

	return DefaultFrontendBaseURL
}

func ValidateSigningSecrets() error {
	JWTSecret = getEnvBytes("JWT_SECRET_KEY")
	RefreshSecret = getEnvBytes("REFRESH_SECRET_KEY")

	if err := validateSecret("JWT secret", JWTSecret); err != nil {
		return err
	}
	if err := validateSecret("refresh secret", RefreshSecret); err != nil {
		return err
	}
	if string(JWTSecret) == string(RefreshSecret) {
		return fmt.Errorf("JWT secret and refresh secret must be different")
	}

	return nil
}

func validateSecret(name string, secret []byte) error {
	trimmed := strings.TrimSpace(string(secret))
	if trimmed == "" {
		return fmt.Errorf("%s is missing", name)
	}
	if len(trimmed) < MinSecretLength {
		return fmt.Errorf("%s is too short: must be at least %d characters", name, MinSecretLength)
	}
	return nil
}

func GenerateTokenPair(userId string, userType string) (string, string, error) {
	accessToken, err := GenerateAccessToken(userId, userType)
	if err != nil {
		return "", "", err
	}

	refreshToken, err := GenerateRefreshToken(userId, userType)
	if err != nil {
		return "", "", err
	}

	return accessToken, refreshToken, nil
}

func GenerateAccessToken(userId string, userType string) (string, error) {
	expirationTime := time.Now().Add(AccessTokenExpiry)

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"userId":   userId,
		"userType": userType,
		"exp":      expirationTime.Unix(),
	})

	tokenString, err := token.SignedString(JWTSecret)
	if err != nil {
		return "", err
	}

	return tokenString, nil
}

func GenerateRefreshToken(userId string, userType string) (string, error) {
	expirationTime := time.Now().Add(RefreshTokenExpiry)
	jti := uuid.NewString()

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"userId":   userId,
		"userType": userType,
		"exp":      expirationTime.Unix(),
		"jti":      jti,
	})

	tokenString, err := token.SignedString(RefreshSecret)
	if err != nil {
		return "", err
	}

	return tokenString, nil
}

func ValidateRefreshToken(tokenString string) (*jwt.Token, error) {
	token, err := jwt.Parse(tokenString, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", token.Header["alg"])
		}
		return RefreshSecret, nil
	})

	if err != nil {
		log.Println("Error parsing refresh token:", err)
		return nil, err
	}

	if !token.Valid {
		log.Println("Invalid refresh token")
		return nil, fmt.Errorf("invalid refresh token")
	}

	return token, nil
}
