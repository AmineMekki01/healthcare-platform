package utils

import (
	"archive/zip"
	"bytes"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	defaultMedicalUploadMaxBytes      int64 = 10 << 20
	defaultImageUploadMaxBytes        int64 = 10 << 20
	defaultZipDownloadMaxFiles              = 100
	defaultZipDownloadMaxBytes        int64 = 200 << 20
	defaultZipDownloadMaxDurationSecs       = 30
)

var (
	unsafeFilenamePattern    = regexp.MustCompile(`[^a-zA-Z0-9._-]+`)
	unsafeStorageNamePattern = regexp.MustCompile(`[^a-zA-Z0-9._ -]+`)
)

type UploadPolicy struct {
	MaxBytes          int64
	AllowedExtensions map[string][]string
}

type ValidatedUpload struct {
	FileName    string
	Extension   string
	ContentType string
	Size        int64
	Content     []byte
}

func SanitizeStorageName(name string) (string, error) {
	base := strings.TrimSpace(filepath.Base(strings.ReplaceAll(name, "\\", "/")))
	if base == "" || base == "." || base == ".." {
		return "", fmt.Errorf("invalid name")
	}

	safe := unsafeStorageNamePattern.ReplaceAllString(base, "_")
	safe = strings.Trim(safe, " ._-")
	if safe == "" {
		return "", fmt.Errorf("invalid name")
	}

	const maxLen = 180
	if len(safe) > maxLen {
		safe = strings.Trim(safe[:maxLen], " ._-")
		if safe == "" {
			return "", fmt.Errorf("invalid name")
		}
	}

	return safe, nil
}

func MedicalDocumentUploadPolicy() UploadPolicy {
	return UploadPolicy{
		MaxBytes: MedicalUploadMaxBytes(),
		AllowedExtensions: map[string][]string{
			".pdf":  {"application/pdf"},
			".png":  {"image/png"},
			".jpg":  {"image/jpeg"},
			".jpeg": {"image/jpeg"},
			".txt":  {"text/plain"},
			".docx": {"application/vnd.openxmlformats-officedocument.wordprocessingml.document"},
			".dcm":  {"application/dicom", "application/octet-stream"},
		},
	}
}

func ImageUploadPolicy() UploadPolicy {
	return UploadPolicy{
		MaxBytes: ImageUploadMaxBytes(),
		AllowedExtensions: map[string][]string{
			".png":  {"image/png"},
			".jpg":  {"image/jpeg"},
			".jpeg": {"image/jpeg"},
		},
	}
}

func MedicalUploadMaxBytes() int64 {
	return getEnvInt64WithDefault("MEDICAL_UPLOAD_MAX_BYTES", defaultMedicalUploadMaxBytes)
}

func ImageUploadMaxBytes() int64 {
	return getEnvInt64WithDefault("IMAGE_UPLOAD_MAX_BYTES", defaultImageUploadMaxBytes)
}

func ZipDownloadMaxFiles() int {
	return getEnvIntWithDefault("ZIP_DOWNLOAD_MAX_FILES", defaultZipDownloadMaxFiles)
}

func ZipDownloadMaxBytes() int64 {
	return getEnvInt64WithDefault("ZIP_DOWNLOAD_MAX_BYTES", defaultZipDownloadMaxBytes)
}

func ZipDownloadMaxDuration() time.Duration {
	seconds := getEnvIntWithDefault("ZIP_DOWNLOAD_MAX_DURATION_SECONDS", defaultZipDownloadMaxDurationSecs)
	if seconds <= 0 {
		seconds = defaultZipDownloadMaxDurationSecs
	}
	return time.Duration(seconds) * time.Second
}

func ValidateAndReadUploadedFile(file multipart.File, header *multipart.FileHeader, policy UploadPolicy) (*ValidatedUpload, error) {
	if file == nil || header == nil {
		return nil, fmt.Errorf("file is required")
	}

	maxBytes := policy.MaxBytes
	if maxBytes <= 0 {
		maxBytes = defaultMedicalUploadMaxBytes
	}

	raw, err := io.ReadAll(io.LimitReader(file, maxBytes+1))
	if err != nil {
		return nil, fmt.Errorf("failed to read upload: %w", err)
	}
	if len(raw) == 0 {
		return nil, fmt.Errorf("file is empty")
	}
	if int64(len(raw)) > maxBytes {
		return nil, fmt.Errorf("file exceeds max size of %d bytes", maxBytes)
	}

	fileName := sanitizeUploadFilename(header.Filename)
	if fileName == "" {
		return nil, fmt.Errorf("invalid filename")
	}

	ext := strings.ToLower(filepath.Ext(fileName))
	if ext == "" {
		return nil, fmt.Errorf("file extension is required")
	}

	allowedMimes, extAllowed := policy.AllowedExtensions[ext]
	if !extAllowed {
		allowed := make([]string, 0, len(policy.AllowedExtensions))
		for k := range policy.AllowedExtensions {
			allowed = append(allowed, k)
		}
		sort.Strings(allowed)
		return nil, fmt.Errorf("file extension %q is not allowed; allowed extensions: %s", ext, strings.Join(allowed, ", "))
	}

	detectedMime, err := detectContentTypeByExtension(raw, ext)
	if err != nil {
		return nil, err
	}
	if !mimeAllowed(detectedMime, allowedMimes) {
		return nil, fmt.Errorf("file content type %q does not match extension %q", detectedMime, ext)
	}

	return &ValidatedUpload{
		FileName:    fileName,
		Extension:   ext,
		ContentType: detectedMime,
		Size:        int64(len(raw)),
		Content:     raw,
	}, nil
}

