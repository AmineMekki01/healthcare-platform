package utils

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"log"
	"mime/multipart"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/aws/aws-sdk-go-v2/service/s3/types"
)

var (
	s3InitMu        sync.Mutex
	cachedS3Client  *s3.Client
	cachedAWSConfig aws.Config
	awsConfigLoaded bool
)

func GeneratePresignedURL(presignClient *s3.PresignClient, bucket, key string) (string, error) {
	safeKey, err := SanitizeS3ObjectKey(key)
	if err != nil {
		return "", err
	}

	input := &s3.GetObjectInput{
		Bucket: aws.String(bucket),
		Key:    aws.String(safeKey),
	}
	if owner := expectedBucketOwner(); owner != "" {
		input.ExpectedBucketOwner = aws.String(owner)
	}

	request, err := presignClient.PresignGetObject(context.TODO(), &s3.GetObjectInput{
		Bucket:              input.Bucket,
		Key:                 input.Key,
		ExpectedBucketOwner: input.ExpectedBucketOwner,
	}, func(opts *s3.PresignOptions) {
		opts.Expires = time.Minute * 5
	})
	if err != nil {
		log.Println("Error creating the presigned URL:", err)
		return "", err
	}

	return request.URL, nil
}

func createS3Client() (*s3.Client, error) {
	s3InitMu.Lock()
	defer s3InitMu.Unlock()

	if cachedS3Client != nil {
		return cachedS3Client, nil
	}

	if !awsConfigLoaded {
		cfg, err := config.LoadDefaultConfig(context.TODO())
		if err != nil {
			return nil, fmt.Errorf("failed to load AWS config: %v", err)
		}
		if cfg.Region == "" {
			return nil, fmt.Errorf("AWS region not found in environment variables, config file, or instance metadata")
		}
		cachedAWSConfig = cfg
		awsConfigLoaded = true
	}

	cachedS3Client = s3.NewFromConfig(cachedAWSConfig)
	return cachedS3Client, nil
}

func GetS3Client() (*s3.Client, error) {
	return createS3Client()
}

func UploadToS3(file multipart.File, handler *multipart.FileHeader, filePath string) error {
	s3Client, err := createS3Client()
	if err != nil {
		log.Printf("Warning: Failed to create S3 client: %v", err)
		return fmt.Errorf("S3 not configured: %v", err)
	}

	validated, err := ValidateAndReadUploadedFile(file, handler, ImageUploadPolicy())
	if err != nil {
		return err
	}

	safeKey, err := SanitizeS3ObjectKey(filePath)
	if err != nil {
		return err
	}

	bucket := os.Getenv("S3_BUCKET_NAME")
	if bucket == "" {
		return fmt.Errorf("S3_BUCKET_NAME environment variable is not set")
	}

	putInput := &s3.PutObjectInput{
		Bucket:        aws.String(bucket),
		Key:           aws.String(safeKey),
		Body:          bytes.NewReader(validated.Content),
		ContentLength: aws.Int64(validated.Size),
		ContentType:   aws.String(validated.ContentType),
	}
	if owner := expectedBucketOwner(); owner != "" {
		putInput.ExpectedBucketOwner = aws.String(owner)
	}
	if err := applyS3PutSecurity(putInput); err != nil {
		return err
	}

	_, err = s3Client.PutObject(context.TODO(), putInput)

	if err != nil {
		log.Printf("Error uploading file to S3: %v\n", err)
		return err
	}
	return nil
}

func DeleteFromS3(filePath string) error {
	s3Client, err := createS3Client()
	if err != nil {
		log.Printf("Warning: Failed to create S3 client: %v", err)
		return fmt.Errorf("S3 not configured: %v", err)
	}

	safeKey, err := SanitizeS3ObjectKey(filePath)
	if err != nil {
		return err
	}

	bucket := os.Getenv("S3_BUCKET_NAME")
	if bucket == "" {
		return fmt.Errorf("S3_BUCKET_NAME environment variable is not set")
	}

	deleteInput := &s3.DeleteObjectInput{
		Bucket: aws.String(bucket),
		Key:    aws.String(safeKey),
	}
	if owner := expectedBucketOwner(); owner != "" {
		deleteInput.ExpectedBucketOwner = aws.String(owner)
	}

	_, err = s3Client.DeleteObject(context.TODO(), deleteInput)

	if err != nil {
		log.Printf("Error deleting file from S3: %v\n", err)
		return err
	}

	return nil
}

