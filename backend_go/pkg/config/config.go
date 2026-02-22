package config

import (
	"fmt"
	"log"
	"os"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	DatabaseHost        string
	DatabasePort        string
	DatabaseUser        string
	DatabasePassword    string
	DatabaseName        string
	DatabaseSSLMode     string
	DatabaseAutoMigrate bool

	ServerPort string

	S3BucketName string
	AWSRegion    string
	AWSAccessKey string
	AWSSecretKey string

	SMTPEmail    string
	SMTPPassword string
	SMTPHost     string
	SMTPPort     string

	JWTSecretKey     string
	RefreshSecretKey string

	FrontendBaseURL    string
	CORSAllowedOrigins []string
	WSAllowedOrigins   []string

	AppEnv string

	PythonAPIBaseURL string
}

func Load() *Config {
	if err := godotenv.Load(); err != nil {
		log.Printf("No .env file found, using environment variables")
	}

	corsAllowedOrigins := getEnvList("CORS_ALLOWED_ORIGINS")
	wsAllowedOrigins := getEnvList("WS_ALLOWED_ORIGINS")
	if len(wsAllowedOrigins) == 0 {
		wsAllowedOrigins = corsAllowedOrigins
	}

	return &Config{
		DatabaseHost:        getEnv("POSTGRES_HOST", ""),
		DatabasePort:        getEnv("POSTGRES_PORT", ""),
		DatabaseUser:        getEnv("POSTGRES_USER", ""),
		DatabasePassword:    getEnv("POSTGRES_PASSWORD", ""),
		DatabaseName:        getEnv("POSTGRES_DB", ""),
		DatabaseSSLMode:     getEnv("POSTGRES_SSLMODE", ""),
		DatabaseAutoMigrate: getEnvBool("POSTGRES_AUTO_MIGRATE", false),

		ServerPort: getEnv("SERVER_PORT", ""),

		S3BucketName: getEnv("S3_BUCKET_NAME", ""),
		AWSRegion:    getEnv("AWS_REGION", ""),
		AWSAccessKey: getEnv("AWS_ACCESS_KEY", ""),
		AWSSecretKey: getEnv("AWS_SECRET_KEY", ""),

		SMTPEmail:    getEnv("SMTP_EMAIL", ""),
		SMTPPassword: getEnv("SMTP_EMAIL_PASSWORD", ""),
		SMTPHost:     getEnv("SMTP_HOST", ""),
		SMTPPort:     getEnv("SMTP_PORT", ""),

		JWTSecretKey:     getEnv("JWT_SECRET_KEY", ""),
		RefreshSecretKey: getEnv("REFRESH_SECRET_KEY", ""),

		FrontendBaseURL:    getEnv("FRONTEND_BASE_URL", "http://localhost:3000"),
		CORSAllowedOrigins: corsAllowedOrigins,
		WSAllowedOrigins:   wsAllowedOrigins,

		AppEnv: getEnv("APP_ENV", ""),

		PythonAPIBaseURL: getEnv("PYTHON_API_BASE_URL", "http://localhost:8000"),
	}
}

func (c *Config) ValidatePerimeterConfig() error {
	if strings.EqualFold(c.AppEnv, "production") && len(c.CORSAllowedOrigins) == 0 {
		return fmt.Errorf("CORS_ALLOWED_ORIGINS is required in production")
	}
	if strings.EqualFold(c.AppEnv, "production") && len(c.WSAllowedOrigins) == 0 {
		return fmt.Errorf("WS_ALLOWED_ORIGINS is required in production")
	}
	return nil
}

func getEnv(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func getEnvList(key string) []string {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return nil
	}

	parts := strings.Split(raw, ",")
	result := make([]string, 0, len(parts))
	for _, part := range parts {
		trimmed := strings.TrimSpace(part)
		if trimmed == "" {
			continue
		}
		result = append(result, trimmed)
	}

	return result
}

func getEnvBool(key string, fallback bool) bool {
	if value := os.Getenv(key); value != "" {
		switch value {
		case "1", "true", "TRUE", "True", "yes", "YES", "Yes", "y", "Y":
			return true
		case "0", "false", "FALSE", "False", "no", "NO", "No", "n", "N":
			return false
		default:
			return fallback
		}
	}
	return fallback
}