func detectContentTypeByExtension(raw []byte, ext string) (string, error) {
	switch ext {
	case ".pdf":
		if !bytes.HasPrefix(raw, []byte("%PDF-")) {
			return "", fmt.Errorf("uploaded content is not a valid PDF")
		}
		return "application/pdf", nil
	case ".png":
		signature := []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}
		if len(raw) < len(signature) || !bytes.Equal(raw[:len(signature)], signature) {
			return "", fmt.Errorf("uploaded content is not a valid PNG")
		}
		return "image/png", nil
	case ".jpg", ".jpeg":
		if len(raw) < 3 || raw[0] != 0xff || raw[1] != 0xd8 || raw[2] != 0xff {
			return "", fmt.Errorf("uploaded content is not a valid JPEG")
		}
		return "image/jpeg", nil
	case ".docx":
		if !looksLikeDOCX(raw) {
			return "", fmt.Errorf("uploaded content is not a valid DOCX")
		}
		return "application/vnd.openxmlformats-officedocument.wordprocessingml.document", nil
	case ".txt":
		if !looksLikeText(raw) {
			return "", fmt.Errorf("uploaded content is not a valid text file")
		}
		return "text/plain", nil
	case ".dcm":
		if len(raw) >= 132 && string(raw[128:132]) == "DICM" {
			return "application/dicom", nil
		}
		// Some DICOMs might omit preamble, but checking extension fallback is fine
		return "application/dicom", nil
	default:
		detected := normalizeDetectedMime(http.DetectContentType(raw))
		if detected == "" || detected == "application/octet-stream" {
			return "", fmt.Errorf("unable to safely detect file type")
		}
		return detected, nil
	}
}

func normalizeDetectedMime(value string) string {
	parts := strings.Split(strings.TrimSpace(value), ";")
	if len(parts) == 0 {
		return ""
	}
	return strings.ToLower(strings.TrimSpace(parts[0]))
}

func mimeAllowed(detected string, allowed []string) bool {
	d := strings.ToLower(strings.TrimSpace(detected))
	for _, candidate := range allowed {
		c := strings.ToLower(strings.TrimSpace(candidate))
		if c == "" {
			continue
		}
		if c == d {
			return true
		}
		if strings.HasSuffix(c, "/*") {
			prefix := strings.TrimSuffix(c, "*")
			if strings.HasPrefix(d, prefix) {
				return true
			}
		}
	}
	return false
}

func sanitizeUploadFilename(name string) string {
	base := strings.TrimSpace(filepath.Base(strings.ReplaceAll(name, "\\", "/")))
	if base == "" || base == "." || base == ".." {
		return ""
	}

	ext := strings.ToLower(filepath.Ext(base))
	stem := strings.TrimSuffix(base, filepath.Ext(base))
	stem = unsafeFilenamePattern.ReplaceAllString(stem, "_")
	stem = strings.Trim(stem, " ._-")
	if stem == "" {
		stem = "file"
	}

	safe := stem + ext
	const maxLen = 180
	if len(safe) > maxLen {
		allowedStemLen := maxLen - len(ext)
		if allowedStemLen <= 0 {
			allowedStemLen = maxLen
			ext = ""
		}
		if len(stem) > allowedStemLen {
			stem = stem[:allowedStemLen]
		}
		safe = stem + ext
	}

	return safe
}

func looksLikeDOCX(raw []byte) bool {
	if len(raw) < 4 {
		return false
	}
	if !bytes.Equal(raw[:4], []byte{'P', 'K', 0x03, 0x04}) {
		return false
	}

	readerAt := bytes.NewReader(raw)
	zr, err := zip.NewReader(readerAt, int64(len(raw)))
	if err != nil {
		return false
	}

	hasContentTypes := false
	hasWordDocument := false
	for _, f := range zr.File {
		name := strings.ToLower(f.Name)
		if name == "[content_types].xml" {
			hasContentTypes = true
		}
		if name == "word/document.xml" || strings.HasPrefix(name, "word/") {
			hasWordDocument = true
		}
		if hasContentTypes && hasWordDocument {
			return true
		}
	}

	return false
}

func looksLikeText(raw []byte) bool {
	if len(raw) == 0 {
		return false
	}
	sample := raw
	if len(sample) > 4096 {
		sample = sample[:4096]
	}
	if bytes.IndexByte(sample, 0) >= 0 {
		return false
	}
	if utf8.Valid(sample) {
		return true
	}

	printable := 0
	for _, b := range sample {
		if b == '\n' || b == '\r' || b == '\t' || (b >= 32 && b <= 126) {
			printable++
		}
	}

	return float64(printable)/float64(len(sample)) >= 0.9
}

func getEnvInt64WithDefault(key string, fallback int64) int64 {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	parsed, err := strconv.ParseInt(value, 10, 64)
	if err != nil || parsed <= 0 {
		return fallback
	}
	return parsed
}

func getEnvIntWithDefault(key string, fallback int) int {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil || parsed <= 0 {
		return fallback
	}
	return parsed
}
