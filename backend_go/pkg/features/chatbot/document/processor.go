package document

import (
	"bytes"
	"context"
	"fmt"
	"mime/multipart"
	"strings"

	"healthcare_backend/pkg/utils"
)

type DocumentProcessor struct {
}

type ProcessedUpload struct {
	Filename       string
	MimeType       string
	FileSize       int64
	TokenCount     int
	ExtractedText  string
	CharacterCount int
	WordCount      int
}

func NewDocumentProcessor() *DocumentProcessor {
	return &DocumentProcessor{}
}

func (p *DocumentProcessor) ProcessUpload(ctx context.Context, file multipart.File, header *multipart.FileHeader) (*ProcessedUpload, error) {
	validated, err := utils.ValidateAndReadUploadedFile(file, header, utils.MedicalDocumentUploadPolicy())
	if err != nil {
		return nil, err
	}

	extractor := GetExtractor(validated.ContentType)
	if extractor == nil {
		return nil, fmt.Errorf("unsupported file type: %s", validated.ContentType)
	}

	extractedText, err := extractor.Extract(ctx, bytes.NewReader(validated.Content))
	if err != nil {
		return nil, fmt.Errorf("failed to extract text: %w", err)
	}

	extractedText = strings.TrimSpace(extractedText)
	if extractedText == "" {
		return nil, fmt.Errorf("no text content could be extracted from the document")
	}

	tokenCount := CountTokens(extractedText)

	return &ProcessedUpload{
		Filename:       validated.FileName,
		MimeType:       validated.ContentType,
		FileSize:       validated.Size,
		TokenCount:     tokenCount,
		ExtractedText:  extractedText,
		CharacterCount: len(extractedText),
		WordCount:      len(strings.Fields(extractedText)),
	}, nil
}