func GeneratePresignedObjectURL(key string) (string, error) {
	client, err := createS3Client()
	if err != nil {
		log.Printf("Warning: Failed to create S3 client: %v", err)
		return "", fmt.Errorf("S3 not configured: %v", err)
	}

	safeKey, err := SanitizeS3ObjectKey(key)
	if err != nil {
		return "", err
	}

	presignClient := s3.NewPresignClient(client)
	bucket := os.Getenv("S3_BUCKET_NAME")
	if bucket == "" {
		log.Println("S3_BUCKET_NAME environment variable is not set")
		return "", fmt.Errorf("S3_BUCKET_NAME environment variable is not set")
	}

	getInput := &s3.GetObjectInput{
		Bucket: aws.String(bucket),
		Key:    aws.String(safeKey),
	}
	if owner := expectedBucketOwner(); owner != "" {
		getInput.ExpectedBucketOwner = aws.String(owner)
	}

	req, err := presignClient.PresignGetObject(context.TODO(), getInput, func(opts *s3.PresignOptions) {
		opts.Expires = time.Minute * 5
	})
	if err != nil {
		log.Printf("Error generating presigned URL for key %s: %v", safeKey, err)
		return "", err
	}
	return req.URL, nil
}

func UploadToS3WithReader(filePath string, content io.Reader, contentLength int64, contentType string) error {
	safeKey, err := SanitizeS3ObjectKey(filePath)
	if err != nil {
		return err
	}

	s3Client, err := createS3Client()
	if err != nil {
		log.Printf("Warning: Failed to create S3 client: %v", err)
		return fmt.Errorf("S3 not configured: %v", err)
	}

	bucket := os.Getenv("S3_BUCKET_NAME")
	if bucket == "" {
		return fmt.Errorf("S3_BUCKET_NAME environment variable is not set")
	}

	putInput := &s3.PutObjectInput{
		Bucket:        aws.String(bucket),
		Key:           aws.String(safeKey),
		Body:          content,
		ContentLength: aws.Int64(contentLength),
		ContentType:   aws.String(strings.TrimSpace(contentType)),
	}
	if owner := expectedBucketOwner(); owner != "" {
		putInput.ExpectedBucketOwner = aws.String(owner)
	}
	if err := applyS3PutSecurity(putInput); err != nil {
		return err
	}

	_, err = s3Client.PutObject(context.TODO(), putInput)

	if err != nil {
		log.Printf("Error uploading file to S3: %v\n", err)
		return err
	}
	return nil
}

func DownloadFromS3(filePath string) (io.ReadCloser, error) {
	s3Client, err := createS3Client()
	if err != nil {
		log.Printf("Warning: Failed to create S3 client: %v", err)
		return nil, fmt.Errorf("S3 not configured: %v", err)
	}

	safeKey, err := SanitizeS3ObjectKey(filePath)
	if err != nil {
		return nil, err
	}

	bucket := os.Getenv("S3_BUCKET_NAME")
	if bucket == "" {
		return nil, fmt.Errorf("S3_BUCKET_NAME environment variable is not set")
	}

	getInput := &s3.GetObjectInput{
		Bucket: aws.String(bucket),
		Key:    aws.String(safeKey),
	}
	if owner := expectedBucketOwner(); owner != "" {
		getInput.ExpectedBucketOwner = aws.String(owner)
	}

	result, err := s3Client.GetObject(context.TODO(), getInput)
	if err != nil {
		log.Printf("Error downloading file from S3: %v\n", err)
		return nil, err
	}

	return result.Body, nil
}

func CopyS3Object(sourceKey, destKey string) error {
	s3Client, err := createS3Client()
	if err != nil {
		log.Printf("Warning: Failed to create S3 client: %v", err)
		return fmt.Errorf("S3 not configured: %v", err)
	}

	safeSourceKey, err := SanitizeS3ObjectKey(sourceKey)
	if err != nil {
		return err
	}
	safeDestKey, err := SanitizeS3ObjectKey(destKey)
	if err != nil {
		return err
	}

	bucket := os.Getenv("S3_BUCKET_NAME")
	if bucket == "" {
		return fmt.Errorf("S3_BUCKET_NAME environment variable is not set")
	}

	pathSegments := strings.Split(safeSourceKey, "/")

	encodedSegments := make([]string, len(pathSegments))
	for i, seg := range pathSegments {
		encodedSegments[i] = url.QueryEscape(seg)
		encodedSegments[i] = strings.ReplaceAll(encodedSegments[i], "+", "%20")
	}
	encodedKey := strings.Join(encodedSegments, "/")
	copySource := bucket + "/" + encodedKey

	copyInput := &s3.CopyObjectInput{
		Bucket:     aws.String(bucket),
		CopySource: aws.String(copySource),
		Key:        aws.String(safeDestKey),
	}
	if owner := expectedBucketOwner(); owner != "" {
		copyInput.ExpectedBucketOwner = aws.String(owner)
		copyInput.ExpectedSourceBucketOwner = aws.String(owner)
	}
	if err := applyS3CopySecurity(copyInput); err != nil {
		return err
	}

	_, err = s3Client.CopyObject(context.TODO(), copyInput)

	if err != nil {
		log.Printf("Error copying S3 object from %s to %s: %v\n", safeSourceKey, safeDestKey, err)
		return err
	}

	return nil
}

