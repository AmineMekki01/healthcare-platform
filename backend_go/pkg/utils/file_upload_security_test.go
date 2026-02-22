package utils

import (
	"bytes"
	"mime/multipart"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

type inMemoryMultipartFile struct {
	*bytes.Reader
}

func (f *inMemoryMultipartFile) Close() error {
	return nil
}

func newInMemoryMultipartFile(content []byte) multipart.File {
	return &inMemoryMultipartFile{Reader: bytes.NewReader(content)}
}

func TestValidateAndReadUploadedFile_AllowsValidPDF(t *testing.T) {
	content := []byte("%PDF-1.7\n1 0 obj\n")
	header := &multipart.FileHeader{Filename: "report.pdf"}

	validated, err := ValidateAndReadUploadedFile(newInMemoryMultipartFile(content), header, MedicalDocumentUploadPolicy())
	require.NoError(t, err)

	assert.Equal(t, "report.pdf", validated.FileName)
	assert.Equal(t, ".pdf", validated.Extension)
	assert.Equal(t, "application/pdf", validated.ContentType)
	assert.EqualValues(t, len(content), validated.Size)
}

func TestValidateAndReadUploadedFile_RejectsExtensionMismatch(t *testing.T) {
	content := []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n', 0x00}
	header := &multipart.FileHeader{Filename: "malicious.pdf"}

	_, err := ValidateAndReadUploadedFile(newInMemoryMultipartFile(content), header, MedicalDocumentUploadPolicy())
	require.Error(t, err)
	assert.Contains(t, err.Error(), "valid PDF")
}

func TestValidateAndReadUploadedFile_RejectsOversizedPayload(t *testing.T) {
	policy := UploadPolicy{
		MaxBytes: 4,
		AllowedExtensions: map[string][]string{
			".txt": {"text/plain"},
		},
	}

	header := &multipart.FileHeader{Filename: "note.txt"}
	_, err := ValidateAndReadUploadedFile(newInMemoryMultipartFile([]byte("hello")), header, policy)
	require.Error(t, err)
	assert.Contains(t, err.Error(), "exceeds max size")
}

func TestSanitizeStorageName(t *testing.T) {
	safe, err := SanitizeStorageName("../clinical report?.pdf")
	require.NoError(t, err)
	assert.Equal(t, "clinical report_.pdf", safe)
}

func TestSanitizeS3ObjectKey(t *testing.T) {
	t.Run("normalizes safe key", func(t *testing.T) {
		key, err := SanitizeS3ObjectKey(" records\\my-records//folder/file.txt ")
		require.NoError(t, err)
		assert.Equal(t, "records/my-records/folder/file.txt", key)
	})

	t.Run("rejects traversal", func(t *testing.T) {
		_, err := SanitizeS3ObjectKey("records/my-records/../secrets.txt")
		require.Error(t, err)
	})
}
