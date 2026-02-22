package config

import "testing"

func TestValidateStorageConfig(t *testing.T) {
	t.Run("requires expected bucket owner in production", func(t *testing.T) {
		cfg := &Config{
			AppEnv:       "production",
			S3BucketName: "bucket",
			S3SSEMode:    "AES256",
		}
		if err := cfg.ValidateStorageConfig(); err == nil {
			t.Fatalf("expected error when S3_EXPECTED_BUCKET_OWNER is missing")
		}
	})

	t.Run("requires kms key when aws:kms mode is set", func(t *testing.T) {
		cfg := &Config{
			AppEnv:        "production",
			S3BucketName:  "bucket",
			S3BucketOwner: "123456789012",
			S3SSEMode:     "aws:kms",
		}
		if err := cfg.ValidateStorageConfig(); err == nil {
			t.Fatalf("expected error when S3_SSE_KMS_KEY_ID is missing for aws:kms")
		}
	})

	t.Run("accepts valid production config", func(t *testing.T) {
		cfg := &Config{
			AppEnv:        "production",
			S3BucketName:  "bucket",
			S3BucketOwner: "123456789012",
			S3SSEMode:     "AES256",
		}
		if err := cfg.ValidateStorageConfig(); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
	})
}
