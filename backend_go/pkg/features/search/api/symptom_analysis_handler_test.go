package api

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	searchmodels "healthcare_backend/pkg/features/search/models"
	searchservice "healthcare_backend/pkg/features/search/service"

	"github.com/gin-gonic/gin"
)

type stubSymptomAnalyzer struct {
	resp *searchmodels.SymptomAnalysisResponse
	err  error
}

func (s *stubSymptomAnalyzer) AnalyzeSymptoms(ctx context.Context, userQuery string, latitude, longitude *float64) (*searchmodels.SymptomAnalysisResponse, error) {
	if s.err != nil {
		return nil, s.err
	}
	return s.resp, nil
}

func TestAnalyzeSymptoms_BadPayload(t *testing.T) {
	gin.SetMode(gin.TestMode)
	handler := NewSymptomAnalysisHandler(&stubSymptomAnalyzer{})

	r := gin.New()
	r.POST("/analyze", handler.AnalyzeSymptoms)

	req := httptest.NewRequest(http.MethodPost, "/analyze", bytes.NewBufferString("not-json"))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestAnalyzeSymptoms_ServiceValidationError(t *testing.T) {
	gin.SetMode(gin.TestMode)
	handler := NewSymptomAnalysisHandler(&stubSymptomAnalyzer{err: searchservice.ErrSymptomQueryRequired})

	r := gin.New()
	r.POST("/analyze", handler.AnalyzeSymptoms)

	payload := map[string]any{"userQuery": ""}
	body, _ := json.Marshal(payload)
	req := httptest.NewRequest(http.MethodPost, "/analyze", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestAnalyzeSymptoms_Success(t *testing.T) {
	gin.SetMode(gin.TestMode)
	handler := NewSymptomAnalysisHandler(&stubSymptomAnalyzer{resp: &searchmodels.SymptomAnalysisResponse{
		Analysis:             "Likely cardiology presentation",
		RecommendedSpecialty: "cardiology",
		Urgency:              "high",
		Symptoms:             []string{"chest pain"},
		Doctors:              nil,
		Suggestions:          []string{"Seek urgent care if pain is severe"},
	}})

	r := gin.New()
	r.POST("/analyze", handler.AnalyzeSymptoms)

	payload := map[string]any{"userQuery": "chest pain and palpitations"}
	body, _ := json.Marshal(payload)
	req := httptest.NewRequest(http.MethodPost, "/analyze", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}

	var response map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil {
		t.Fatalf("failed to parse json response: %v", err)
	}

	if response["recommended_specialty"] != "cardiology" {
		t.Fatalf("unexpected recommended_specialty: %v", response["recommended_specialty"])
	}
	if response["recommendedSpecialty"] != "cardiology" {
		t.Fatalf("unexpected recommendedSpecialty: %v", response["recommendedSpecialty"])
	}
}
