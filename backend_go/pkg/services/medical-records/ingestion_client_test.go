package medicalrecords

import (
	"encoding/json"
	"testing"
)

func TestIngestionResponseCountsPreferCurrentFieldNames(t *testing.T) {
	payload := []byte(`{"total_files":1,"successful_ingestions":1,"failed_ingestions":0}`)

	var resp IngestionResponse
	if err := json.Unmarshal(payload, &resp); err != nil {
		t.Fatalf("failed to unmarshal response: %v", err)
	}

	if got := resp.successfulCount(); got != 1 {
		t.Fatalf("expected successful count=1, got %d", got)
	}
	if got := resp.failedCount(); got != 0 {
		t.Fatalf("expected failed count=0, got %d", got)
	}
}

func TestIngestionResponseCountsSupportLegacyFieldNames(t *testing.T) {
	payload := []byte(`{"total_files":2,"successful_ingests":2,"failed_ingests":0}`)

	var resp IngestionResponse
	if err := json.Unmarshal(payload, &resp); err != nil {
		t.Fatalf("failed to unmarshal response: %v", err)
	}

	if got := resp.successfulCount(); got != 2 {
		t.Fatalf("expected successful count=2, got %d", got)
	}
	if got := resp.failedCount(); got != 0 {
		t.Fatalf("expected failed count=0, got %d", got)
	}
}
