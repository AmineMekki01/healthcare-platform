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

	S3BucketName  string
	AWSRegion     string
	AWSAccessKey  string
	AWSSecretKey  string
	S3SSEMode     string
	S3SSEKMSKey   string
	S3BucketOwner string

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

	OpenAIAPIKey string
	OpenAIModel  string
	QdrantHost   string
	QdrantPort   string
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

		S3BucketName:  getEnv("S3_BUCKET_NAME", ""),
		AWSRegion:     getEnv("AWS_REGION", ""),
		AWSAccessKey:  getEnv("AWS_ACCESS_KEY", ""),
		AWSSecretKey:  getEnv("AWS_SECRET_KEY", ""),
		S3SSEMode:     getEnv("S3_SSE_MODE", "AES256"),
		S3SSEKMSKey:   getEnv("S3_SSE_KMS_KEY_ID", ""),
		S3BucketOwner: getEnv("S3_EXPECTED_BUCKET_OWNER", ""),

		SMTPEmail:    getEnv("SMTP_EMAIL", ""),
		SMTPPassword: getEnv("SMTP_EMAIL_PASSWORD", ""),
		SMTPHost:     getEnv("SMTP_HOST", ""),
		SMTPPort:     getEnv("SMTP_PORT", ""),

		JWTSecretKey:     getEnv("JWT_SECRET_KEY", ""),
		RefreshSecretKey: getEnv("REFRESH_SECRET_KEY", ""),

		OpenAIAPIKey: getEnv("OPENAI_API_KEY", ""),
		OpenAIModel:  getEnv("OPENAI_MODEL", "gpt-5-nano"),
		QdrantHost:   getEnv("QDRANT_HOST", "localhost"),
		QdrantPort:   getEnv("QDRANT_PORT", "6334"),

		FrontendBaseURL:    getEnv("FRONTEND_BASE_URL", "http://localhost:3000"),
		CORSAllowedOrigins: corsAllowedOrigins,
		WSAllowedOrigins:   wsAllowedOrigins,

		AppEnv: getEnv("APP_ENV", ""),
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

func (c *Config) ValidateStorageConfig() error {
	if !strings.EqualFold(c.AppEnv, "production") {
		return nil
	}

	if strings.TrimSpace(c.S3BucketName) == "" {
		return fmt.Errorf("S3_BUCKET_NAME is required in production")
	}
	if strings.TrimSpace(c.S3BucketOwner) == "" {
		return fmt.Errorf("S3_EXPECTED_BUCKET_OWNER is required in production")
	}

	mode := strings.ToLower(strings.TrimSpace(c.S3SSEMode))
	switch mode {
	case "", "aes256":
		return nil
	case "aws:kms", "kms", "aws_kms":
		if strings.TrimSpace(c.S3SSEKMSKey) == "" {
			return fmt.Errorf("S3_SSE_KMS_KEY_ID is required when S3_SSE_MODE=aws:kms")
		}
		return nil
	default:
		return fmt.Errorf("invalid S3_SSE_MODE value: %s", c.S3SSEMode)
	}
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
