package document

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/xml"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
)

type PDFExtractor struct{}

func (e *PDFExtractor) Extract(ctx context.Context, reader io.Reader) (string, error) {
	raw, err := io.ReadAll(reader)
	if err != nil {
		return "", fmt.Errorf("failed to read PDF: %w", err)
	}

	if text := extractPDFWithPdftotext(ctx, raw); strings.TrimSpace(text) != "" {
		return text, nil
	}

	ocrText, ocrErr := extractPDFWithOCR(ctx, raw)
	if strings.TrimSpace(ocrText) != "" {
		return ocrText, nil
	}
	if ocrErr != nil {
		return "", fmt.Errorf("failed to extract text from PDF: %w", ocrErr)
	}

	return "", fmt.Errorf("failed to extract text from PDF")
}

type DOCXExtractor struct{}

func (e *DOCXExtractor) Extract(ctx context.Context, reader io.Reader) (string, error) {
	raw, err := io.ReadAll(reader)
	if err != nil {
		return "", fmt.Errorf("failed to read DOCX: %w", err)
	}

	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		return "", fmt.Errorf("failed to parse DOCX zip: %w", err)
	}

	parts := make([]string, 0)
	for _, f := range zr.File {
		name := strings.ToLower(f.Name)
		if !strings.HasPrefix(name, "word/") || !strings.HasSuffix(name, ".xml") {
			continue
		}

		rc, err := f.Open()
		if err != nil {
			continue
		}

		xmlText, err := extractXMLText(rc)
		_ = rc.Close()
		if err != nil {
			continue
		}

		if strings.TrimSpace(xmlText) != "" {
			parts = append(parts, xmlText)
		}
	}

	if len(parts) == 0 {
		return "", fmt.Errorf("no readable text found in DOCX")
	}

	return normalizeExtractedText(strings.Join(parts, "\n\n")), nil
}

type TextExtractor struct{}

func (e *TextExtractor) Extract(ctx context.Context, reader io.Reader) (string, error) {
	raw, err := io.ReadAll(reader)
	if err != nil {
		return "", fmt.Errorf("failed to read text file: %w", err)
	}

	if len(raw) == 0 {
		return "", fmt.Errorf("text file is empty")
	}

	return normalizeExtractedText(string(raw)), nil
}

type OCRExtractor struct{}

const tesseractOCRLanguages = "eng+fra+ara"

func (e *OCRExtractor) Extract(ctx context.Context, reader io.Reader) (string, error) {
	tempFile, err := os.CreateTemp("", "ocr-*.png")
	if err != nil {
		return "", fmt.Errorf("failed to create temp file: %w", err)
	}
	defer os.Remove(tempFile.Name())

	if _, err := io.Copy(tempFile, reader); err != nil {
		return "", fmt.Errorf("failed to write temp file: %w", err)
	}
	if err := tempFile.Close(); err != nil {
		return "", fmt.Errorf("failed to close temp file: %w", err)
	}

	text, err := runTesseractOCR(ctx, tempFile.Name())
	if err != nil {
		return "", err
	}

	text = normalizeExtractedText(text)
	if strings.TrimSpace(text) == "" {
		return "", fmt.Errorf("tesseract OCR produced no readable text")
	}

	return text, nil
}

func runTesseractOCR(ctx context.Context, inputPath string) (string, error) {
	cmd := exec.CommandContext(ctx, "tesseract", inputPath, "stdout", "-l", tesseractOCRLanguages)
	var out bytes.Buffer
	cmd.Stdout = &out

	if err := cmd.Run(); err != nil {
		return "", fmt.Errorf("tesseract OCR failed: %w", err)
	}

	return out.String(), nil
}

func GetExtractor(mimeType string) interface {
	Extract(context.Context, io.Reader) (string, error)
} {
	switch {
	case strings.Contains(mimeType, "pdf"):
		return &PDFExtractor{}
	case strings.Contains(mimeType, "wordprocessingml"):
		return &DOCXExtractor{}
	case strings.Contains(mimeType, "text/plain"):
		return &TextExtractor{}
	case strings.Contains(mimeType, "image"):
		return &OCRExtractor{}
	default:
		return nil
	}
}

func extractPDFWithPdftotext(ctx context.Context, raw []byte) string {
	tmpFile, err := os.CreateTemp("", "chatbot-*.pdf")
	if err != nil {
		return ""
	}
	defer os.Remove(tmpFile.Name())

	if _, err := tmpFile.Write(raw); err != nil {
		_ = tmpFile.Close()
		return ""
	}
	_ = tmpFile.Close()

	cmd := exec.CommandContext(ctx, "pdftotext", "-layout", tmpFile.Name(), "-")
	out, err := cmd.Output()
	if err != nil {
		return ""
	}

	return normalizeExtractedText(string(out))
}

func extractPDFWithOCR(ctx context.Context, raw []byte) (string, error) {
	tmpDir, err := os.MkdirTemp("", "chatbot-pdf-ocr-*")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(tmpDir)

	pdfPath := filepath.Join(tmpDir, "input.pdf")
	if err := os.WriteFile(pdfPath, raw, 0o600); err != nil {
		return "", err
	}

	prefix := filepath.Join(tmpDir, "page")
	if err := exec.CommandContext(ctx, "pdftoppm", "-png", pdfPath, prefix).Run(); err != nil {
		return "", fmt.Errorf("PDF OCR page rendering failed (pdftoppm required): %w", err)
	}

	imagePaths, err := filepath.Glob(filepath.Join(tmpDir, "page-*.png"))
	if err != nil || len(imagePaths) == 0 {
		return "", fmt.Errorf("PDF OCR page rendering produced no images")
	}
	sort.Strings(imagePaths)

	parts := make([]string, 0, len(imagePaths))
	var firstOCRErr error
	for _, imagePath := range imagePaths {
		text, err := runTesseractOCR(ctx, imagePath)
		if err != nil {
			if firstOCRErr == nil {
				firstOCRErr = err
			}
			continue
		}

		text = normalizeExtractedText(text)
		if strings.TrimSpace(text) != "" {
			parts = append(parts, text)
		}
	}

	if len(parts) == 0 {
		if firstOCRErr != nil {
			return "", firstOCRErr
		}
		return "", fmt.Errorf("OCR produced no readable text")
	}

	return normalizeExtractedText(strings.Join(parts, "\n\n")), nil
}

func extractXMLText(r io.Reader) (string, error) {
	decoder := xml.NewDecoder(r)
	var parts []string

	for {
		tok, err := decoder.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			return "", err
		}

		switch v := tok.(type) {
		case xml.CharData:
			text := strings.TrimSpace(string(v))
			if text != "" {
				parts = append(parts, text)
			}
		}
	}

	return strings.Join(parts, " "), nil
}

var extractionInlineWhitespaceRegex = regexp.MustCompile(`[\t\f\v ]+`)
var extractionMultiBlankLineRegex = regexp.MustCompile(`\n{3,}`)

func normalizeExtractedText(input string) string {
	clean := strings.ReplaceAll(input, "\r\n", "\n")
	clean = strings.ReplaceAll(clean, "\r", "\n")
	clean = strings.TrimSpace(clean)
	if clean == "" {
		return ""
	}

	lines := strings.Split(clean, "\n")
	for idx, line := range lines {
		normalizedLine := extractionInlineWhitespaceRegex.ReplaceAllString(line, " ")
		lines[idx] = strings.TrimSpace(normalizedLine)
	}

	clean = strings.Join(lines, "\n")
	clean = extractionMultiBlankLineRegex.ReplaceAllString(clean, "\n\n")

	return strings.TrimSpace(clean)
}