func GetAWSConfig() (aws.Config, error) {
	s3InitMu.Lock()
	defer s3InitMu.Unlock()

	if awsConfigLoaded {
		return cachedAWSConfig, nil
	}

	cfg, err := config.LoadDefaultConfig(context.TODO())
	if err != nil {
		return aws.Config{}, fmt.Errorf("failed to load AWS config: %v", err)
	}
	if cfg.Region == "" {
		return aws.Config{}, fmt.Errorf("AWS region not found in environment variables, config file, or instance metadata")
	}

	cachedAWSConfig = cfg
	awsConfigLoaded = true
	return cfg, nil
}

func SanitizeS3ObjectKey(key string) (string, error) {
	replaced := strings.TrimSpace(strings.ReplaceAll(key, "\\", "/"))
	if replaced == "" {
		return "", fmt.Errorf("s3 object key is required")
	}

	segments := strings.Split(replaced, "/")
	cleanedSegments := make([]string, 0, len(segments))
	for _, seg := range segments {
		trimmed := strings.TrimSpace(seg)
		if trimmed == "" || trimmed == "." {
			continue
		}
		if trimmed == ".." {
			return "", fmt.Errorf("invalid s3 object key")
		}
		if strings.ContainsAny(trimmed, "\x00\r\n") {
			return "", fmt.Errorf("invalid s3 object key")
		}
		cleanedSegments = append(cleanedSegments, trimmed)
	}

	if len(cleanedSegments) == 0 {
		return "", fmt.Errorf("invalid s3 object key")
	}

	cleaned := path.Clean(strings.Join(cleanedSegments, "/"))
	cleaned = strings.TrimPrefix(cleaned, "/")
	if cleaned == "" || cleaned == "." || strings.HasPrefix(cleaned, "../") {
		return "", fmt.Errorf("invalid s3 object key")
	}

	return filepath.ToSlash(cleaned), nil
}

func applyS3PutSecurity(input *s3.PutObjectInput) error {
	mode := normalizeSSEMode(os.Getenv("S3_SSE_MODE"))
	if mode == "" || mode == "aes256" {
		input.ServerSideEncryption = types.ServerSideEncryptionAes256
		return nil
	}

	if mode == "aws:kms" {
		kmsKeyID := strings.TrimSpace(os.Getenv("S3_SSE_KMS_KEY_ID"))
		if kmsKeyID == "" {
			return fmt.Errorf("S3_SSE_KMS_KEY_ID is required when S3_SSE_MODE=aws:kms")
		}
		input.ServerSideEncryption = types.ServerSideEncryptionAwsKms
		input.SSEKMSKeyId = aws.String(kmsKeyID)
		input.BucketKeyEnabled = aws.Bool(true)
		return nil
	}

	return fmt.Errorf("invalid S3_SSE_MODE: %q", mode)
}

func applyS3CopySecurity(input *s3.CopyObjectInput) error {
	mode := normalizeSSEMode(os.Getenv("S3_SSE_MODE"))
	if mode == "" || mode == "aes256" {
		input.ServerSideEncryption = types.ServerSideEncryptionAes256
		return nil
	}

	if mode == "aws:kms" {
		kmsKeyID := strings.TrimSpace(os.Getenv("S3_SSE_KMS_KEY_ID"))
		if kmsKeyID == "" {
			return fmt.Errorf("S3_SSE_KMS_KEY_ID is required when S3_SSE_MODE=aws:kms")
		}
		input.ServerSideEncryption = types.ServerSideEncryptionAwsKms
		input.SSEKMSKeyId = aws.String(kmsKeyID)
		input.BucketKeyEnabled = aws.Bool(true)
		return nil
	}

	return fmt.Errorf("invalid S3_SSE_MODE: %q", mode)
}

func normalizeSSEMode(value string) string {
	normalized := strings.ToLower(strings.TrimSpace(value))
	switch normalized {
	case "", "aes256":
		return normalized
	case "aws:kms", "kms", "aws_kms":
		return "aws:kms"
	default:
		return normalized
	}
}

func expectedBucketOwner() string {
	return strings.TrimSpace(os.Getenv("S3_EXPECTED_BUCKET_OWNER"))
}
